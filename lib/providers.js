/**
 * System One providers and models.
 *
 * A provider is an endpoint plus a credential: TypeSafe, Vercel, OpenRouter,
 * Command Code, OpenCode's two tiers, Cloudflare Workers AI, or a custom URL.
 * A model is an id that endpoint serves, with the vendor that owns it and its
 * price. They are separate on purpose: `cloudflare` is one provider, and `clef`,
 * `clef-flash`, `clef-omni`, `clairic` are four models on it.
 *
 * `MODELS` is metadata, not an allowlist. An id missing from it still runs; it
 * just inherits the provider's vendor and default price, so a newly released
 * model works before this table learns about it.
 *
 * `ALIASES` keeps the earlier one-word names working. Each expands to a
 * provider plus a model, so there is exactly one route behind every name.
 *
 * Prices are US dollars per million tokens. Decision models bill input only.
 *
 * @module dsh-intuition/providers
 */

export const PROVIDERS = {
  typesafe: {
    endpoint: 'https://api.typesafe.ai/v1/systemone',
    keyEnv: 'TYPESAFE_API_KEY',
    defaultModel: 'jev-latest',
    label: 'TypeSafe Jev',
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    storeKey: 'official',
    assets: true,
  },
  vercel: {
    endpoint: 'https://ai-gateway.vercel.sh/v4/ai/evaluation-model',
    keyEnv: 'AI_GATEWAY_API_KEY',
    defaultModel: 'typesafe-ai/jev',
    label: 'Vercel AI Gateway',
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    assets: true,
  },
  openrouter: {
    endpoint: 'https://openrouter.ai/api/alpha/decisions',
    keyEnv: 'OPENROUTER_API_KEY',
    defaultModel: 'typesafe/jev-1.14',
    label: 'OpenRouter',
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    assets: true,
  },
  commandcode: {
    endpoint: 'https://api.commandcode.ai/provider/v1/systemone',
    keyEnv: 'COMMANDCODE_API_KEY',
    defaultModel: 'typesafe/jev',
    label: 'Command Code',
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    assets: true,
  },
  'opencode-go': {
    endpoint: 'https://opencode.ai/inference/go/systemone/v1/systemone',
    keyEnv: 'OPENCODE_API_KEY',
    defaultModel: 'jev-1.14',
    label: 'OpenCode Go',
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    assets: true,
  },
  'opencode-zen': {
    endpoint: 'https://opencode.ai/inference/systemone/v1/systemone',
    keyEnv: 'OPENCODE_API_KEY',
    defaultModel: 'jev-1.13',
    label: 'OpenCode Zen',
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    assets: true,
  },
  cloudflare: {
    endpoint: null,
    keyEnv: 'CLOUDFLARE_API_TOKEN',
    defaultModel: 'clef-flash',
    label: 'Cloudflare Workers AI',
    vendor: 'Cloudflare',
    price: { input: 0.038, output: 0 },
  },
  custom: {
    endpoint: null,
    keyEnv: 'JEV_API_KEY',
    defaultModel: 'jev-latest',
    label: 'Custom endpoint',
    vendor: 'Custom',
    price: null,
  },
};

/** Model metadata, keyed by the exact id the endpoint expects. */
export const MODELS = {
  'jev-latest': {
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    input: ['text', 'image'],
    context: 64_000,
  },
  'jev-1.14': {
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    input: ['text', 'image'],
    context: 64_000,
  },
  'jev-1.13': {
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    input: ['text', 'image'],
    context: 64_000,
  },
  'jev-1.13-free': {
    vendor: 'TypeSafe',
    price: { input: 0, output: 0 },
    input: ['text', 'image'],
    context: 64_000,
    keyless: true,
  },
  'typesafe-ai/jev': {
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    input: ['text', 'image'],
    context: 64_000,
  },
  'typesafe/jev': {
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    input: ['text', 'image'],
    context: 64_000,
  },
  'typesafe/jev-1.14': {
    vendor: 'TypeSafe',
    price: { input: 0.042, output: 0 },
    input: ['text', 'image'],
    context: 64_000,
  },
  'gemini-decision-1': {
    vendor: 'Google',
    price: { input: 0.1, output: 0 },
    input: ['text', 'image', 'audio', 'video', 'pdf'],
    context: 262_144,
  },
  'gpt-6-luna-decision': {
    vendor: 'OpenAI',
    price: { input: 0.1, output: 0 },
    input: ['text', 'image'],
    context: 1_050_000,
  },
  clef: {
    vendor: 'Cloudflare',
    price: { input: 0.24, output: 0 },
    input: ['text', 'image', 'video'],
    context: 65_536,
  },
  'clef-flash': {
    vendor: 'Cloudflare',
    price: { input: 0.038, output: 0 },
    input: ['text', 'image', 'video'],
    context: 24_576,
  },
  'clef-omni': {
    vendor: 'Cloudflare',
    price: { input: 0.15, output: 0 },
    input: ['text', 'image', 'audio', 'video'],
    context: 64_000,
  },
};

/** One-word names kept for compatibility; each expands to a provider + model. */
export const ALIASES = {
  official: { provider: 'typesafe' },
  opencode: { provider: 'opencode-go' },
  'opencode-free': { provider: 'opencode-zen', model: 'jev-1.13-free' },
  'gemini-decision': { provider: 'opencode-zen', model: 'gemini-decision-1' },
  'gpt-decision': { provider: 'opencode-zen', model: 'gpt-6-luna-decision' },
  clef: { provider: 'cloudflare', model: 'clef' },
  'clef-omni': { provider: 'cloudflare', model: 'clef-omni' },
};

export const CLOUDFLARE_MODELS = [
  'clef',
  'clef-flash',
  'clef-omni',
];

/**
 * The Workers AI route for a Cloudflare model.
 *
 * `CLOUDFLARE_ACCOUNT_ID` is deliberately not read here. The harness exports one
 * for a different account, so an ambient id would authenticate and bill against
 * the wrong place; the account has to be named in config.
 *
 * @param {string | null | undefined} accountId
 * @param {string} model
 * @returns {string}
 */
export function cloudflareEndpoint(accountId, model) {
  if (typeof accountId !== 'string' || accountId.trim().length === 0) {
    throw new Error(
      'dsh-intuition: provider "cloudflare" needs `accountId` in its config; the ambient CLOUDFLARE_ACCOUNT_ID is not used',
    );
  }
  if (!CLOUDFLARE_MODELS.includes(model)) {
    throw new Error(
      `dsh-intuition: Cloudflare serves ${CLOUDFLARE_MODELS.join(', ')}, not "${model}"`,
    );
  }
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId.trim())}/ai/run/@cf/cloudflare/${encodeURIComponent(model)}`;
}

/**
 * Resolve a provider name, model override, and account id into one route.
 *
 * @param {{ provider?: string, endpoint?: string | null, model?: string | null, accountId?: string | null }} config
 * @returns {{
 *   provider: string,
 *   model: string,
 *   endpoint: string,
 *   keyEnv: string,
 *   label: string,
 *   vendor: string,
 *   price: { input: number, output: number } | null,
 *   input: string[],
 *   context: number | null,
 *   assets: boolean,
 *   keyless: boolean,
 *   storeKey: string,
 * }}
 */
export function resolveProvider(config) {
  const requested = config.provider ?? 'official';
  const alias = ALIASES[requested];
  const provider = alias?.provider ?? requested;
  const entry = PROVIDERS[provider];
  if (entry === undefined) {
    throw new Error(
      `dsh-intuition: unknown provider "${requested}"; expected ${[
        ...Object.keys(PROVIDERS),
        ...Object.keys(ALIASES),
      ].join(', ')}`,
    );
  }

  // An empty string is the panel's way of saying "no explicit model", not a
  // request for a model named "". Treating it as one is not cosmetic: `keyless`
  // is a property of the *model* (jev-1.13-free is the free one), so resolving to
  // "" silently dropped the free route's keyless flag and made it send the stored
  // OpenCode key instead — which the endpoint rejects with 401, while the same
  // request without a key succeeds. Normalising here keeps the empty field, the
  // unset field, and the alias's own model pointing at the same route.
  const requestedModel = typeof config.model === 'string' ? config.model.trim() : config.model;
  const model =
    requestedModel === undefined || requestedModel === null || requestedModel === ''
      ? (alias?.model ?? entry.defaultModel)
      : requestedModel;
  const meta = MODELS[model];
  const endpoint =
    config.endpoint ??
    (entry.endpoint === null ? cloudflareEndpoint(config.accountId, model) : entry.endpoint);

  if (typeof endpoint !== 'string' || endpoint.trim().length === 0) {
    throw new Error(
      `dsh-intuition: provider "${provider}" has no endpoint; set \`endpoint\` in its config`,
    );
  }

  return {
    provider,
    model,
    endpoint: endpoint.trim(),
    keyEnv: entry.keyEnv,
    label: entry.label,
    vendor: meta?.vendor ?? entry.vendor,
    price: meta?.price ?? entry.price ?? null,
    input: meta?.input ?? ['text'],
    context: meta?.context ?? null,
    assets: entry.assets === true,
    keyless: entry.keyless === true || meta?.keyless === true,
    storeKey: entry.storeKey ?? provider,
  };
}
