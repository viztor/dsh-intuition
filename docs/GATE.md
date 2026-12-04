---
description: 'Whether to ship as dsh-intuition, what DSH already provides around approvals, and how the Intuition gate differs from the built-in Auto review.'
kind: 'note'
tags:
  - system-one
  - approval
  - release
---

# The Intuition gate

> [!summary] Verdict
> **Name:** ship as `dsh-intuition`; the name is free on npm, and `system-one`
> stays the protocol and the skill. **Gate:** build it as a permission preset
> with a prepended `tools/pre-execute` reviewer, the same shape DSH's Auto review
> uses — not as a hidden `approval/request` answerer. **Same prompt:** no, the
> built-in reviewer prompt is not exposed and the Auto slot takes no reviewer.
> Reuse its taxonomy, not its literal string.

## What DSH already gives us

Read from the installed `0.2.3-alpha.3` packages, not from memory:

| Piece | What it allows | What it does not |
| --- | --- | --- |
| Approval policy | `ask` or `never` only | No third value, no "auto" policy |
| Permission presets | A config table of `{ sandbox, approval, name, description }` | A plugin cannot add a reviewer-backed preset |
| `registerAuto(admit)` | One fixed slot for the Auto preset | Takes an admit gate, not a reviewer |
| Auto review | Prepended `tools/pre-execute`; reviews every call before its body | Prompt and decision code are internal |

So the built-in capacity is real but narrow: Auto owns the one reviewer slot.
Everything else is composition — a preset row the user selects, plus a listener
that activates only while that preset is current.

## Can Intuition replace Auto's reviewer?

**Not through a supported seam.** `@deepseek-ai/dsh-experimental-auto-review`
holds `REVIEW_POLICY` as a module constant, returns a fixed
`{ risk, decision, reason? }` JSON object, and is the only caller of
`permissionPresets.registerAuto`. There is no config for the reviewer model or
its prompt.

**What is replicable** is the shape, and that is enough:

1. A preset row sets `sandbox: danger-full-access` and `approval: ask`.
2. A prepended `tools/pre-execute` listener checks
   `permissionPresets.current(session) === 'intuition'`.
3. It classifies the call as low / medium / high and returns
   `allow`, delegates, or (opt-in) `deny`.
4. Under `ask`, a non-allow decision reaches the human; under `never`, the
   human prompt is refused and the call does not run.

The taxonomy is the part worth keeping: low is ordinary project-local work,
medium is irreversible or outside the workspace, high is secrets, exfiltration,
and security controls. Copy the classes, not the paragraph — a copied prompt
drifts from upstream with no version marker.

> [!warning] A decision model is a weaker reviewer
> The Auto README already says it can allow unsafe actions. Jev is smaller and
> cheaper than the agent's model. The gate therefore allows **only** a
> confident `low`; medium, high, ambiguity, and every failure delegate. It is a
> screener that removes the boring interruptions, not a replacement for a
> frontier reviewer.

## The gate as built

`lib/gate.js`, wired behind `gate.enabled`:

```yaml
- id: dsh-intuition
  config:
    gate:
      enabled: true
      preset: intuition       # the preset row the user selects
      minConfidence: 0.9
      maxStateChars: 4000
      denyHighRisk: false     # true makes high-risk a final denial
```

The profile needs the matching preset row:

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

Behavior: a confident `low` returns `allow`; anything else calls `next()`, so the
normal approval path decides. `denyHighRisk` turns a confident `high` into a
`deny` with a reason. A missing key, a timeout, or an unreadable answer delegates.
The gate never reviews the `jev` tool itself.

## What the other plugins teach

- **`dsh-healer`** — the release shape to copy: `engines.dsh`, a
  `dsh.compatibility.dshReleases` map, `locale/en` + `locale/zh`, an icon, a
  detail document, `README.zh.md`, and a `files` list that includes all of them.
- **`@mars-sea/dsh-commandcode-provider`** — shipped a command guard on
  `approval/request`, then **removed it** in favour of DSH's own approval
  tooling. Lesson: do not duplicate the host's approval system. Scope the gate
  to a preset the user deliberately selects.
- **`dsh-tinyfish`** — registers providers into an existing service and keeps a
  `dsh.compatibility` map; the same pattern as registering our route table.
- **`dsh-sticky-prompt`** — a UI-only plugin; relevant only if Intuition later
  needs a settings page or a decision row in the transcript.
- **Auto review** — the operational details worth copying: prepend the listener,
  fail closed, use structured error codes (`AUTO_REVIEW_DENIED` /
  `AUTO_REVIEW_FAILED`), keep locale-owned prompt strings, and pin `never` in
  delegated children so a denial is final.

## Release as dsh-intuition

`dsh-intuition` returns 404 on the npm registry, so the name is free. Recommended
layout:

```
dsh-intuition/
  package.json        name dsh-intuition, MIT, engines.dsh, dsh.bundle.patch
  cordis.patch.yml    one row, defaults documented inline
  lib/                index.js, system-one.js, providers.js, credentials.js,
                      skill.js, gate.js
  locale/en.json      meta.title "Intuition", description, detail
  locale/zh.json
  docs/DETAIL.md      what it does and where it fails closed
  docs/GATE.md        this note
  icon.svg
  README.md / README.zh.md
  CHANGELOG.md
```

Renamed on 2026-12-04. The profile now records
`dsh-intuition: link:~/dev/dsh-intuition` and lists `dsh-intuition` in
`dsh.profile.bundles`. The switch used the order that keeps the loader
resolvable at every step:

1. remove the old bundle while its path still exists
2. rename the directory and `package.json`
3. install from the new path
4. restart, then confirm the `jev` tool and the `system-one` skill are present

## Open questions

- Should the gate allow `medium` when the current user message explicitly
  authorizes the action, target, and scope? Auto does; that needs the session's
  instruction role, which is a larger input than the gate reads today.
- Should the gate share the approval verdict cache, or keep its own? A shared
  cache risks a stale allow outliving an instruction change.
- Does the Intuition preset belong in the shipped profile, or stay a documented
  opt-in? Shipping it changes the composer menu for every user.
