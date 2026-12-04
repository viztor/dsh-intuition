---
description: 'Where a System One decision model earns a tool call in this harness, and how to compose layouts and UI from candidates instead of generating them.'
kind: 'note'
tags:
  - system-one
  - ui
  - design
---

# System One in the workflow

> [!info] Thesis
> A decision model is not a smaller language model. It answers a question with a
> probability. Give it a closed set, a small state, and a high frequency, and it
> replaces a frontier call or a human interruption. Give it an open-ended task
> and it returns a confident number about something it cannot do.

## Where it earns a call

| Feature | Primitive | Why it fits | Failure mode | Status |
| --- | --- | --- | --- | --- |
| Approval safety gate | `noul` | High frequency, closed outcome, fail-closed is natural | A command assembled from variables the state does not show | Built, off by default |
| Skill routing | `choice` + companion `noul` | ~70 skills; routing is classification, not planning | Ambiguous requests, two skills both apply | Proposed |
| UI composition | batched `choice` | Closed candidate set; code assembles and validates | Root choice and knowing when to stop | Prototype proven |
| Tool / next-action selection | `choice` | The tool set is enumerable | Multi-step planning is a documented weakness | Cautious |
| Result triage | `choice` or `noul` | "transient / fatal / unrelated" is a small closed set | A novel error shape it has not seen | Proposed |
| Reranking context | `score` per candidate | Cheap, parallel, code owns the weights | Candidate coverage: it cannot pick what you did not send | Proposed |
| Claim verification | `noul` per claim | Evidence sits in the state; yes/no is the whole question | Missing the sentence that contradicts | Proposed |
| Compaction triage | `score` per message | High volume, low stakes | Summarising still needs a language model | Later |
| Session title / tags | `choice` | Trivial, frequent | None worth naming | Later |

## Where it does not belong

- Writing code, prose, diffs, SQL, or any free-form artifact.
- Multi-step planning. Root selection and deciding when to stop are Jev's
  documented jagged edges; code must bound both.
- Any judgment whose evidence is not in the state you send.
- Anything where "none of these" is possible but you did not offer it.

## Tool-call rules

1. **One call, many questions.** Independent judgments run together and cannot
   see each other, so batching costs one round trip.
2. **State is the smallest evidence.** Not the conversation; the sentence, the
   diff, the candidate list.
3. **Criteria are the branch values.** Use the keys you will switch on
   (`billing`, not `B`).
4. **Offer a no-match option.** A `choice` always picks something; pair it with
   a `noul` or an `omit` key.
5. **Thresholds live in code**, chosen from consequences, not in the prompt.
6. **Cache identical verdicts.** Same state and questions, same answer.
7. **Fail closed for safety, open for hints.** A failed approval judgment asks
   the human; a failed routing hint just disappears.
8. **Report the route, model, and cost**, so a fallback is visible.

## Quick layout and UI generation

### The mechanism: selection, not generation

A decision model cannot emit a tree. The working alternative is to enumerate
**atomic candidates** — each a component with fixed props and bindings — and ask
which to include and where. Code assembles, validates, and renders. The model
chooses; it never authors a string.

### The two-batch algorithm

Proven in `json-render` (`packages/core/src/experimental-composition-batch.ts`):

1. **Membership** — one request: a `root` choice plus one independent choice per
   candidate group. Mutually exclusive variants share a group; repeatable blocks
   ask for a count including zero.
2. **Assembly** — attach the selected elements to the root's default slot in
   catalog order, validate, and publish a preview immediately.
3. **Layout** — a second request: for each non-root element, a `parent` choice
   over (element, slot) destinations and an `order` choice over sibling
   positions. Apply on a clone and validate the **whole** tree, because
   individually valid placements can still form a cycle or exceed depth.
4. **Edits** — a follow-up picks a target and an operation
   (`replace` / `remove` / `move`), then a second choice supplies the
   replacement recipe or destination. Unchanged elements keep their identity.

A single element, or one child in one slot, needs no second call.

### What the app must supply

- **Catalog** — component types and their allowed slots.
- **Candidates** — `id`, `description`, fixed element props/bindings, and
  optionally `root: false`, `maxUses`, `resource` (mutually exclusive group).
- **Content** — copy, data, action bindings. This is the part a language model
  still owns: the frontier model writes the headline, the candidates carry it.

### Measured

`experiments/ui-compose.mjs` composes a landing page from ten blocks on the
keyless route:

```
brief:    Landing page for Quarry … pricing, social proof, an FAQ, signup form
selected: nav → hero → stats → features → pricing → testimonial → faq → form → cta → footer
calls:    2, elapsed 1909ms, cost: free
output:   6.2 KB HTML
```

Ten blocks, two evaluations, under two seconds, no credential.

### Proposed harness tools

```ts
ui_compose({ brief, catalog?, content?, constraints? })
  → { spec, html, decisions, cost }

ui_edit({ spec, instruction })
  → { spec, html, decisions }
```

Validation is code's job: allowed component and slot names, depth, cycles,
maximum element count, and only the action bindings the app permits. The
json-render composer bounds a batch at 14 elements, 14 evaluations, depth four,
ten seconds per provider call, and 55 seconds overall; those are reasonable
starting limits.

### Why this beats an LLM writing HTML

- **Cost** — two short evaluations, free on the keyless route, versus a long
  generation.
- **Latency** — about two seconds end to end.
- **Validity** — the tree cannot reference an unknown component or a binding the
  app did not offer.
- **Editability** — the spec is stable, so "move the table above the chart"
  moves a node instead of regenerating a page.
- **Determinism** — same brief and same candidates give a stable layout.

### Where it is weak

- **Root and stopping.** Ask for sections explicitly; a short brief can select
  one block.
- **Copy.** The candidate set bounds the strings; open-ended copy still needs a
  model or a content recipe.
- **Novel layouts** are bounded by the catalog. A new pattern is a new candidate,
  not a prompt.

## Recommended order

1. Turn on the approval gate and measure how often it delegates.
2. Skill routing, because the catalog is already large enough to need it.
3. Promote `ui_compose` from the experiment into the plugin as a tool.
4. Result triage and context reranking, once there is a corpus to measure.

## References

- `json-render/apps/web/lib/jev/README.md` — the composition experiment.
- `json-render/packages/core/src/experimental-compose.ts` — candidates, edits, limits.
- `json-render/packages/core/src/experimental-composition-batch.ts` — the two batches.
- [Jev model jaggedness](https://docs.typesafe.ai/model-jaggedness/jev-1.13).
