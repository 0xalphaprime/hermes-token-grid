import concurrent.futures
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from dashboard import plugin_api as api


class Usage(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.db = self.home / "state.db"
        self.sql(
            "CREATE TABLE session_model_usage (session_id, model, first_seen, last_seen, input_tokens, cache_read_tokens, cache_write_tokens, output_tokens, api_call_count, reasoning_tokens, billing_base_url)"
        )
        app = FastAPI()
        app.include_router(api.router, prefix="/api/plugins/token-grid")
        self.client = TestClient(app)

    def sql(self, statement, params=()):
        with closing(sqlite3.connect(self.db)) as con, con:
            con.execute(statement, params)

    def add(self, model="gpt-demo", start=10, end=12):
        self.sql(
            "INSERT INTO session_model_usage VALUES('private-chat',?,?,?,5,12,3,7,1,6,'private-address')",
            (model, start, end),
        )

    def get(self, home=None):
        with patch.object(api, "get_hermes_home", return_value=home or self.home):
            return self.client.get("/api/plugins/token-grid/usage")

    def test_scoped_read_and_privacy(self):
        self.add()
        self.add("relay/claude-demo")
        self.add("https://private-address")
        before = self.db.read_bytes()
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertNotIn("private", response.text)
        rows = response.json()["rows"]
        self.assertEqual(
            sorted(r[1] for r in rows), ["Unidentified", "claude-demo", "gpt-demo"]
        )
        self.assertEqual(sum(sum(r[2:6]) for r in rows), 81)
        self.assertEqual(self.db.read_bytes(), before)
        self.assertNotIn(
            b"gpt-demo",
            (self.home / "plugin-data/token-grid/samples.sqlite").read_bytes(),
        )

    def test_unavailable(self):
        other = self.home / "other"
        self.add()
        self.assertTrue(self.get().json()["rows"])
        self.assertEqual(self.get(other).status_code, 503)
        self.assertFalse((other / "state.db").exists())
        self.sql("DROP TABLE session_model_usage")
        self.assertEqual(self.get().status_code, 503)

    def test_increment_reset_and_removal(self):
        self.add()
        self.get()
        self.sql(
            "UPDATE session_model_usage SET last_seen=50,input_tokens=8,api_call_count=2"
        )
        rows = self.get().json()["rows"]
        self.assertEqual(
            rows,
            [[12, "gpt-demo", 5, 12, 3, 7, 1, 10], [50, "gpt-demo", 3, 0, 0, 0, 1, 12]],
        )
        self.assertEqual(rows, self.get().json()["rows"])
        self.sql("UPDATE session_model_usage SET input_tokens=1")
        self.assertEqual(len(self.get().json()["rows"]), 1)
        self.sql("DELETE FROM session_model_usage")
        self.assertEqual(self.get().json()["rows"], [])

    def test_concurrent_reads(self):
        self.add()
        self.get()
        self.sql("UPDATE session_model_usage SET last_seen=52,input_tokens=8")
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(api.snapshot, [self.home] * 8))
        self.assertTrue(
            all(sum(r[2] for r in result["rows"]) == 8 for result in results)
        )

    def test_rowid_reuse(self):
        self.add("gpt-a")
        self.get()
        self.sql("DELETE FROM session_model_usage")
        self.add("claude-b", end=50)
        self.sql("UPDATE session_model_usage SET input_tokens=8")
        self.assertEqual(
            self.get().json()["rows"], [[50, "claude-b", 8, 12, 3, 7, 1, 10]]
        )

    def test_identity_discriminators(self):
        self.add("private-route/gpt-demo")
        optional = ("task", "provider", "billing_provider", "billing_mode")
        for column in optional:
            self.sql(f"ALTER TABLE session_model_usage ADD COLUMN {column} TEXT")
        self.get()
        for column in ("session_id", *optional, "model"):
            with self.subTest(column=column):
                self.sql(
                    f"UPDATE session_model_usage SET {column}=?, "
                    "last_seen=last_seen+1, input_tokens=input_tokens+1",
                    (f"private-{column}/gpt-demo",),
                )
                response = self.get()
                self.assertNotIn("private", response.text)
                self.assertNotRegex(response.text, r"[0-9a-f]{64}")
                self.assertEqual(len(response.json()["rows"]), 1)
        cache = self.home / "plugin-data/token-grid/samples.sqlite"
        self.assertNotIn(b"private", cache.read_bytes())

    def test_legacy_cache_rebases_once(self):
        self.add()
        cache = self.home / "plugin-data/token-grid/samples.sqlite"
        cache.parent.mkdir(parents=True)
        with closing(sqlite3.connect(cache)) as con, con:
            con.execute("CREATE TABLE samples (k INTEGER PRIMARY KEY, data TEXT NOT NULL)")
            con.execute(
                "INSERT INTO samples VALUES (1,'[[2,0,0,0,1],[[10,11,2,0,0,0,1]]]')"
            )
        base = [12, "gpt-demo", 5, 12, 3, 7, 1, 10]
        self.assertEqual(self.get().json()["rows"], [base])
        self.sql("UPDATE session_model_usage SET last_seen=50,input_tokens=8")
        self.assertEqual(
            self.get().json()["rows"], [base, [50, "gpt-demo", 3, 0, 0, 0, 0, 12]]
        )

    def test_bad_values(self):
        self.add(start=None)
        self.add(end=1)
        self.add(start=1, end=10**12)
        self.assertEqual(self.get().json()["skipped"], 3)
        self.assertEqual(api.label("<script>"), "Unidentified")

    def test_cache_unavailable(self):
        self.add()
        (self.home / "plugin-data").touch()
        result = self.get().json()
        self.assertFalse(result["sampling"])
        self.assertEqual(len(result["rows"]), 1)

    def test_missing_cache(self):
        self.add()
        self.assertEqual(api.snapshot(self.home, False)["rows"][0][2], 5)
        self.assertFalse((self.home / "plugin-data").exists())
