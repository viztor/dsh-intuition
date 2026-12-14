# Changelog

## Unreleased

- **A real configuration panel** — the bundle now ships a browser half
  (`lib/client.js`) that registers into `plugins.bundle.config`, keyed by the
  package name, so Plugins → Intuition shows a form instead of nothing. It
  groups routing, limits, the approval reviewer, and the gate; every field
  carries a hint explaining its default and what moving it costs.
- **`Config` on the Host half** — `lib/config.js` declares the row schema, which
  is what puts the entry on Settings at all: the settings projection drops an
  entry with no volatile field, so without it there is no form to draw.
- **Flat settings keys** — the schema uses `approvalThreshold`, `gateEnabled`,
  and so on rather than nested objects, because the settings form resolves a
  field by a plain property lookup and cannot save through a nested node. The
  nested spelling that `cordis.patch.yml` used is still accepted, and wins over
  its flat alias.
- **Volatile references are unwrapped** — every panel-editable field reaches the
  plugin as a `{ get() }` reference. Reading one as a value is how a validated
  config still fails a `typeof` check, so `resolveConfig` unwraps first.
- **Panel edits apply live** — the client, the approval answerer, and the gate
  read their config at call time rather than at activation, so switching the
  reviewer on does not need a plugin restart. Both reviewers are now always
  mounted and check their own `enabled` flag first.
- **The skill is named `intuition`** — the runtime skill and the prompt section
  that points at it now use the plugin's own name; `system-one` remains the name
  of the protocol it teaches.
- **A proper display identity** — `locale/en.json` and `locale/zh.json` carry
  real titles and descriptions (`Intuition` / `直觉判断`), and the icon is redrawn
  as fill-only geometry so it stays legible at row size.
- **A feature image instead of a README dump** — `docs/DETAIL.md` and
  `docs/DETAIL.zh.md` are one illustrated line each, which is what the detail
  page renders; the reference material that used to sit there moved to
  `docs/REFERENCE.md`.
- **Empty model no longer breaks the free route** — the panel writes `model: ''`
  for an untouched field, and an empty string used to resolve as a model named
  `""`. That is not cosmetic: `keyless` belongs to the free *model*, so the empty
  field dropped the keyless flag and sent the stored OpenCode key, which the free
  route rejects with `401` while the same request without a key succeeds. An
  empty model now falls back to the alias's own model.
- **Judgments are cached for ten minutes** by default, and a hit says so. The key
  hashes route, model, state and questions, so only an exact repeat is reused —
  and repeats are common when several steps judge the same text. The result
  carries `cached: true` and the rendered line reads `· cached`, because a cached
  answer is otherwise byte-identical to a fresh one. Set `cacheTtlMs: 0` to always
  ask; the field is in the panel.
- **Criteria errors show the right shape** — a `choice` given an array, or a
  `score` given an object, now gets an error naming the form it should use with
  an example, instead of restating the rule it already broke.
- **Both DSH channels** — `engines.dsh` is now
  `>=0.2.2-rc.1 <0.2.3-0 || >=0.2.3-alpha.2 <0.2.4-0`, so the plugin loads on
  the rc channel (`0.2.2-rc.5`) and the alpha channel (`0.2.3-alpha.4`, plus
  future `0.2.3-rc.*`). The previous `^0.2.3-alpha.3` refused the rc channel.
- **Release matrix** — `dsh.compatibility.dshReleases` records `0.2.2-rc.5` and
  `0.2.3-alpha.4`; no host API this plugin uses changed across either channel,
  so no source port was needed.

## 0.1.0

First release, as `dsh-intuition` (formerly `dsh-system-one`).

- **`jev` tool** — typed `noul` / `choice` / `score` judgments, batched into one
  call, with the route, model, token counts, and cost in every result.
- **Provider routes** — `typesafe`, `vercel`, `openrouter`, `commandcode`,
  `opencode-go`, `opencode-zen`, `cloudflare`, `custom`, plus the keyless
  `opencode-free` default.
- **Models** — fourteen entries, including Jev, Gemini Decision 1, GPT-6 Luna
  Decision, and Cloudflare Clef; an unknown model id still runs on the
  provider's default price.
- **Modality-aware routing** — text, image, audio, video, and PDF support are
  model properties; a route that cannot read the content is skipped rather than
  failed. Images travel in `assets`.
- **Ordered fallback** — retries the next provider on a missing key, a dead
  credential, a rate limit, a 5xx, a timeout, or an unreadable answer, and never
  on a malformed request.
- **Key overrides** — `apiKey`, `keys[provider]`, `keyEnv`, the provider
  variable, OpenCode's `auth.json`, and the `jev` CLI store.
- **Injection** — a system-prompt section and a runtime `intuition` skill that
  travel with the plugin.
- **Approval answerer** — opt-in `approval/request` listener for sandbox
  escalations, fail-closed, denylist first.
- **Intuition gate** — opt-in preset-scoped `tools/pre-execute` reviewer: a
  confident low-risk call is allowed, everything else delegates to the normal
  approval path.
