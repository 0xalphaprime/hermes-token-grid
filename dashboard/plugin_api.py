"""Read the current profile's usage rows, never chat content or provider URLs."""

import hashlib
import json
import math
import re
import sqlite3
import time
from contextlib import closing
from pathlib import Path

from fastapi import APIRouter, HTTPException, Response
from hermes_constants import get_hermes_home

router = APIRouter()
IDENTITY_FIELDS = ("session_id", "task", "provider", "billing_provider", "billing_mode")
SQL = """SELECT rowid, model, usage_identity(model, {fields}), first_seen, last_seen,
         input_tokens, cache_read_tokens, cache_write_tokens, output_tokens, api_call_count
         FROM session_model_usage"""


def label(value):
    # Strip routing prefixes, URLs and query strings before data leaves the host.
    raw = str(value or "").strip()
    if "://" in raw or "@" in raw or "\\" in raw:
        return "Unidentified"
    name = re.split("[?#]", raw)[0].rsplit("/", 1)[-1]
    return name if re.fullmatch(r"[\w.:+ -]{1,96}", name) else "Unidentified"


def usage_identity(model, session_id, *discriminators):
    if not session_id or not model:
        return None  # No reliable match: rebase instead of inheriting increments.
    payload = json.dumps([model, session_id, *discriminators])
    return hashlib.sha256(payload.encode()).hexdigest()


def counters(home):
    path = home / "state.db"
    if path.is_symlink() or not path.is_file():
        raise FileNotFoundError
    with closing(
        sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=1)
    ) as db:
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        if not db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='session_model_usage'"
        ).fetchone():
            raise sqlite3.OperationalError("usage unavailable")
        columns = {r[1] for r in db.execute("PRAGMA table_info(session_model_usage)")}
        fields = ", ".join(k if k in columns else "NULL" for k in IDENTITY_FIELDS)
        db.create_function("usage_identity", 1 + len(IDENTITY_FIELDS), usage_identity)
        return db.execute(SQL.format(fields=fields)).fetchall()


def split(previous, identity, start, end, values):
    """Return disjoint counter increments, rebasing after corrections or row reuse."""
    base = [[start, end, *values]]
    if not previous or not identity:
        return base
    saved = json.loads(previous)
    if len(saved) != 3 or saved[0] != identity:  # Includes legacy [values, pieces].
        return base
    _, old, pieces = saved
    if (
        len(old) != len(values)
        or not pieces
        or pieces[0][0] != start
        or pieces[-1][1] > end
        or any(a < b for a, b in zip(values, old))
        or [sum(p[i + 2] for p in pieces) for i in range(len(old))] != old
    ):
        return base
    diff = [a - b for a, b in zip(values, old)]
    if any(diff):
        pieces.append([pieces[-1][1], end, *diff])
    return pieces


def snapshot(home, persist=True, now=None):
    """Cache only numbers and identity digests. Serialize samplers."""
    home = Path(home)
    target = home / "plugin-data" / "token-grid" / "samples.sqlite"
    if persist:
        if (
            target.is_symlink()
            or target.parent.is_symlink()
            or target.parent.parent.is_symlink()
        ):
            raise OSError("unsafe cache")
        target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (
        closing(sqlite3.connect(target if persist else ":memory:", timeout=2)) as cache,
        cache,
    ):
        cache.execute("BEGIN IMMEDIATE")
        cache.execute(
            "CREATE TABLE IF NOT EXISTS samples (k INTEGER PRIMARY KEY, data TEXT NOT NULL)"
        )
        saved = dict(cache.execute("SELECT k,data FROM samples"))
        rows = counters(home)
        now = int(time.time() if now is None else now)
        events, skipped = [], 0
        for key, model, identity, first, last, *raw in rows:
            previous = saved.pop(key, None)
            if (
                not all(
                    isinstance(t, (float, int))
                    and math.isfinite(t)
                    and 1 <= t < now + 1
                    for t in [first, last]
                )
                or first > last
                or any(
                    x is not None and (not isinstance(x, int) or x < 0 or x > 2**53 - 1)
                    for x in raw
                )
            ):
                skipped += 1
                cache.execute("DELETE FROM samples WHERE k=?", (key,))
                continue
            values = [x or 0 for x in raw]
            pieces = split(previous, identity, first, last, values)
            if persist:
                data = json.dumps([identity, values, pieces], separators=(",", ":"))
                if data != previous:
                    cache.execute("REPLACE INTO samples VALUES (?,?)", (key, data))
            name = label(model)
            events.extend(
                [int(t), name, *counts, int(t0)]
                for t0, t, *counts in pieces
                if any(counts)
            )
        cache.executemany("DELETE FROM samples WHERE k=?", ((k,) for k in saved))
    return {
        "now": now,
        "rows": events,
        "skipped": skipped,
        "sampling": persist,
        "version": "0.1.0",
    }


@router.get("/usage")
def usage(response: Response):
    response.headers["Cache-Control"] = "no-store"
    home = get_hermes_home()
    try:
        try:
            return snapshot(home)
        except (sqlite3.Error, OSError, ValueError, TypeError, IndexError, KeyError):
            # A read-only plugin-data directory should not take down the skyline.
            return snapshot(home, persist=False)
    except (sqlite3.Error, OSError, ValueError, TypeError):
        raise HTTPException(503, "Profile usage unavailable") from None
