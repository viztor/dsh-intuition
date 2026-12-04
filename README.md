---
description: 'Fast System One judgments inside DeepSeek Harness: a typed jev tool, an injected skill, and a preset-scoped review gate.'
kind: 'package-bundle'
---

# dsh-intuition

Fast, calibrated judgments inside DeepSeek Harness. The model answers a typed
question — yes/no, one of a set, or a position on a scale — and code acts on the
probability. It does not write prose.

Three surfaces, one client:

- a **`jev` tool** for narrow judgments (`noul`, `choice`, `score`);
- an **injected skill and prompt section** so the model knows when a decision
  model is the right tool;
- an opt-in **Intuition gate** that reviews tool calls before they run when its
  permission preset is selected.

It talks HTTP directly. `jev` and `jev-mcp` stay useful for humans and other
harnesses, but this plugin does not spawn them.

## Install

```sh
dsh plugin --profile web add dsh-intuition
```

From a checkout instead: `dsh plugin --profile web add ./dsh-intuition`.

Then set a key, or use the keyless default:

```sh
jev auth set --provider official   # writes ~/.config/jev-cli/credentials.json
```

## Configure

The row defaults to the keyless free route with both gates off:

```yaml
- id: dsh-intuition
  config:
    provider: opencode-free
    approval:
      enabled: false
    gate:
      enabled: false
```

A **provider** is an endpoint plus a key (`typesafe`, `vercel`, `openrouter`,
`commandcode`, `opencode-go`, `opencode-zen`, `cloudflare`, `custom`). A
**model** is an id that endpoint serves (`jev-1.14`, `clef-omni`,
`gemini-decision-1`, …). Modality is a model property: Jev reads text and images,
Gemini Decision also reads audio, video, and PDF, Clef reads text, images, and
video.

`fallback` lists providers to try when the primary fails for a reason another
provider could fix. See [`docs/DETAIL.md`](docs/DETAIL.md) for the endpoint,
model, and price tables, the credential order, and the limits.

## The gate

The gate is a System One reviewer in front of tool execution, the same shape as
DSH's experimental Auto review: a preset sets full access and `ask`, and the
reviewer allows only a confident low-risk call. Add the preset row, then enable
the gate:

```yaml
- id: permission-presets
  config:
    presets:
      intuition:
        sandbox: danger-full-access
        approval: ask
        name: Intuition
        description: Fast System One review before each call; ambiguous actions ask you.
```

See [`docs/GATE.md`](docs/GATE.md) for what DSH exposes, why the built-in Auto
reviewer cannot be swapped, and the release plan.

## Tests

```sh
node test/system-one.test.mjs && node test/approval.test.mjs && node test/gate.test.mjs
```
