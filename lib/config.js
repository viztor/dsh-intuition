/**
 * The plugin's configuration schema — and the source of its settings page.
 *
 * Every tunable field is declared `.volatile()` and `.description()`ed for two
 * different reasons, and both matter:
 *
 *   - `.volatile()` is what puts the row on Settings. `dsh-settings` projects
 *     `volatileForm(schema)` and drops an entry with no volatile field entirely,
 *     so a non-volatile schema means the row never appears there at all.
 *   - `.description()` is what makes the projected form readable. Without it a
 *     user sees `provider: "opencode-free"` and has to guess what the option
 *     does, which is the opposite of a configuration panel.
 *
 * `lib/index.js` deliberately keeps its own hand-rolled validator: this bundle
 * ships dependency-free, and the Loader hands `apply` a value that may be
 * anything. The schema below is the *shape* Settings edits and the panel draws;
 * `resolveConfig` in `lib/index.js` remains the narrowing that runs at
 * activation, so a malformed row still falls back to a default instead of
 * failing to load. Keep the two in step when adding a field.
 *
 * @module dsh-intuition/config
 */

import z from '@deepseek-ai/schemastery';

/**
 * Providers this plugin can route to.
 *
 * The order matches the documented table in `docs/DETAIL.md`; the keyless
 * `opencode-free` is first because it is the default and needs no credential.
 */
export const PROVIDERS = [
  'opencode-free',
  'typesafe',
  'vercel',
  'openrouter',
  'commandcode',
  'opencode-go',
  'opencode-zen',
  'cloudflare',
  'custom',
];

/**
 * Model ids the plugin knows about. This is a menu, not an allowlist: an id
 * absent from here still runs on its provider's default price, so a newly
 * released decision model works before the table learns about it.
 */
export const MODELS = [
  'jev-1.13-free',
  'jev-latest',
  'jev-1.14',
  'jev-1.13',
  'typesafe-ai/jev',
  'typesafe/jev',
  'typesafe/jev-1.14',
  'gemini-decision-1',
  'gpt-6-luna-decision',
  'clef',
  'clef-flash',
  'clef-omni',
];

export const Config = z.object({
  /**
   * Flat, dotted keys — not nested `z.object` nodes.
   *
   * The settings form resolves a field by name with a plain property lookup, so
   * a nested node would publish a field the panel could render but never save
   * (and never read back). Flat names round-trip; `resolveConfig` reads the flat
   * row back into the nested shape it validates.
   */
  provider: z
    .union(PROVIDERS.map((name) => z.const(name)))
    .default('opencode-free')
    .description(
      'Which decision endpoint answers. opencode-free is the keyless free route: no credential, rate-limited per IP, and its state still leaves the machine — use it to try the tool, not to judge anything private. Every other route needs its own key, from `keys` or the usual TYPESAFE_API_KEY / OPENROUTER_API_KEY / CLOUDFLARE_API_TOKEN variable, and bills per million input tokens.',
    )
    .volatile(),
  model: z
    .string()
    .default('')
    .description(
      'Optional model id, such as jev-1.14 or clef-omni. Empty uses the provider default. This is a menu, not an allowlist: an id the plugin has not heard of still runs, priced at that provider default rate.',
    )
    .volatile(),
  accountId: z
    .string()
    .default('')
    .description(
      'Cloudflare account id, needed only when the provider is cloudflare. Set it explicitly: an ambient CLOUDFLARE_ACCOUNT_ID is deliberately ignored, because this machine exports one for a different account and an ambient id would authenticate and bill against the wrong place.',
    )
    .volatile(),
  timeoutMs: z
    .number()
    .default(8000)
    .description(
      'How long one judgment may take, in milliseconds. A decision model answers in about a second, so this is a ceiling for a stuck route rather than a performance budget. Raise it only when a route is reliably slow.',
    )
    .volatile(),
  cacheTtlMs: z
    .number()
    .default(600000)
    .description(
      'How long an identical judgment is answered from memory, in milliseconds. The key hashes the route, model, state and questions, so only an exact repeat is reused — and a repeat is the common case when several steps judge the same text. Set 0 to always ask. Raise it if state repeats across a long turn.',
    )
    .volatile(),
  maxStateChars: z
    .number()
    .default(12000)
    .description(
      'Longest state sent to the model, in characters. The tool truncates rather than failing, so a large state still answers — on less of its evidence. Raise it when judgments depend on long documents.',
    )
    .volatile(),
  approvalEnabled: z
    .boolean()
    .default(false)
    .description(
      'Answer routine permission prompts with a judgment instead of interrupting you. On, a call judged safe above the threshold runs unprompted; everything else — unknown calls, denylisted commands, timeouts, unreadable answers — still asks. Off by default. A judgment is an estimate, not a sandbox.',
    )
    .volatile(),
  approvalThreshold: z
    .number()
    .min(0)
    .max(1)
    .default(0.92)
    .description(
      'How confident the judgment must be before a call runs unprompted, from 0 to 1. Higher means fewer interrupted prompts and more calls delegated to you. Deliberately high: one extra prompt costs a moment, one wrong judgment costs the action itself.',
    )
    .volatile(),
  approvalTools: z
    .array(z.string())
    .default(['bash'])
    .description(
      'Which tools the judgment may review, as comma-separated names. Only these are ever judged; everything else goes to the normal prompt untouched. Widen it to cover other disruptive tools, such as a file writer or a deploy tool.',
    )
    .volatile(),
  gateEnabled: z
    .boolean()
    .default(false)
    .description(
      'Review every tool call while the permission preset named below is active. Outside that preset the gate is inert; inside it, a confident low-risk call is allowed and an ambiguous action delegates to the normal approval path.',
    )
    .volatile(),
  gatePreset: z
    .string()
    .default('intuition')
    .description(
      'The permission preset whose selection activates the gate. It must match a preset the permission-presets plugin declares, or the gate never fires. See README.md for the preset row.',
    )
    .volatile(),
  gateMinConfidence: z
    .number()
    .min(0)
    .max(1)
    .default(0.9)
    .description(
      'Confidence the reviewer needs to allow a call on its own, from 0 to 1. Below it the call goes to the normal approval path, so lowering it trades prompts for risk.',
    )
    .volatile(),
});
