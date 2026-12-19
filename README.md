# dsh-think-summary

[English](README.md) | [简体中文](README.zh-CN.md)

[![upstream npm](https://img.shields.io/npm/v/@drifter-yh/dsh-think-summary?label=upstream%20npm)](https://www.npmjs.com/package/@drifter-yh/dsh-think-summary)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![DeepSeek Harness 0.3.0-rc.3 / rc.4](https://img.shields.io/badge/dsh-0.3.0--rc.3%20%7C%20rc.4-4D6BFE)](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.4)

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin that turns each
reasoning step into **one or two plain sentences**, so a 30-minute long-horizon run stays
skimmable. The full chain of thought is still one click away.

> Community plugin. Not affiliated with or maintained by DeepSeek AI.

Fork maintained by [koutakutenn-sys](https://github.com/koutakutenn-sys) at
[koutakutenn-sys/dsh-think-summary](https://github.com/koutakutenn-sys/dsh-think-summary).

## The problem

Harness renders the model's **raw** chain of thought. In a long task that means:

- collapsed: a one-line excerpt that tells you nothing, plus a step list like
  "ran a command, read a file, searched code";
- expanded: several thousand words of stream-of-consciousness, in the order the model
  happened to think it.

Codex feels different because it shows a **summary that the model itself produces**
(OpenAI's reasoning-summary channel). DeepSeek has no such channel — the only way to get
that experience is to generate the summary locally, one extra cheap call per step.

## What it does

Before:

```text
› 思考   The user reports a UI issue after the latest changes: a message shows raw
         evidence (the fallback) at the front, trace panel shows 24 tools…
```

After:

```text
› 思考  我已检查摘要的请求流程，接下来核对额度逻辑。
```

- The native **Think** row can show a completed reasoning block's summary before
  the assistant starts answering. Expand the row to read the original or use the
  official translation. Harness still renders assistant images.
- An overflowing summary scrolls after 300 ms of hovering. Moving the pointer
  away or clicking the row resets the scroll.
- Summaries are saved locally and restored after a restart. Steps older than
  three hours only look up existing summaries.

## Install

Install this fork from GitHub for Harness `0.3.0-rc.3` / `0.3.0-rc.4` support.

```bash
dsh plugin --profile web add github:koutakutenn-sys/dsh-think-summary
```

On Desktop, enter `github:koutakutenn-sys/dsh-think-summary` under **Plugins → Add plugin**.

Restart Harness once after installing: the host half is loaded as a forked module and
cannot be hot-swapped.

## Configure

Configuration lives in your profile's `cordis.patch.yml` (or the plugin's config panel):

```yaml
- id: think-summary
  name: '@drifter-yh/dsh-think-summary'
  config:
    provider: opencode-go          # any registered LLM route
    model: deepseek-v4.1-flash     # a cheap, fast model is the point
    enabled: true                  # master switch; false = no model calls at all
    maxOutputTokens: 2000          # budget for (reasoning + answer) tokens
    maxInputChars: 6000            # longer reasoning is clamped head+tail
    maxCallsPerSession: 300        # per-session cost ceiling
    maxCallsTotal: 600             # per-process cost ceiling
```

| Key | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Master switch. `false` keeps the UI but makes no model calls. |
| `provider` / `model` | `opencode-go` / `deepseek-v4.1-flash` | Route used for summarising. |
| `maxInputChars` | `6000` | Reasoning is clamped head+tail beyond this. |
| `maxOutputTokens` | `2000` | Total completion budget. |
| `timeoutMs` | `25000` | Per-call timeout. |
| `minChars` | `160` | Steps shorter than this are not worth a call. |
| `maxCallsPerSession` / `maxCallsTotal` | `300` / `600` | Hard cost ceilings. |
| `cacheFile` | `~/.dsh/storages/think-summary/cache.json` | Persisted cache. |

Emergency switch: `localStorage.setItem('dsh-think-summary.enabled', 'false')` in the
browser disables requests for that page without touching the profile.

## How it works

```text
browser                                              host process
┌───────────────────────────┐   POST /summarize   ┌──────────────────────────────┐
│ collapsed Think preview   │ ──────────────────▶ │ ctx.llm.stream()             │
│ reasoning block completion│ ◀────────────────── │   provider/model from config │
│                           │     1–2 sentences   │ content-hash cache + budget  │
└───────────────────────────┘                     └──────────────────────────────┘
```

- The client anchors summaries to the native collapsed reasoning previews.
  Clients without portal support use the composer and reply footer slots.
- A completed reasoning block can request a summary while the rest of the turn
  is still streaming.
- The host reuses summaries by a hash of the clamped reasoning text and saves the
  latest 2,000 entries to disk. Older steps use the cache-only `/lookup` endpoint.
- If a summary is unavailable, the native preview retains its original excerpt.

## Cost and latency

Generating an uncached summary makes a separate model call. Cost and latency
depend on the configured model and input length. Opening steps older than three
hours only reads the cache.

The client allows **60 generation requests per 10 minutes** in a sliding window.
When the window is full the row shows `摘要已暂停` (summary paused) and recovers
automatically once it slides — replacing the old lifetime cap of 240 requests per page,
which a long-lived desktop window could exhaust permanently. Host-side `skipped` answers
(budget exhausted / disabled) suppress that text for ten minutes, so scrolling a row in and
out no longer re-hits the endpoint.

## Privacy and security

- Reasoning text is sent only to the provider configured for summary generation.
- Summaries are cached locally at `~/.dsh/storages/think-summary/cache.json`.
- The HTTP endpoint (`/dsh-think-summary/*`) accepts loopback connections only, caps
  request bodies at 512 KB, requires `POST` for summarising, and runs at most two model
  calls at a time.
- No telemetry, no analytics, no network calls other than the model request.

## Compatibility

- Supported Harness versions are `0.3.0-rc.3`, `0.3.0-rc.4`, and `>=0.2.2-rc.1 <0.2.3-0`. On
  `0.3.0-rc.3` / `0.3.0-rc.4`, the host WebServer authenticates summary requests.
- The native reasoning row supports `@deepseek-ai/dsh-experimental-cot-translation-bundle`.

## Limitations

- **Chinese bullets only** — the prompt asks for Chinese; other languages are not wired up.
- **Reasoning effort cannot be disabled** on routes that only expose `low/high/max`, so
  `maxOutputTokens` must leave room for thinking. That is why the default is 2000.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| No bullets anywhere | Check the plugin is enabled and open `/dsh-think-summary/status` on the same origin as your signed-in Harness session. |
| Row shows `摘要已暂停` | Hover for the reason: rate window (wait for it to slide) or budget (raise the host ceilings) |
| `skipped: budget` | Raise `maxCallsPerSession` / `maxCallsTotal` |
| `摘要输出超长` in the host log | Raise `maxOutputTokens` or lower `maxInputChars` |
| Summaries stop after a Harness update | Open an issue with the Harness version and the console error |

## Development

```bash
node --check index.js
node --check client.js
npm pack --dry-run
```

Releases are published from CI on tag push (`.github/workflows/release.yml`) with npm
provenance; it needs an `NPM_TOKEN` repository secret.

The host half is a Cordis plugin (`apply(ctx, config)`); the client half is an ESM
module registered through `window.__ModuleLoader__.load`.

## License

Copyright © 2026 [KouTakutenn (koutakutenn-sys)](https://github.com/koutakutenn-sys).
See [LICENSE](LICENSE) for the MIT license covering the changes in this fork.
The upstream project and other third-party notices are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
