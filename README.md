# Token Grid for Hermes

**See where your tokens went.** Play your model history as a city, then remove cache reads and see which towers change. No additional inference, API keys, cloud account or analytics service.

![Token Grid with fictional usage across five model families](assets/city.png)

## Try it without installing

With Python 3 and Node 22, run `python tests/check.py city.html` in this checkout. Open the resulting file in a browser. It contains **only synthetic data** and the same city renderer as the plugin. No Hermes connection is needed.

1. Compare **Traffic** with **Fresh**. OpenAI leads the fictional city in total traffic; Anthropic leads without cache reads.
2. Press **Play**. Scrub backward before the green tower appears. Select **Rise & Fade** to watch inactive labs recede.
3. Pick **7D → Echo** in cumulative mode at the end of playback. Dashed outlines show the previous window. Select a lab in the breakdown to split its history by model in **Eras**.
4. Choose **Postcard** to download an SVG of the current lab skyline. The export omits model names and profile information. It shows shares unless you explicitly include counts. The skyline still discloses lab mix. Review before sharing.

## Before installing

Private alpha, not a reviewed catalog listing. Target: Hermes Agent 1.0.2 with Desktop plugin SDK, dashboard API support and the SQLite `session_model_usage` table. No extra plugin dependencies. Native desktop and remote-client acceptance are still pending.

The backend opens only the current routed profile’s `state.db` in SQLite read-only mode. It reads usage counters, model names, timestamps and numeric row keys. To detect reused row keys, it hashes the full model name and session ID together with `task`, `provider`, `billing_provider` and `billing_mode` when present, on the host only. **It never queries messages, titles, provider endpoints or credentials.** The connected Desktop client receives usage increments and sanitized model labels over Hermes, including on remote connections, not session IDs, task or provider fields, or the digest. Treat the on-screen view as private. Lab grouping uses model names, not billing routes. Unknown names go to Other; a Local label is not proof of where inference ran.

While a surface is visible, it requests a snapshot about every ten seconds, including when displaying the built-in demo. There is no separate background service or model hook. The active profile’s `plugin-data/token-grid/samples.sqlite` stores numeric row keys, prior counters, timestamped increments and SHA-256 digests, not raw identifiers. If the digest is missing or changes, the current counters replace the cached history for that row. This includes a one-time reset of timing detail from older caches. Neither this cache nor a profile database belongs in the repository. A missing or incompatible source produces an unavailable state, not simulated usage. An empty history offers a labeled demo.

## Install a reviewed local checkout

From the root of a trusted **Git checkout** on the machine running Hermes (macOS/Linux):

```sh
hermes plugins validate .
hermes plugins install "file://$PWD" --ref "$(git rev-parse HEAD)" --no-enable
hermes plugins enable token-grid
hermes plugins doctor token-grid --ci
```

In Desktop, open **Plugins → Installed**, enable the Desktop contribution and open **Token Grid** from the sidebar or command palette. If it does not appear, try **Reload desktop plugins**. With a remote host the server package alone does not put the renderer on a separate native client. Use the same trusted revision on both ends; the standalone client location is `desktop-plugins/token-grid/plugin.js` under the client Hermes home. Do not install a duplicate renderer. Check the selected connection, profile and backend enablement if usage is unavailable.

To remove, disable the Desktop contribution, run `hermes plugins disable token-grid` then `hermes plugins remove token-grid` on the backend. Remove any separately installed client copy. To discard sampling history, remove only the plugin’s own cache directory above after disabling it. Never remove `state.db`. Back up the cache and record the current revision before changing versions.

## Reading the numbers

- Traffic = uncached input + cache reads + cache writes + output. Fresh excludes cache reads. Reasoning is not added again. Calls counts recorded requests, including auxiliary work. These numbers are neither cost nor a quality score.
- Each frame uses only increments ending on or before its cutoff. **Historical timing is approximate.** The initial import and increases during closed periods go to the last observed activity time of each accumulating row. There is no claim of per-request accuracy. Counter corrections or resets rebase the row. Deleted rows disappear. Without cache access each refresh is a new import.
- 24H uses 24 rolling hour buckets. Day ranges use the viewer’s local calendar including today. Echo compares with the immediately preceding window, which can include a full day against a partial today. Rise & Fade shows up to seven days or four hours. The tallest tower sets the scale for the frame, including Echo when on. Narrow layouts group smaller entries into Rest; the breakdown lists the individual amounts.

## Development

Run `python -m unittest discover -s tests -v` in a Hermes Python environment with FastAPI and its test client, `node --check desktop/plugin.js`, and `python tests/check.py`. Validate the checkout with `hermes plugins validate . --install-deps` in a disposable environment before distribution. Contributions should include a regression test and only fictional fixtures and screenshots. Please do not attach profile databases or private usage logs to issues.

[MIT license](LICENSE) · Independent community project.
