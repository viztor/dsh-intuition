/**
 * The skill this plugin registers.
 *
 * The tool description covers mechanics; this covers judgment — when System One
 * earns a call, how to write state and questions, and how to act on a number
 * without over-trusting it. It is registered at runtime, so it travels with the
 * plugin instead of needing a file in every workspace.
 *
 * @module dsh-intuition/skill
 */

export const SKILL_NAME = 'system-one';

export const SKILL_DESCRIPTION =
  'Answer typed judgments with a System One model (Jev and equivalents): when it beats a language model, how to write state and questions, and how to act on probabilities.';

export const SKILL_WHEN_TO_USE =
  'Before a non-trivial `jev` call, or when a decision needs a calibrated probability instead of prose: triage, routing, severity, claim verification, or selecting among a closed set.';

export const SKILL_CONTENT = [
  '# System One',
  '',
  'System One is a decision protocol: send one piece of state and any number of',
  'typed questions, get back a probability, a choice, or a score. It does not',
  'generate prose. The `jev` tool in this harness calls it.',
  '',
  '## When it earns a call',
  '',
  'Use it when the outcome is a small closed set and a calibrated number changes',
  'what you do next:',
  '',
  '- triage — is this a bug report, a billing question, or noise?',
  '- severity — how bad is this finding on a rubric you can name?',
  '- verification — does this quoted source actually support this claim?',
  '- selection — which of these candidate labels applies?',
  '',
  'Do not use it for drafting, summarizing, rewriting, code generation, or',
  'open-ended reasoning. Those need a language model; System One will return a',
  'confident-looking number about something it cannot answer.',
  '',
  '## Primitives',
  '',
  '| Need | Type | Answer |',
  '| --- | --- | --- |',
  '| Whether something holds | `noul` | probability of yes |',
  '| One of a defined set | `choice` | selected key, confidence, per-key probabilities |',
  '| Degree along ordered levels | `score` | probability-weighted position, confidence, per-level probabilities |',
  '',
  'A `noul` has no separate confidence: the probability is the answer. A value near',
  '0.5 means the evidence does not decide it, not "medium".',
  '',
  '## Write the state',
  '',
  'Send the smallest state that carries the evidence, not the whole conversation.',
  'Prefer named JSON fields when the judgment depends on several parts:',
  '',
  '```json',
  '{ "diff": "...", "tests": "passing", "touches": ["auth"] }',
  '```',
  '',
  'Anything omitted cannot be judged. When the answer depends on one candidate',
  'among many, check coverage before asking — the model cannot pick a value you did',
  'not send.',
  '',
  '## Write the questions',
  '',
  '- One narrow judgment per question. Split independent dimensions; do not split a',
  '  relationship you need to judge together.',
  '- Put the judgment in `instructions`; put the answer space in `criteria`.',
  '- `choice` criteria are `{ key: meaning }`. Keys come back verbatim, so make them',
  '  the values you branch on (`billing`, not `B`).',
  '- `score` criteria are an ordered array, lowest first, two to ten levels. Describe',
  '  a concrete situation per level; "low / medium / high" is not a rubric.',
  '- Add a companion `noul` when "none of these" is possible — a `choice` always',
  '  picks something.',
  '- Ask several independent questions in one call. They run together and cannot see',
  "  each other's answers.",
  '',
  '## Act on the answer',
  '',
  'Set thresholds in code, from consequences: a harmless routing choice tolerates',
  '0.6; an irreversible action does not.',
  '',
  '```js',
  'if (answers.severity.score >= 2 && answers.severity.confidence >= 0.6) escalate()',
  '```',
  '',
  'Do not rerun a judgment because you dislike the number. If the answer is wrong,',
  'the state or the question was wrong.',
  '',
  '## Routes and fallback',
  '',
  'The harness tries the configured provider first, then each `fallback` entry, on a',
  'missing key, a dead credential, a rate limit, a 5xx, a timeout, or an unreadable',
  'answer. A malformed request is not retried elsewhere. The result names the route',
  'that answered, so a fallback is visible rather than silent.',
  '',
  '## Cost and privacy',
  '',
  'Input tokens are billed; output is free on most routes. The keyless route is',
  'rate-limited per IP. State leaves the machine to whichever provider answers — do',
  'not send secrets, credentials, or customer data you would not put in a third-party',
  'log.',
  '',
].join('\n');
