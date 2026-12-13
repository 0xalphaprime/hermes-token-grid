# Token Grid for Hermes

**Your AI usage, as a living city.** Replay your model history in Hermes Desktop. Switch off cache reads and watch the skyline change. No extra model calls, keys, accounts or third-party analytics.

[Download the demo](docs/index.html) · [Install](#install) · [Privacy](#privacy) · [Reading the numbers](#reading-the-numbers)

![Token Grid with fictional usage across six model families](assets/city.png)

## Try it without installing

Save [the standalone demo](docs/index.html) using **Download raw file**, then open it in a browser. It works offline without Hermes and uses the plugin’s own renderer. All demo data and screenshots are fictional.

1. Compare **Traffic** with **Fresh**. OpenAI leads the fictional city in total traffic; Anthropic leads without cache reads.
2. Press **Play**. Models enter from the bottom and climb within each lab by the selected metric. The leader sits at the roof. Click a lab for numbered spires and a moving leaderboard. Ties favor earlier recorded use, then name. A model can pass multiple peers in one frame; animation between positions does not imply intermediate measurements. **Motion off** keeps ranks without the transitions. Scrub backward before the green tower appears. Select **Rise & Fade** to watch inactive labs recede.
3. Pick **7D → Echo** in cumulative mode at the end of playback. Dashed outlines show the previous window. Select a lab in the breakdown to split its history by model in **Eras**.
4. Choose **Postcard** for a landscape **Skyline** or square **Wrapped** SVG. Both omit model names and profile information. Counts require an explicit choice each time. Skyline includes previous labs only with Echo on; Wrapped shows the current frame only. A focused view exports a single lab. Review the lab mix before sharing. Nothing is posted.
5. Expand **Milestones** and jump to a change of leader. **Hermes Direct** combines labs in one tower. **30-Day Run** shows daily or cumulative trends.

![Fictional models competing inside one lab](assets/models.png)

## Choose a city

**Local & Open** groups recognized open families, local labels and size-tagged models, including hosted instances. **Collective** groups names with a distinct `ensemble` or `collective` prefix. Labels do not verify hardware or billing routes. Unrecognized names go to **Other**. Assign custom presets in the rankings.

Select a **model tower** in By Model, or a **model name** in the rankings. Select a city and press **Save**. A ◆ marks a custom choice. Choose **Automatic** and save to remove it. This changes the entire timeline for that exact displayed label, including past frames, Echo and postcard lab shares. Different routes with the same sanitized label move together. It never edits usage records or changes model routing.

Overrides store only the model label and city in the Desktop plugin’s local preferences for this connection and profile, not on the backend. Repeat on a different client if needed. Demo choices are temporary and separate from real preferences. If saving cannot be verified, check the setting again before relying on it. The first-run dismissal is stored locally for the same connection and profile.

## Privacy

0.1.0 release candidate, not a reviewed catalog listing. Target: Hermes Agent 1.0.2 with Desktop plugin SDK, dashboard API support and the SQLite `session_model_usage` table. No extra plugin dependencies. Native desktop and remote-client acceptance are still pending.

The backend opens only the current routed profile’s `state.db` in SQLite read-only mode. It reads usage counters, model names, timestamps and numeric row keys. To detect reused row keys, it hashes the full model name and session ID together with `task`, `provider`, `billing_provider` and `billing_mode` when present, on the host only. **It never queries messages, titles, provider endpoints or credentials.** The connected Desktop client receives usage increments and sanitized model labels over Hermes, including on remote connections, not session IDs, task or provider fields, or the digest. Treat the on-screen view as private.

While a surface is visible, it requests a snapshot about every ten seconds, including when displaying the built-in demo. There is no separate background service or model hook. The active profile’s `plugin-data/token-grid/samples.sqlite` stores numeric row keys, prior counters, timestamped increments and SHA-256 digests, not raw identifiers. If the digest is missing or changes, the current counters replace the cached history for that row. This includes a one-time reset of timing detail from older caches. Neither this cache nor a profile database belongs in the repository. A missing or incompatible source produces an unavailable state, not simulated usage. An empty history offers a labeled demo.

## Install

From the root of a trusted **Git checkout** on the machine running Hermes (macOS/Linux):

```sh
hermes plugins validate .
hermes plugins install "file://$PWD" --ref "$(git rev-parse HEAD)" --no-enable
hermes plugins enable token-grid
hermes plugins doctor token-grid --ci
```

In Desktop, open **Plugins → Installed**, enable the Desktop contribution and open **Token Grid** from the sidebar or command palette. The welcome panel opens when your profile connects, even if your history is empty. Choose **Play your history** (requires recorded activity), **Explore a demo** or **Show my city**. Select **Profile** to exit the built-in demo. Use **Welcome** in the profile toolbar to reopen the introduction without resetting any city choices.

### Troubleshooting and removal

If it does not appear, try **Reload desktop plugins**. With a remote host the server package alone does not put the renderer on a separate native client. Use the same trusted revision on both ends; copy `desktop/plugin.js` from the same revision to `desktop-plugins/token-grid/plugin.js` under the client Hermes home. Do not install a duplicate renderer. Check the selected connection, profile and backend enablement if usage is unavailable. Partial histories show an omission notice. On version mismatch align the releases and reload.

To remove, disable the Desktop contribution, run `hermes plugins disable token-grid` then `hermes plugins remove token-grid` on the backend. Remove any separately installed client copy. To discard sampling history, remove only the plugin’s own cache directory above after disabling it. Never remove `state.db`. Back up the cache and record the current revision before changing versions.

## Reading the numbers

- Traffic = uncached input + cache reads + cache writes + output. Fresh excludes cache reads. Reasoning is not added again. Calls counts recorded requests, including auxiliary work. These numbers are neither cost nor a quality score.
- Each frame uses only increments ending on or before its cutoff. **Historical timing is approximate.** The initial import and increases during closed periods go to the last observed activity time of each accumulating row. There is no claim of per-request accuracy. Counter corrections or resets rebase the row. Deleted rows disappear. Without cache access each refresh is a new import.
- 24H uses 24 rolling hour buckets. Day ranges use the viewer’s local calendar including today. Echo compares with the immediately preceding window, which can include a full day against a partial today. Rise & Fade shows up to seven days or four hours. The tallest tower sets the scale for the frame, including Echo when on. Narrow layouts group smaller entries into Rest; the breakdown lists the individual amounts.
- **Milestones** mark first positive activity in the selected period, changes of outright leader and the first frame with at least 10% Local & Open share. Focus a lab to follow its models instead. With Rise & Fade a lead can change when old activity expires.

## Development

Run `python -m unittest discover -s tests -v` in a Hermes Python environment with FastAPI and its test client, `node --check desktop/plugin.js`, and `TZ=America/New_York python tests/check.py docs/index.html` with Node 22. The last command regenerates the demo. Validate the checkout with `hermes plugins validate . --install-deps` in a disposable environment before distribution. Contributions should include a regression test and only fictional fixtures and screenshots. Please do not attach profile databases or private usage logs to issues.

[MIT license](LICENSE) · Independent community project.
