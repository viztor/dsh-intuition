import assert from 'node:assert/strict';
import { createClient, compactAnswers, normalizeQuestions } from '../lib/system-one.js';
import { resolveProvider } from '../lib/providers.js';
import { apply, createTool, resolveConfig } from '../lib/index.js';
import { resolveApiKey } from '../lib/credentials.js';

// Questions: defaults, validation, and the keyed request shape.
const questions = normalizeQuestions([
  { id: 'spam', type: 'noul', instructions: 'Is this spam?' },
  { type: 'choice', instructions: 'Tone?', criteria: { angry: 'hostile', calm: 'polite' } },
  {
    id: 'urg',
    type: 'score',
    instructions: 'Urgency?',
    criteria: ['can wait', 'this week', 'today'],
  },
]);
assert.equal(Object.keys(questions).length, 3);
assert.equal(questions.q2.type, 'choice');
assert.deepEqual(questions.urg.criteria, ['can wait', 'this week', 'today']);
assert.throws(() => normalizeQuestions([{ id: 'x', type: 'bogus', instructions: 'y' }]), /expected noul/);
assert.throws(
  () =>
    normalizeQuestions([
      { id: 'x', type: 'noul', instructions: 'y' },
      { id: 'x', type: 'noul', instructions: 'z' },
    ]),
  /twice/,
);
assert.throws(
  () => normalizeQuestions([{ id: 'c', type: 'choice', instructions: 'y', criteria: { one: 'only' } }]),
  /two options/,
);

// Answers: each primitive reduced to the fields a caller acts on.
const compact = compactAnswers({
  spam: { type: 'noul', noul: 0.97 },
  tone: {
    type: 'choice',
    choice: 'calm',
    confidence: 0.8,
    probabilities: { angry: 0.1, calm: 0.8, excited: 0.1 },
  },
  urg: {
    type: 'score',
    score: 1.7,
    confidence: 0.55,
    legend: { 0: 'can wait', 1: 'this week', 2: 'today' },
    probabilities: { 0: 0.1, 1: 0.2, 2: 0.7 },
  },
});
assert.equal(compact.spam.probability, 0.97);
assert.equal(compact.tone.choice, 'calm');
assert.equal(compact.urg.level, 'today');

// Providers: defaults, the Cloudflare route, and the account-id guard.
assert.equal(resolveProvider({}).endpoint, 'https://api.typesafe.ai/v1/systemone');
assert.equal(
  resolveProvider({ provider: 'opencode' }).endpoint,
  'https://opencode.ai/inference/go/systemone/v1/systemone',
);
assert.equal(resolveProvider({ provider: 'opencode' }).model, 'jev-1.14');
assert.equal(resolveProvider({ provider: 'opencode-zen' }).model, 'jev-1.13');
assert.equal(resolveProvider({ provider: 'opencode-free' }).keyless, true);
assert.equal(resolveProvider({ provider: 'official' }).keyless, false);
assert.equal(resolveProvider({ provider: 'typesafe' }).storeKey, 'official');
assert.equal(resolveProvider({ provider: 'gemini-decision' }).model, 'gemini-decision-1');
assert.equal(resolveProvider({ provider: 'gpt-decision' }).model, 'gpt-6-luna-decision');
assert.equal(resolveProvider({ provider: 'gemini-decision' }).vendor, 'Google');
assert.equal(resolveProvider({ provider: 'gpt-decision' }).vendor, 'OpenAI');
assert.equal(resolveProvider({ provider: 'opencode' }).vendor, 'TypeSafe');
// Modality and context are model properties, not provider properties.
assert.deepEqual(resolveProvider({ provider: 'gemini-decision' }).input, [
  'text',
  'image',
  'audio',
  'video',
  'pdf',
]);
assert.equal(resolveProvider({ provider: 'gpt-decision' }).context, 1_050_000);
assert.deepEqual(resolveProvider({ provider: 'clef', accountId: 'a' }).input, [
  'text',
  'image',
  'video',
]);
assert.equal(resolveProvider({ provider: 'clef', accountId: 'a' }).context, 65_536);
assert.equal(resolveProvider({ provider: 'typesafe' }).assets, true);
assert.equal(resolveProvider({ provider: 'cloudflare', accountId: 'a' }).assets, false);
assert.equal(resolveProvider({ provider: 'opencode-free' }).price.input, 0);
assert.equal(resolveProvider({ provider: 'cloudflare', accountId: 'a' }).price.input, 0.038);
assert.equal(resolveProvider({ provider: 'clef', accountId: 'a' }).price.input, 0.24);
assert.equal(resolveProvider({ provider: 'clef-omni', accountId: 'a' }).price.input, 0.15);
// One provider, many models: the name selects the endpoint, `model` the price.
assert.equal(resolveProvider({ provider: 'clef', accountId: 'a' }).provider, 'cloudflare');
assert.equal(
  resolveProvider({ provider: 'cloudflare', accountId: 'a', model: 'clef-omni' }).provider,
  'cloudflare',
);
assert.equal(
  resolveProvider({ provider: 'cloudflare', accountId: 'a', model: 'clef-omni' }).price.input,
  0.15,
);
// Clairic answers a different schema, so the provider refuses it rather than
// sending a System One request it would reject.
assert.throws(
  () => resolveProvider({ provider: 'cloudflare', accountId: 'a', model: 'clairic' }),
  /serves/,
);
assert.equal(resolveProvider({ provider: 'opencode-go' }).model, 'jev-1.14');
assert.equal(resolveProvider({ provider: 'gemini-decision' }).provider, 'opencode-zen');
// An unknown model still runs on the provider's default price.
assert.equal(resolveProvider({ provider: 'typesafe', model: 'jev-9.9' }).price.input, 0.042);
assert.match(
  resolveProvider({ provider: 'cloudflare', accountId: 'abc123' }).endpoint,
  /accounts\/abc123\/ai\/run\/@cf\/cloudflare\/clef-flash$/,
);
assert.throws(() => resolveProvider({ provider: 'cloudflare' }), /accountId/);
assert.throws(
  () => resolveProvider({ provider: 'cloudflare', accountId: 'a', model: 'jev-latest' }),
  /serves/,
);
assert.throws(() => resolveProvider({ provider: 'nope' }), /unknown provider/);

// Config: defaults survive, a zero TTL is legal, and out-of-range values fail.
const config = resolveConfig({ approval: { enabled: true, threshold: 0.9 } });
assert.equal(config.approval.enabled, true);
assert.equal(config.approval.threshold, 0.9);
assert.equal(config.approval.tools[0], 'bash');
assert.equal(resolveConfig({ cacheTtlMs: 0 }).cacheTtlMs, 0);
assert.throws(() => resolveConfig({ approval: { threshold: 2 } }), /between 0 and 1/);
assert.throws(() => resolveConfig({ keys: { official: 1 } }), /must be a string/);

// Key override: direct, per-provider, renamed env, then the provider variable.
const unknown = 'test-provider-xyz';
assert.equal(
  await resolveApiKey({ provider: unknown, keyEnv: 'DSH_TEST_A', configKey: 'direct' }),
  'direct',
);
assert.equal(
  await resolveApiKey({
    provider: unknown,
    keyEnv: 'DSH_TEST_A',
    keys: { [unknown]: 'mapped' },
    configKey: '   ',
  }),
  'mapped',
);
process.env.DSH_TEST_A = 'from-env-a';
assert.equal(
  await resolveApiKey({ provider: unknown, keyEnv: 'DSH_TEST_A', keys: {} }),
  'from-env-a',
);
assert.equal(
  await resolveApiKey({ provider: unknown, keyEnv: 'DSH_TEST_MISSING', keys: {} }),
  null,
);
delete process.env.DSH_TEST_A;

// Transport: request body, auth header, and the state limit.
let seen;
const client = createClient({
  routes: [
    {
      label: 'test',
      endpoint: 'https://example.test/systemone',
      model: 'jev-latest',
      getApiKey: async () => 'test-key',
    },
  ],
  timeoutMs: 2000,
  maxStateChars: 100,
  cacheTtlMs: 0,
  fetchImpl: async (url, init) => {
    seen = { url, body: JSON.parse(init.body), auth: init.headers.Authorization };
    return new Response(
      JSON.stringify({
        model: 'jev-latest',
        answers: { spam: { type: 'noul', noul: 0.91 } },
        usage: { input_tokens: 12, output_tokens: 2 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  },
});
const out = await client.ask({
  state: 'hello',
  questions: [{ id: 'spam', type: 'noul', instructions: 'spam?' }],
});
assert.equal(out.answers.spam.probability, 0.91);
assert.equal(out.provider, 'test');
assert.equal(seen.auth, 'Bearer test-key');
assert.equal(seen.body.questions.spam.type, 'noul');
await assert.rejects(
  () => client.ask({ state: 'x'.repeat(200), questions: [{ type: 'noul', instructions: 'y' }] }),
  /limit is 100/,
);

// A missing key is reported, not guessed.
const noKey = createClient({
  routes: [
    {
      label: 'no-key',
      endpoint: 'https://example.test',
      model: 'm',
      getApiKey: async () => null,
    },
  ],
  timeoutMs: 500,
  maxStateChars: 10,
  cacheTtlMs: 0,
});
await assert.rejects(
  () => noKey.ask({ state: 's', questions: [{ type: 'noul', instructions: 'y' }] }),
  /no API key/,
);

// A keyless provider sends no Authorization header and never resolves a key.
let keylessHeaders;
const keyless = createClient({
  routes: [
    {
      label: 'keyless',
      endpoint: 'https://example.test/systemone',
      model: 'jev-1.13-free',
      keyless: true,
      getApiKey: async () => {
        throw new Error('keyless client must not resolve a key');
      },
    },
  ],
  timeoutMs: 2000,
  maxStateChars: 100,
  cacheTtlMs: 0,
  fetchImpl: async (_url, init) => {
    keylessHeaders = init.headers;
    return new Response(
      JSON.stringify({ model: 'jev-1.13-free', answers: { a: { type: 'noul', noul: 0.5 } } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  },
});
await keyless.ask({ state: 's', questions: [{ type: 'noul', instructions: 'y' }] });
assert.equal(keylessHeaders.Authorization, undefined);
assert.match(keylessHeaders['User-Agent'], /^dsh-intuition\//);

// Fallback: a dead credential on the primary falls through to the next route.
{
  const visited = [];
  const failover = createClient({
    routes: [
      { label: 'primary', endpoint: 'https://a.test', model: 'm1', getApiKey: async () => 'k' },
      { label: 'backup', endpoint: 'https://b.test', model: 'm2', getApiKey: async () => 'k' },
    ],
    timeoutMs: 2000,
    maxStateChars: 200,
    cacheTtlMs: 0,
    fetchImpl: async (url) => {
      visited.push(url);
      if (url === 'https://a.test') {
        return new Response('{"error":"bad key"}', { status: 401 });
      }
      return new Response(
        JSON.stringify({ model: 'm2', answers: { a: { type: 'noul', noul: 0.7 } } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });
  const result = await failover.ask({
    state: 's',
    questions: [{ type: 'noul', instructions: 'y' }],
  });
  assert.equal(result.provider, 'backup');
  assert.deepEqual(visited, ['https://a.test', 'https://b.test']);
}

// A missing key also falls through, so a paid primary can back onto the free route.
{
  const failover = createClient({
    routes: [
      { label: 'unkeyed', endpoint: 'https://a.test', model: 'm1', getApiKey: async () => null },
      {
        label: 'free',
        endpoint: 'https://b.test',
        model: 'm2',
        keyless: true,
        getApiKey: async () => null,
      },
    ],
    timeoutMs: 2000,
    maxStateChars: 200,
    cacheTtlMs: 0,
    fetchImpl: async () =>
      new Response(JSON.stringify({ model: 'm2', answers: { a: { type: 'noul', noul: 0.6 } } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  });
  const result = await failover.ask({
    state: 's',
    questions: [{ type: 'noul', instructions: 'y' }],
  });
  assert.equal(result.provider, 'free');
}

// A malformed request is never retried elsewhere.
{
  const visited = [];
  const strict = createClient({
    routes: [
      { label: 'primary', endpoint: 'https://a.test', model: 'm1', getApiKey: async () => 'k' },
      { label: 'backup', endpoint: 'https://b.test', model: 'm2', getApiKey: async () => 'k' },
    ],
    timeoutMs: 2000,
    maxStateChars: 200,
    cacheTtlMs: 0,
    fetchImpl: async (url) => {
      visited.push(url);
      return new Response('{"detail":"bad"}', { status: 422 });
    },
  });
  await assert.rejects(
    () => strict.ask({ state: 's', questions: [{ type: 'noul', instructions: 'y' }] }),
    /422/,
  );
  assert.deepEqual(visited, ['https://a.test']);
}

// Every route failing surfaces the last error.
{
  const dead = createClient({
    routes: [
      { label: 'a', endpoint: 'https://a.test', model: 'm', getApiKey: async () => 'k' },
      { label: 'b', endpoint: 'https://b.test', model: 'm', getApiKey: async () => 'k' },
    ],
    timeoutMs: 2000,
    maxStateChars: 200,
    cacheTtlMs: 0,
    fetchImpl: async (url) => {
      throw new Error(`unreachable: ${url}`);
    },
  });
  await assert.rejects(
    () => dead.ask({ state: 's', questions: [{ type: 'noul', instructions: 'y' }] }),
    /b: unreachable/,
  );
}

// Cost: the table price is used only when the provider reports none.
{
  const priced = createClient({
    routes: [
      {
        label: 'priced',
        vendor: 'TypeSafe',
        endpoint: 'https://a.test',
        model: 'jev-latest',
        price: { input: 0.042, output: 0 },
        getApiKey: async () => 'k',
      },
    ],
    timeoutMs: 2000,
    maxStateChars: 200,
    cacheTtlMs: 0,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          model: 'jev-latest',
          answers: { a: { type: 'noul', noul: 0.5 } },
          usage: { input_tokens: 1_000_000, output_tokens: 0 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
  });
  const result = await priced.ask({
    state: 's',
    questions: [{ type: 'noul', instructions: 'y' }],
  });
  assert.equal(result.cost.source, 'estimated');
  assert.ok(Math.abs(result.cost.usd - 0.042) < 1e-12);
  assert.equal(result.vendor, 'TypeSafe');
}
{
  const reported = createClient({
    routes: [
      {
        label: 'reported',
        vendor: 'Google',
        endpoint: 'https://a.test',
        model: 'gemini-decision-1',
        price: { input: 0.1, output: 0 },
        getApiKey: async () => 'k',
      },
    ],
    timeoutMs: 2000,
    maxStateChars: 200,
    cacheTtlMs: 0,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          model: 'gemini-decision-1',
          answers: { a: { type: 'noul', noul: 0.5 } },
          usage: { input_tokens: 10, output_tokens: 0, cost: 0.0005 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
  });
  const result = await reported.ask({
    state: 's',
    questions: [{ type: 'noul', instructions: 'y' }],
  });
  assert.equal(result.cost.source, 'reported');
  assert.equal(result.cost.usd, 0.0005);
}

// The rendered line names the vendor, the model, the route, and the cost.
{
  const tool = createTool({ client: { ask: async () => ({}) } });
  const paid = tool.output.render(
    {},
    {
      provider: 'OpenCode Zen',
      vendor: 'Google',
      model: 'gemini-decision-1',
      answers: { a: { probability: 0.9 } },
      usage: { input_tokens: 10, output_tokens: 2 },
      cost: { usd: 0.000001, source: 'estimated' },
    },
  )[0].text;
  assert.match(paid, /Google gemini-decision-1 · ~\$0\.000001/);
  assert.match(paid, /OpenCode Zen route/);

  const free = tool.output.render(
    {},
    {
      provider: 'OpenCode Zen (keyless)',
      vendor: 'TypeSafe',
      model: 'jev-1.13-free',
      answers: { a: { probability: 0.5 } },
      usage: { input_tokens: 10, output_tokens: 2 },
      cost: { usd: 0, source: 'reported' },
    },
  )[0].text;
  assert.match(free, /TypeSafe jev-1\.13-free · free/);
}

// Assets: images travel in `assets`, gated by the model's modality.
{
  let seen;
  const vision = createClient({
    routes: [
      {
        label: 'vision',
        vendor: 'TypeSafe',
        endpoint: 'https://a.test',
        model: 'jev-1.14',
        input: ['text', 'image'],
        assets: true,
        getApiKey: async () => 'k',
      },
    ],
    timeoutMs: 2000,
    maxStateChars: 2000,
    cacheTtlMs: 0,
    fetchImpl: async (_url, init) => {
      seen = init;
      return new Response(
        JSON.stringify({ model: 'jev-1.14', answers: { c: { type: 'noul', noul: 0.9 } } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });

  const out = await vision.ask({
    state: 'photo\nIs the chart readable?',
    questions: [{ type: 'noul', instructions: 'Is it readable?' }],
    assets: [{ name: 'photo', mediaType: 'image/png', base64: 'iVBORw0KGgo=' }],
  });
  assert.equal(out.answers.c.probability, 0.9);
  const body = JSON.parse(seen.body);
  assert.equal(body.assets.photo.type, 'image');
  assert.equal(body.assets.photo.format, 'png');
  assert.equal(seen.headers['TypeSafe-Danger-Zone-Images'], 'true');

  await assert.rejects(
    () =>
      vision.ask({
        state: 'photo',
        questions: [{ type: 'noul', instructions: 'x' }],
        assets: [{ name: 'photo', mediaType: 'image/tiff', base64: 'AA==' }],
      }),
    /mediaType/,
  );
}

// A route that cannot read images is skipped, not failed.
{
  const calls = [];
  const routed = createClient({
    routes: [
      {
        label: 'text-only',
        vendor: 'TypeSafe',
        endpoint: 'https://a.test',
        model: 'jev-latest',
        input: ['text'],
        assets: false,
        getApiKey: async () => 'k',
      },
      {
        label: 'vision',
        vendor: 'TypeSafe',
        endpoint: 'https://b.test',
        model: 'jev-1.14',
        input: ['text', 'image'],
        assets: true,
        getApiKey: async () => 'k',
      },
    ],
    timeoutMs: 2000,
    maxStateChars: 2000,
    cacheTtlMs: 0,
    fetchImpl: async (url) => {
      calls.push(url);
      return new Response(
        JSON.stringify({ model: 'jev-1.14', answers: { a: { type: 'noul', noul: 0.5 } } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });

  const out = await routed.ask({
    state: 'photo',
    questions: [{ type: 'noul', instructions: 'x' }],
    assets: [{ name: 'photo', mediaType: 'image/jpeg', base64: 'AA==' }],
  });
  assert.equal(out.provider, 'vision');
  assert.deepEqual(calls, ['https://b.test']);
}

// With no capable route the request fails before any network call.
{
  const strict = createClient({
    routes: [
      {
        label: 'text-only',
        vendor: 'TypeSafe',
        endpoint: 'https://a.test',
        model: 'jev-latest',
        input: ['text'],
        assets: false,
        getApiKey: async () => 'k',
      },
    ],
    timeoutMs: 500,
    maxStateChars: 100,
    cacheTtlMs: 0,
    fetchImpl: async () => {
      throw new Error('must not fetch');
    },
  });
  await assert.rejects(
    () =>
      strict.ask({
        state: 'photo',
        questions: [{ type: 'noul', instructions: 'x' }],
        assets: [{ name: 'photo', mediaType: 'image/png', base64: 'AA==' }],
      }),
    /cannot read images/,
  );
}

// Wiring: the tool registers, the observer is passive, and approval is opt-in.
const tools = [];
const listeners = {};
const ctx = {
  tools: { register: (tool) => (tools.push(tool), () => {}) },
  on: (event, listener, options) => ((listeners[event] = { listener, options }), () => {}),
  logger: { debug() {}, warn() {} },
};
const dispose = apply(ctx, { apiKey: 'k', approval: { enabled: true } });
assert.equal(tools.length, 1);
assert.equal(tools[0].name, 'jev');
assert.ok(listeners['tools/pre-execute']);
assert.ok(listeners['approval/request']);
assert.equal(listeners['approval/request'].options.prepend, true);
assert.equal(typeof dispose, 'function');
dispose();

// Approval off: the listener is mounted but inert, so the settings panel can
// switch it on without a restart. Mounting it conditionally would make that
// switch save a value that only applied after the plugin re-activated.
const disabled = {};
apply(
  {
    tools: { register: () => () => {} },
    on: (event, listener) => ((disabled[event] = { listener }), () => {}),
    logger: { debug() {}, warn() {} },
  },
  { apiKey: 'k', approval: { enabled: false } },
);
assert.ok(disabled['approval/request'], 'the approval listener must stay mounted while off');
assert.ok(disabled['tools/pre-execute']);
{
  let asked = 0;
  const decision = await disabled['approval/request'].listener(
    { toolName: 'bash', callId: 'c1', signal: undefined },
    async () => ((asked += 1), 'ask'),
  );
  assert.equal(decision, 'ask', 'an inert listener must delegate to the normal prompt');
  assert.equal(asked, 1);
}

// Injection: a prompt section and a runtime skill register when the services exist.
{
  const sections = [];
  const registered = [];
  const rich = {
    tools: { register: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'systemPrompt') {
        return { section: (section) => (sections.push(section), () => {}) };
      }
      if (name === 'skills') {
        return { register: (skill) => (registered.push(skill), () => {}) };
      }
      return undefined;
    },
    logger: { debug() {}, warn() {} },
  };
  const disposeRich = apply(rich, { apiKey: 'k' });
  assert.equal(sections.length, 1);
  assert.equal(sections[0].name, 'dsh-intuition');
  assert.match(sections[0].text, /jev/);
  assert.equal(registered.length, 1);
  assert.equal(registered[0].name, 'intuition');
  assert.equal(registered[0].source, 'runtime');
  assert.match(registered[0].content, /noul/);
  disposeRich();
}

console.log('system-one tests OK');

// Regression: the settings panel writes `model: ''` when the field is left
// empty, and an empty string used to resolve as a model named "". That is not
// cosmetic — `keyless` belongs to the free model, so the empty field dropped the
// keyless flag and sent the stored OpenCode key, which the free route answers
// with 401 while the same request without a key succeeds.
{
  for (const empty of ['', '   ']) {
    const resolved = resolveProvider({ provider: 'opencode-free', model: empty });
    assert.equal(resolved.model, 'jev-1.13-free', 'an empty model must fall back to the alias model');
    assert.equal(resolved.keyless, true, 'the free route must stay keyless when the model field is empty');
  }
  // An explicit paid model still turns the key back on, so the fallback is not
  // papering over a real choice.
  assert.equal(resolveProvider({ provider: 'opencode-free', model: 'jev-1.14' }).keyless, false);
}

// Regression: a missing key used to name `keys.<display label>`, which nothing
// reads (`keys` is indexed by provider name) and the literal placeholder
// "provider" instead of the variable to set. A hint that names a key you cannot
// set is worse than no hint.
{
  const { buildRoutes } = await import('../lib/index.js');
  const [route] = buildRoutes(resolveConfig({ provider: 'typesafe' }));
  assert.equal(route.provider, 'typesafe', 'route must carry the keys-map name');
  assert.equal(route.keyEnv, 'TYPESAFE_API_KEY', 'route must carry the variable to set');

  const client = createClient({
    routes: [{ ...route, getApiKey: async () => null }],
    timeoutMs: 1000, maxStateChars: 500, cacheTtlMs: 0, headers: {}, logger: {},
  });
  const error = await client
    .ask({ state: 's', questions: [{ id: 'q', type: 'noul', instructions: 'i' }] })
    .then(() => null, (err) => err);
  assert.equal(error.code, 'unconfigured');
  assert.match(error.message, /keys\.typesafe/, 'the hint must name a key the user can set');
  assert.match(error.message, /TYPESAFE_API_KEY/, 'the hint must name the real environment variable');
}
