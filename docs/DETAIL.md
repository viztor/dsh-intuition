---
description: 'How dsh-intuition maps the System One protocol onto DSH seams, which providers it supports, and where it fails closed.'
kind: 'note'
---

# System One

System One is the decision-model protocol behind TypeSafe's Jev. A request sends
one piece of state and any number of typed questions; the answer is a probability,
a choice, or a score, not prose. That makes it the cheap half of an agent: the
frontier model decides what to do, and a decision model answers the narrow
questions that sit underneath.

## What this plugin adds

**A `jev` tool.** The model can ask several independent judgments about the same
state in one call. Each question is `noul` (probability of yes), `choice` (one key
from a closed set), or `score` (a position on ordered levels). The result is
compact: a probability, a selected key with its confidence, or a score with its
level label.

**An opt-in approval gate.** When `approval.enabled` is on, the plugin listens on
`approval/request`, judges whether the pending tool call is safe to run without
asking, and returns `allowed-once` only above the threshold. Everything else —
an unknown call, a denylisted command, a timeout, a rate limit, an unreadable
answer, a missing key — delegates to the normal prompt. The gate is off by
default.

It does not shell out to `jev` or `jev-mcp`. A child process would hold the
credential, timeout, retry, cache, and logging outside the harness, and the
approval seam needs all five inside it.

## Providers

System One is a protocol, so the model is a configuration choice. A **provider**
is an endpoint and a credential; a **model** is an id that endpoint serves.

### Providers

| `provider` | Endpoint | Key |
| --- | --- | --- |
| `typesafe` | `api.typesafe.ai/v1/systemone` | `TYPESAFE_API_KEY` |
| `vercel` | AI Gateway evaluation route | `AI_GATEWAY_API_KEY` |
| `openrouter` | OpenRouter decisions | `OPENROUTER_API_KEY` |
| `commandcode` | Command Code decisions | `COMMANDCODE_API_KEY` |
| `opencode-go` | OpenCode Go | `OPENCODE_API_KEY` |
| `opencode-zen` | OpenCode Zen | `OPENCODE_API_KEY` |
| `cloudflare` | Workers AI | `CLOUDFLARE_API_TOKEN` + `accountId` |
| `custom` | `endpoint` from config | `JEV_API_KEY` |

### Models

| `model` | Vendor | $/M in | Served by |
| --- | --- | --- | --- |
| `jev-latest` | TypeSafe | 0.042 | `typesafe` |
| `jev-1.14` | TypeSafe | 0.042 | `opencode-go` |
| `jev-1.13` | TypeSafe | 0.042 | `opencode-zen` |
| `jev-1.13-free` | TypeSafe | 0 | `opencode-zen` (keyless) |
| `typesafe-ai/jev` | TypeSafe | 0.042 | `vercel` |
| `typesafe/jev` | TypeSafe | 0.042 | `commandcode` |
| `typesafe/jev-1.14` | TypeSafe | 0.042 | `openrouter` |
| `gemini-decision-1` | Google | 0.10 | `opencode-zen` |
| `gpt-6-luna-decision` | OpenAI | 0.10 | `opencode-zen` |
| `clef` | Cloudflare | 0.24 | `cloudflare` |
| `clef-flash` | Cloudflare | 0.038 | `cloudflare` |
| `clef-omni` | Cloudflare | 0.15 | `cloudflare` |
| `clairic` | Cloudflare | 0.24 | `cloudflare` |
| `clairic-flash` | Cloudflare | 0.10 | `cloudflare` |

The table is metadata, not an allowlist. A model id it does not know still runs;
it inherits the provider's vendor and default price, so a newly released model
works before the table learns about it.

```yaml
provider: cloudflare
accountId: '<account-id>'
model: clef-omni      # one provider, any model it serves
```

Decision models bill input only; output is free everywhere above. Cloudflare's
rates come from its Workers AI pricing page and are current as of 2026-12:
clef-flash dropped from $0.090 to $0.038 in exchange for a 24K hosted context,
clef-omni is $0.150, clef and clairic are $0.240, and clairic-flash is $0.100.

## Content types

Modality belongs to the model, not the provider. The router skips a route whose
model cannot read the content, so a fallback chain can move an image request from
a text-only primary to a vision model instead of failing.

| model | reads | context |
| --- | --- | --- |
| `jev-latest`, `jev-1.14`, `jev-1.13`, `jev-1.13-free` | text, image | 64K |
| `gemini-decision-1` | text, image, audio, video, PDF | 262K |
| `gpt-6-luna-decision` | text, image | 1.05M |
| `clef` | text, image, video | 65K |
| `clef-flash` | text, image, video | 24K |
| `clef-omni` | text, image, audio, video | 64K |

Clairic is a different schema — extraction, computation, forecasting — so the
Cloudflare provider refuses it rather than sending a System One request it would
reject.

### Images

Pass images in `assets` and reference each name from `state`:

```json
{
  "state": "screenshot\nIs the chart readable at this size?",
  "assets": [{ "name": "screenshot", "mediaType": "image/png", "base64": "..." }],
  "questions": [{ "id": "readable", "type": "noul", "instructions": "Is it readable?" }]
}
```

The client sets `TypeSafe-Danger-Zone-Images: true` and only routes to a provider
that forwards assets — the TypeSafe family, including the OpenCode gateways.
Cloudflare's Clef reads images in its own format, so it is not offered for
assets yet.

Observed on the keyless route: a 272×272 image is rejected with `Invalid image
dimensions`, while 288×288 and larger are accepted. Use 512×512 as a safe
default.

### Aliases

The earlier one-word names still work and expand to a provider plus a model:

| alias | expands to |
| --- | --- |
| `official` | `typesafe` |
| `opencode` | `opencode-go` |
| `opencode-free` | `opencode-zen` + `jev-1.13-free` |
| `gemini-decision` | `opencode-zen` + `gemini-decision-1` |
| `gpt-decision` | `opencode-zen` + `gpt-6-luna-decision` |
| `clef` | `cloudflare` + `clef` |
| `clef-omni` | `cloudflare` + `clef-omni` |

Only `typesafe` and `commandcode` serve TypeSafe's own Jev; `vercel`,
`openrouter`, and the `opencode` tiers are gateways that front it. Gemini
Decision 1 and GPT-6 Luna Decision are **not** TypeSafe: Google and OpenAI
publish decision models that speak the same System One request and response
shape, and OpenCode serves all of them behind one endpoint, so only the `model`
id differs. The protocol is shared; the model is not.

### What a result shows

Every call reports four things, because a gateway makes the obvious answer wrong:

- **vendor** — whose model answered (`TypeSafe`, `Google`, `OpenAI`, `Cloudflare`)
- **model** — the exact id (`gemini-decision-1`, not "Gemini")
- **route** — who served it (`OpenCode Zen`, `Command Code`, …)
- **cost** — the provider's own figure when it sends one, otherwise the table
  price applied to the reported token counts, marked `~`.

A rendered line looks like:

```
Google gemini-decision-1 · ~$0.000010 (100 in / 0 out tokens)
OpenCode Zen route
```

The same request through `opencode-free` renders `TypeSafe jev-1.13-free · free`,
and a fallback changes the route line. The model and the route are never inferred
from configuration; they come from the response.

`opencode-free` calls `jev-1.13-free` without any credential: the response reports
`billing_source: "free"` and `cost: 0`. It is a limited-time offer, rate-limited
per IP, and its state still leaves the machine — so treat it as a convenient
default, not a private channel.

OpenCode Go includes `jev-1.14`, but it is not free: decision models are billed
at list price ($0.042 per million input tokens, output free) against the plan's
allowance — $10 on Go, $40 on Go Plus, $15 on Go Teams. The five-hour, weekly,
and monthly limits still apply. The zero-cost `jev-1.13-free` sits on the Zen
list, not the Go list, and is a limited-time offer.

`cloudflare` needs `accountId` in config. The ambient `CLOUDFLARE_ACCOUNT_ID` is
deliberately ignored: this machine exports one for a different account, and an
ambient id would authenticate and bill against the wrong place.

## Credential

In order:

1. `apiKey` — a direct override for the active provider.
2. `keys[provider]` — one key per provider, so switching providers never reuses
   the wrong credential.
3. `keyEnv` — a renamed environment variable, when the default name is taken.
4. The provider's own environment variable.
5. `$XDG_DATA_HOME/opencode/auth.json` for the `opencode` family — only the plain
   API-key shape, because an OAuth entry would need a refresh this plugin does
   not perform.
6. `$XDG_CONFIG_HOME/jev-cli/credentials.json` — the store `jev auth set` writes.

`opencode-free` skips all six; it sends no credential at all.

## Fallback

`fallback` is an ordered list tried after the primary fails. Each entry is a
provider name, or an object when that route needs its own model or key:

```yaml
provider: opencode-free
fallback:
  - official
  - provider: opencode
    model: jev-1.14
    apiKey: '...'
```

Fallback happens on a missing key, a dead credential (401/403), a rate limit,
a 5xx, an unreachable host, a timeout, or an unreadable answer — the failures
another provider can fix. It does not happen on 400/409/413/422 or on a local
validation error: those would be rejected identically everywhere. The result
names the route that answered, and if every route fails the last error is
reported.

`apiKey` and `keyEnv` apply to the primary only. A fallback uses `keys[provider]`,
its own `apiKey`/`keyEnv`, or the provider's environment variable — so switching
providers cannot silently send the wrong credential.

## What it injects

Two pieces of guidance travel with the plugin, so they work in every workspace
without a file on disk:

- **A prompt section** named `dsh-intuition` (order 2750) stating when `jev` is
  worth a call and that it returns probabilities rather than prose.
- **A runtime skill** named `system-one`, registered through `ctx.skills`, with
  the full guidance: state design, question design, reading confidence,
  thresholds, routes, and privacy.

Both attach only when their service exists, read with `ctx.get('systemPrompt')`
and `ctx.get('skills')`. A profile without either still gets the tool.

## Configuration

```yaml
- id: dsh-intuition
  config:
    provider: official
    model: jev-latest
    timeoutMs: 8000
    maxStateChars: 12000
    approval:
      enabled: true
      threshold: 0.95
      tools: [bash]
      denyPatterns: [sudo, 'git push', '--force']
```

## Limits

- The approval gate judges the tool name and parsed arguments. A shell command
  assembled from a variable it cannot see is a command it cannot judge; those
  delegate to the prompt.
- `noul` answers carry a probability but no separate confidence. The gate uses
  the probability alone.
- The judgment is a model's estimate, not a sandbox. The denylist runs first and
  the default threshold is deliberately high.
- The call-argument cache is bounded and short-lived; the durable audit remains
  the approval service's ask/outcome pair.
