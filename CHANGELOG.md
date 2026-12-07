# Changelog

## Unreleased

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
- **Injection** — a system-prompt section and a runtime `system-one` skill that
  travel with the plugin.
- **Approval answerer** — opt-in `approval/request` listener for sandbox
  escalations, fail-closed, denylist first.
- **Intuition gate** — opt-in preset-scoped `tools/pre-execute` reviewer: a
  confident low-risk call is allowed, everything else delegates to the normal
  approval path.
