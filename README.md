# Token Grid for Hermes

**Your AI usage, as a living city.** Press Play to see when you first tried a model, when it took the lead, and how much of its traffic came from cache reads.

[Try the demo](#try-the-demo) · [Install Token Grid](#install) · [Privacy](#privacy) · [Reading the numbers](#reading-the-numbers)

![Fictional replay: towers grow from a shared baseline as OpenAI overtakes Anthropic](assets/replay.gif)

*Fictional usage, sped up for this preview. No extra model calls, API keys or third-party analytics.*

## Try the demo

On GitHub, open [the standalone demo](docs/index.html), select **Download raw file** and open it in your browser. It runs offline without Hermes. All screenshots and sample histories here are fictional.

1. **Press Play.** At the default **2×**, watch the leading tower keep growing. Drag the timeline back before Google’s first appearance. Open **Milestones** to jump to an overtake.
2. **Switch from Traffic to Fresh.** OpenAI leads this example in total traffic. Exclude cache reads and Anthropic moves ahead.
3. **Select a lab.** Each model gets its own tower. Rankings follow the selected metric; ties favor earlier use, then name. **Motion off** removes rank transitions.
4. **Try a different view.** See one combined tower in **Hermes Direct**, follow daily trends in **30-Day Run**, or watch inactive labs recede in **Rise & Fade**. At the end of cumulative playback choose **7D → Echo** to compare against the preceding week. Use **Eras** to revisit a point in time.

![The six labs at the end of the fictional replay](assets/city.png)

![The same history, focused on four fictional models within one lab](assets/models.png)

### Make a postcard

Choose **Postcard → Skyline** for a landscape SVG or **Wrapped** for a square summary. Both omit individual model names and profile information. Counts are off by default every time. **Lab names and shares can still reveal your usage mix.** Review before sharing. Nothing is posted for you.

Skyline includes previous labs only with Echo on; Wrapped uses the current frame. A focused view exports just that lab.

![Fictional Wrapped postcard showing lab shares with token counts off](assets/wrapped.png)

## Install

Requires Hermes Agent 1.0.2 or later, Hermes Desktop with plugin support, the dashboard API and a profile that records `session_model_usage`. No extra plugin dependencies. This is a community project, not a claim of catalog approval. Read [Privacy](#privacy) before installing.

### On the machine running Hermes

Use Git and the Hermes CLI on macOS or Linux. Clone the project from its trusted repository using **Code → HTTPS** on GitHub, enter the checkout and verify the revision against the release you chose. A downloaded ZIP is not a Git checkout. From the clean checkout root, run the following, stopping on any error:

```sh
hermes plugins validate . --install-deps
hermes plugins install "file://$PWD" --ref "$(git rev-parse HEAD)" --no-enable
hermes plugins enable token-grid
hermes plugins doctor token-grid --ci
```

A local checkout can show a custom-source warning. Proceed only if you trust the code. Confirm the doctor check passes. If Desktop runs on this machine with the same Hermes home, skip the next step.

### Only if Desktop is on a different machine

The host installation alone does not install the interface on a separate native client. Use the **same revision** on both machines. If the client already has a managed Token Grid installation, use that installation instead of adding another copy. Otherwise place `desktop/plugin.js` from the verified checkout at `desktop-plugins/token-grid/plugin.js` under the client’s Hermes home (usually `~/.hermes`). Create the folder if missing. Do not overwrite a modified file or keep duplicate copies.

### First launch

Open **Plugins → Installed** in Desktop, enable the Desktop contribution and select **Token Grid** in the sidebar or command palette. Choose **Play your history**, **Explore a demo** or **Show my city**. No usage yet? Explore the demo, then choose **Profile** to return. **Welcome** reopens the guide without resetting city choices.

### Troubleshooting and removal

- **Missing sidebar entry:** confirm the Desktop toggle, then use **Reload desktop plugins** in the command palette. Quit and reopen Desktop if needed.
- **Usage unavailable:** check the connection, active profile and backend enablement. If versions differ, align both releases and reload. A partial history shows an omission notice.
- **Upgrading:** record the current revision and back up the plugin cache first. Keep both ends on the same revision.
- **Removing:** disable the Desktop contribution, run `hermes plugins disable token-grid` then `hermes plugins remove token-grid` on the host. Remove any separately installed client copy. To discard sampling history remove only the plugin’s cache directory after disabling it. Never remove `state.db`.

## Choose a city

**Local & Open** groups recognized open families, local labels and size-tagged models, including hosted instances. **Collective** groups names with a distinct `ensemble` or `collective` prefix. Labels do not verify hardware or billing routes. Unrecognized names go to **Other**. Assign custom presets in the rankings.

Select a **model tower** in By Model, or a **model name** in the rankings. Select a city and press **Save**. A ◆ marks a custom choice. Choose **Automatic** and save to remove it. This changes the entire timeline for that exact displayed label, including past frames, Echo and postcard lab shares. Different routes with the same sanitized label move together. It never edits usage records or changes model routing.

Overrides store only the model label and city in the Desktop plugin’s local preferences for this connection and profile, not on the backend. Repeat on a different client if needed. Demo choices are temporary and separate from real preferences. If saving cannot be verified, check the setting again before relying on it. The first-run dismissal is stored locally for the same connection and profile.

## Privacy

The backend opens only the current routed profile’s `state.db` in SQLite read-only mode. It reads usage counters, model names, timestamps and numeric row keys. To detect reused row keys, it hashes the full model name and session ID together with `task`, `provider`, `billing_provider` and `billing_mode` when present, on the host only. **It never queries messages, titles, provider endpoints or credentials.** The connected Desktop client receives usage increments and sanitized model labels over Hermes, including on remote connections, not session IDs, task or provider fields, or the digest. Treat the on-screen view as private.

While a surface is visible, it requests a snapshot about every ten seconds, including when displaying the built-in demo. A recognized temporary network failure gets one retry. If a refresh fails during replay, the view hides usage and can resume from the saved time after fresh data arrives. The position is in memory only; changing profile or connection, opening the demo or closing the view discards it. There is no separate background service or model hook. The active profile’s `plugin-data/token-grid/samples.sqlite` stores numeric row keys, prior counters, timestamped increments and SHA-256 digests, not raw identifiers. If the digest is missing or changes, the current counters replace the cached history for that row. This includes a one-time reset of timing detail from older caches. Neither this cache nor a profile database belongs in the repository. A missing or incompatible source produces an unavailable state, not simulated usage. An empty history offers a labeled demo.

## Reading the numbers

- Traffic = uncached input + cache reads + cache writes + output. Fresh excludes cache reads. Reasoning is not added again. Calls counts recorded requests, including auxiliary work. These numbers are neither cost nor a quality score.
- Each frame uses only increments ending on or before its cutoff. **Historical timing is approximate.** The initial import and increases during closed periods go to the last observed activity time of each accumulating row. There is no claim of per-request accuracy. Counter corrections or resets rebase the row. Deleted rows disappear. Without cache access each refresh is a new import.
- 24H uses 24 rolling hour buckets. Day ranges use the viewer’s local calendar including today. Echo compares with the immediately preceding window, which can include a full day against a partial today. Rise & Fade shows up to seven days or four hours. Playback uses one linear height scale calculated across the selection, so equal additions give equal growth even for the leader. Changing the view, width or data can change the scale. A taller Echo outline can expand it. Postcards fit the exported frame. Narrow layouts group smaller entries into Rest; the breakdown lists the individual amounts.
- **Milestones** mark first positive activity in the selected period, changes of outright leader and the first frame with at least 10% Local & Open share. Focus a lab to follow its models instead. With Rise & Fade a lead can change when old activity expires.

## Development

Run `python -m unittest discover -s tests -v` in a Hermes Python environment with FastAPI and its test client, `node --check desktop/plugin.js`, and `TZ=America/New_York python tests/check.py docs/index.html` with Node 22. The last command regenerates the demo. Validate the checkout with `hermes plugins validate . --install-deps` in a disposable environment before distribution. Contributions should include a regression test and only fictional fixtures and screenshots. Please do not attach profile databases or private usage logs to issues.

[MIT license](LICENSE) · Independent community project.
