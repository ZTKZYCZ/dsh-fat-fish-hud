# 大肥鱼用量悬浮窗 · dsh-fat-fish-hud

A DeepSeek Harness plugin that puts a compact, always-on-top usage widget on your
Windows desktop: live balance, spend, tokens and API calls, a per-conversation
task list that jumps back to any turn, and a circular progress chip.

> Windows 10/11 + DSH Desktop. The plugin installs and starts the bundled
> `FatFishHud.exe` automatically; everything stays local.

## Features

- **Four live rows** — balance, tokens, spend and API calls. Balance and spend
  toggle together between CNY and USD (one unit, no mixed numbers); tokens
  toggle between compact and exact values.
- **Task list** for the active conversation, newest first: running (blue open
  arc), done (green closed ring), interrupted/abnormal (yellow), result-export
  failure (red). Click any row and DSH jumps to that turn (UI Automation on the
  built-in turn rail; DSH must be running and not minimised).
- **Collapsed circular chip** — the whale, a four-character state label
  (梳理/分析/答复/完成/异常) and a 100-tick progress ring: it spins while
  thinking or analysing, fills while answering, breathes green when done,
  yellow on interruption/abnormal, red on export failure.
- **Light / dark themes**, draggable, collapsible, remembers position and theme.
- **Local only** — the plugin writes `data.json` under `%LOCALAPPDATA%`; the
  widget reads it. No telemetry.

## Install

### From the plugin market

Install **Fat Fish HUD** from the DSH plugin market (or the DSH Plugin Manager).
On the next load the plugin copies `FatFishHud.exe` to
`%LOCALAPPDATA%\dsh-fat-fish-hud\` and starts it. The widget is unsigned, so
Windows SmartScreen may ask once: **More info → Run anyway**.

### Manual

Add this repository's folder through the DSH Plugin Manager (install from a
local folder), enable **Fat Fish HUD**, then restart DSH. The widget appears
automatically; the bundled exe can also be started by hand from
`%LOCALAPPDATA%\dsh-fat-fish-hud\FatFishHud.exe`.

## Requirements

- Windows 10 / 11.
- DeepSeek Harness Desktop (the plugin runs in the desktop host and reads the
  live session/account data there).
- DSH must be running for fresh data; the widget still opens without it but shows
  the last values (`—` on a first run).

## How it works

The plugin (Host half) folds the active conversation's events — turns, steps,
tool calls and answers — reads the account balance and FX rate, and writes
`data.json` every second. The bundled WPF widget reads that file, so the UI is
never blocked by DSH and survives a DSH restart.

Turn jump uses Windows UI Automation to invoke the turn rail's
"jump to turn N" button, so it works with the built-in chat UI and no client
plugin.

## Privacy

- Balance comes from the DSH account service on this machine.
- FX rate comes from `api.frankfurter.app`; failure falls back to 7.2.
- No data leaves the machine other than those requests.

## License

MIT — see [LICENSE](LICENSE).
