"""Run renderer assertions with Node; optionally write a standalone sample HTML."""

import os
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
renderer = (
    (root / "desktop/plugin.js")
    .read_text(encoding="utf-8")
    .split("// Renderer shared")[1]
    .split("\n", 1)[1]
    .split("// Desktop adapter")[0]
)
suite = (root / "tests/render.mjs").read_text(encoding="utf-8")
subprocess.run(
    ["node", "--input-type=module", "-", *sys.argv[1:]],
    input=renderer + "\n" + suite,
    text=True,
    check=True,
    env={**os.environ, "GRID_RENDERER": renderer},
)
