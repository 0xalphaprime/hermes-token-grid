# Token Grid for Hermes

**Your AI usage, as a living city.** Watch the models you use grow into a skyline. Press **Play** to see when a new favorite took the lead, then select a tower to see which models drove the change.

**[▶ Try Token Grid Live](https://0xalphaprime.github.io/hermes-token-grid/)** · [Ask Hermes to install it](#install) · [What can it see?](#privacy)

The demo uses fictional data. Open it on your phone or computer and press **Play**. No account, download or installation required.

## Install

**Already using Hermes Desktop?** No download needed to get started. Click **Copy** in the top right of the box below, paste the message into a Hermes chat and send it.

```text
Help me set up Token Grid in Hermes Desktop:
https://github.com/0xalphaprime/hermes-token-grid

Check compatibility and look for an existing copy first.
Review the plugin. Tell me in plain English what it can
access and ask for my approval before making changes.

If I approve, install and enable the version you reviewed.
Verify it works and show me how to play my history.
Walk me through any clicks you need from me, one at a time.
```

**What you’re approving:** This installs a community plugin directly from GitHub. Token Grid reads model usage, not your conversations. It makes no extra AI calls and needs no new API key. [See privacy details](#privacy).

**Once it’s installed**, choose **Token Grid** in the sidebar → **Play your history**. No history yet? Choose **Explore a demo** instead. Select **Profile** to return to your own city.

[Prefer to install it yourself? Use the buttons in Hermes Desktop.](#install-without-chat)

[![Fictional replay: the OpenAI tower grows past Anthropic as usage accumulates. Open the live demo.](assets/replay.gif)](https://0xalphaprime.github.io/hermes-token-grid/)

*Fictional history, sped up for this preview. Each tower represents a group of related models. Its height shows usage, not dollars spent.*

## Try the demo

1. [Open the live demo](https://0xalphaprime.github.io/hermes-token-grid/) and press **Play**.
2. Watch OpenAI overtake Anthropic near the end of the replay.
3. Switch from **Traffic** to **Fresh**. Anthropic takes the lead again. Why? Traffic counts tokens read from a cache. Fresh leaves those reads out.

Want to see your own history? [Copy the setup prompt into Hermes](#install).

![Six labs at the end of the fictional replay, with OpenAI in the lead](assets/city.png)

## Explore your city

- **See what changed.** Drag the timeline back or open **Milestones** to jump to a change in the lead. Playback starts at **2×**. Turn **Motion** off to remove rank transitions.
- **Look inside a tower.** Select a lab to give each of its models a tower of its own. Rankings follow the selected metric. Ties favor earlier use, then name.
- **Spot a change in habits.** **Rise & Fade** lets inactive labs recede. **30-Day Run** shows daily trends. **Hermes Direct** combines usage into one tower.
- **Compare weeks.** At the end of cumulative playback, choose **7D → Echo** to compare the last seven days with the seven before them. **Eras** shows how you got there.

![The same fictional history focused on four models within one lab](assets/models.png)

### Make a postcard

Choose **Postcard → Skyline** for a landscape image or **Wrapped** for a square summary. Both save as SVG files without model names or profile information. You’ll see percentages unless you choose **Include counts**. **Lab names and shares can still reveal your usage mix.** Review the image before sharing. Nothing is posted for you.

Skyline includes previous labs only with Echo on. Wrapped uses the current frame. A focused view exports just that lab.

![Fictional Wrapped postcard showing lab shares with token counts off](assets/wrapped.png)

## Install without chat

For a first install in Hermes Desktop:

1. Open **Plugins → Install from Git**.
2. Paste the address below and choose **Review repository**.

   ```text
   https://github.com/0xalphaprime/hermes-token-grid
   ```

3. Check that you’re installing for the right profile. Keep **Agent plugin** and **Desktop UI** selected when offered. The first reads usage; the second displays your city. Review the source and permissions. Only choose **Install** if you trust them.
4. Open **Plugins → Installed** and make sure both parts of Token Grid are enabled. Select **Token Grid → Play your history**. You can reopen **Welcome** anytime without losing your city choices.

If Hermes says Token Grid is already installed, check **Installed** rather than forcing a reinstall. If your agent runs on another computer, start from the Desktop app where you want to see the city.

## Need help?

- **Can’t find Token Grid?** Open the command palette and search for **Open Token Grid**. If it’s missing, check **Plugins → Installed**, then run **Reload desktop plugins** from the palette. Quit and reopen Desktop if needed.
- **Seeing sample data?** Choose **Profile** to leave the demo. If your profile has no recorded usage yet, try again after using Hermes.
- **Usage unavailable?** Check that Desktop is connected to the right profile and that the agent plugin is enabled. If your agent runs on another computer, both computers need the same version of Token Grid.
- **Still stuck?** [Report a problem or share feedback](https://github.com/0xalphaprime/hermes-token-grid/issues/new/choose). Use fictional examples. Don’t post private screenshots, logs or databases.

## Privacy

Token Grid reads the current profile’s usage records without changing them. **It doesn’t read chat messages, conversation titles, provider endpoints or credentials.** It sends no third-party analytics. Your connected Hermes Desktop receives usage changes, times and cleaned-up model names, even if your agent runs on a different computer. Treat your screen as private.

While Token Grid is visible, it checks for new usage about every ten seconds, even when showing the built-in demo. The [standalone demo](#try-the-demo) is separate and never connects to your Hermes profile.

<details>
<summary>What gets stored, and what happens if the connection drops?</summary>

The backend opens the routed profile’s `state.db` in SQLite read-only mode. It reads usage counters, model names, timestamps and numeric row keys. To detect reused keys, it hashes the full model name and session ID with `task`, `provider`, `billing_provider` and `billing_mode` when present. Those identifiers and the hash stay on the host.

The profile’s `plugin-data/token-grid/samples.sqlite` stores numeric row keys, prior counters, timestamped increments and SHA-256 digests, not raw identifiers. If a digest is missing or changes, current counters replace the cached history for that row. This includes a one-time reset of timing detail from older caches. There’s no separate background service or model hook.

A recognized temporary network failure gets one retry. If a refresh fails during replay, the view hides usage and can resume at the saved time after fresh data arrives. Changing profile or connection, opening the demo or closing the view discards that in-memory position. Missing or incompatible data produces an unavailable state, not simulated usage. A partial history shows an omission notice.

</details>

## Choose a city

Select a model tower in **By Model** or a model name in the rankings. Choose a city and press **Save**. A ◆ marks a custom choice. Choose **Automatic** and save to undo it.

**Local & Open** groups recognized open families, local labels and size-tagged models, including hosted instances. **Collective** groups names with an `ensemble` or `collective` prefix. Unrecognized names go to **Other**. These labels don’t verify hardware or billing routes.

A change applies to the whole timeline for that displayed label, including past frames, Echo and postcard shares. Different routes with the same cleaned-up name move together. This never edits usage records or changes model routing.

Desktop saves only the label and city for each override in local preferences for this connection and profile. It also remembers your Welcome choice locally. Repeat on a different client if needed. Demo choices are temporary and separate. If saving can’t be verified, check the setting again before relying on it.

## Reading the numbers

- **Traffic** = uncached input + cache reads + cache writes + output. **Fresh** excludes cache reads. Reasoning isn’t added again. **Calls** counts recorded requests, including auxiliary work. These numbers don’t measure cost or quality.
- **Historical timing is approximate.** The first import and increases while the view was closed are assigned to each row’s last observed activity. Each frame includes only increments ending by its cutoff. Counter corrections or resets rebase the row. Deleted rows disappear. Without cache access each refresh is a new import.
- **24H** uses rolling hours. Day ranges use your local calendar, including today. **Echo** compares with the immediately preceding window, which can include a full day against a partial today. **Rise & Fade** shows up to seven days or four hours.
- **Tower height** uses one linear scale across the selection during playback, so equal additions give equal growth even for the leader. Changing the view, width or data can change the scale. A taller Echo outline can expand it. Postcards fit the exported frame. On a phone, **By Lab** fits every lab in one view (**Local** means **Local & Open**). In **By Model**, swipe sideways or use the arrows when more towers are available. You can scroll down to **Milestones** and **Eras** while playback continues.
- **Milestones** mark first positive activity in the selected period, changes of outright leader and the first frame with at least 10% Local & Open share. Focus a lab to follow its models instead. With Rise & Fade a lead can change when old activity expires.

## Advanced setup

<details>
<summary>Requirements, terminal installation and separate computers</summary>

Requires Hermes Agent 1.0.2 or later, Hermes Desktop with plugin support, the dashboard API and a profile that records `session_model_usage`. No extra plugin dependencies.

On the machine running Hermes, use Git and the Hermes CLI on macOS or Linux. From a clean checkout of the trusted repository, verify the revision and run the following, stopping on any error:

```sh
hermes plugins validate . --install-deps
hermes plugins install "file://$PWD" --ref "$(git rev-parse HEAD)" --no-enable
hermes plugins enable token-grid
hermes plugins doctor token-grid --ci
```

A local checkout can show a custom-source warning. Proceed only if you trust the code. Confirm the doctor check passes. If Desktop and the agent share the same Hermes home, enable the Desktop contribution under **Plugins → Installed**.

Installing only on the host doesn’t provision a separate native client. Use **Install from Git** on that client with the **Desktop UI** target and the same revision. Don’t duplicate a managed installation. For a manual client install only, place the verified checkout’s `desktop/plugin.js` at `desktop-plugins/token-grid/plugin.js` under the client’s Hermes home (usually `~/.hermes`). Don’t overwrite modified files.

</details>

<details>
<summary>Upgrade or remove Token Grid</summary>

Before upgrading, record the current revision and back up the plugin cache. Keep the agent and Desktop on the same revision.

To remove Token Grid, disable the Desktop contribution, then run `hermes plugins disable token-grid` and `hermes plugins remove token-grid` on the host. Remove any separately installed client copy. To discard sampling history remove only the plugin’s cache directory after disabling it. Never remove `state.db`.

</details>

<details>
<summary>Development and testing</summary>

Run `python -m unittest discover -s tests -v` in a Hermes Python environment with FastAPI and its test client, `node --check desktop/plugin.js`, and `TZ=America/New_York python tests/check.py docs/index.html` with Node 22. The last command regenerates the demo. With Playwright, Chromium and WebKit installed, run `python tests/mobile.py` to check the portrait layout and scroll behavior. Validate the checkout with `hermes plugins validate . --install-deps` in a disposable environment before distribution. Contributions should include a regression test and only fictional fixtures and screenshots.

</details>

[MIT license](LICENSE) · Independent community project.
