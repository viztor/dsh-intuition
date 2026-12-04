/**
 * `dsh-intuition` — System One judgments as a harness capability.
 *
 * The plugin has two faces, both fed by one client:
 *
 *   - a `jev` tool, so the model can ask a narrow typed question mid-turn
 *     instead of spending a frontier-model step on a closed-set decision;
 *   - an opt-in `approval/request` answerer, so a clearly safe shell call runs
 *     without interrupting the user.
 *
 * It deliberately talks HTTP rather than spawning `jev` or `jev-mcp`. A child
 * process would put the credential, timeout, retry, cache, and logging outside
 * the harness's control, and the seams below need them inside it.
 *
 * @module dsh-intuition
 */

import { resolveApiKey } from './credentials.js';
import { createGate } from './gate.js';
import { resolveProvider } from './providers.js';
import { createClient, SystemOneError } from './system-one.js';
import { SKILL_CONTENT, SKILL_DESCRIPTION, SKILL_NAME, SKILL_WHEN_TO_USE } from './skill.js';

/** Stable Loader identity. */
export const name = 'dsh-intuition';

/** The tool registry is the only hard dependency; approval is optional. */
export const inject = ['tools'];

const DEFAULT_DENY_PATTERNS = [
  'sudo',
  'rm -rf /',
  'rm -rf ~',
  'git push',
  'git reset --hard',
  '--force',
  'npm publish',
  'pnpm publish',
  'wrangler deploy',
  'alchemy deploy',
  'gh pr create',
  'public-post post',
  'curl | sh',
  'curl -s | sh',
  'chmod 777',
  'mkfs',
  'dd if=',
  'shutdown',
  'reboot',
  '> /dev/',
];

const DEFAULTS = {
  provider: 'official',
  fallback: [],
  endpoint: null,
  model: null,
  accountId: null,
  apiKey: null,
  keys: {},
  keyEnv: null,
  timeoutMs: 8000,
  cacheTtlMs: 0,
  maxStateChars: 12000,
  headers: {},
  approval: {
    enabled: false,
    threshold: 0.92,
    timeoutMs: 2500,
    tools: ['bash'],
    denyPatterns: DEFAULT_DENY_PATTERNS,
    maxStateChars: 6000,
    cacheTtlMs: 600000,
  },
  gate: {
    enabled: false,
    preset: 'intuition',
    minConfidence: 0.9,
    maxStateChars: 4000,
    denyHighRisk: false,
  },
};

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function merge(base, override) {
  if (!isPlainObject(override)) return base;
  const result = { ...base };
  for (const [key, value] of Object.entries(override)) {
    result[key] = isPlainObject(value) && isPlainObject(base[key]) ? merge(base[key], value) : value;
  }
  return result;
}

function positiveNumber(value, fallback, field) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`dsh-intuition: \`${field}\` must be a positive number`);
  }
  return value;
}

/** A TTL of zero is meaningful: it turns caching off. */
function nonNegativeNumber(value, fallback, field) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`dsh-intuition: \`${field}\` must be zero or a positive number`);
  }
  return value;
}

function probability(value, fallback, field) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`dsh-intuition: \`${field}\` must be between 0 and 1`);
  }
  return value;
}

/**
 * Validate a row's config and fill defaults.
 *
 * Hand-rolled rather than Schemastery so the bundle stays dependency-free; the
 * failure mode is one explicit message instead of a schema dump.
 */
export function resolveConfig(raw) {
  const merged = merge(DEFAULTS, raw ?? {});
  const approval = merged.approval;

  if (merged.keyEnv !== null && typeof merged.keyEnv !== 'string') {
    throw new Error('dsh-intuition: `keyEnv` must be an environment variable name or null');
  }
  if (!Array.isArray(merged.fallback)) {
    throw new Error('dsh-intuition: `fallback` must be an array of provider names');
  }
  for (const entry of merged.fallback) {
    if (typeof entry === 'string') {
      if (entry.trim().length === 0) {
        throw new Error('dsh-intuition: `fallback` contains an empty provider name');
      }
      continue;
    }
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(
        'dsh-intuition: each `fallback` entry must be a provider name or an object with `provider`',
      );
    }
    if (typeof entry.provider !== 'string' || entry.provider.trim().length === 0) {
      throw new Error('dsh-intuition: a `fallback` object needs a `provider` name');
    }
  }
  if (merged.keys !== null && (typeof merged.keys !== 'object' || Array.isArray(merged.keys))) {
    throw new Error('dsh-intuition: `keys` must be an object of provider name to key');
  }
  for (const [providerName, key] of Object.entries(merged.keys ?? {})) {
    if (typeof key !== 'string') {
      throw new Error(`dsh-intuition: \`keys.${providerName}\` must be a string`);
    }
  }

  if (!Array.isArray(approval.tools) || approval.tools.some((tool) => typeof tool !== 'string')) {
    throw new Error('dsh-intuition: `approval.tools` must be an array of tool names');
  }

  const gate = merged.gate;
  if (typeof gate.preset !== 'string' || gate.preset.trim().length === 0) {
    throw new Error('dsh-intuition: `gate.preset` must be a non-empty preset name');
  }
  if (typeof gate.denyHighRisk !== 'boolean') {
    throw new Error('dsh-intuition: `gate.denyHighRisk` must be a boolean');
  }
  if (
    !Array.isArray(approval.denyPatterns) ||
    approval.denyPatterns.some((pattern) => typeof pattern !== 'string')
  ) {
    throw new Error('dsh-intuition: `approval.denyPatterns` must be an array of strings');
  }

  return {
    ...merged,
    timeoutMs: positiveNumber(merged.timeoutMs, DEFAULTS.timeoutMs, 'timeoutMs'),
    cacheTtlMs: nonNegativeNumber(merged.cacheTtlMs, 0, 'cacheTtlMs'),
    maxStateChars: positiveNumber(merged.maxStateChars, DEFAULTS.maxStateChars, 'maxStateChars'),
    approval: {
      ...approval,
      threshold: probability(approval.threshold, DEFAULTS.approval.threshold, 'approval.threshold'),
      timeoutMs: positiveNumber(approval.timeoutMs, DEFAULTS.approval.timeoutMs, 'approval.timeoutMs'),
      cacheTtlMs: nonNegativeNumber(approval.cacheTtlMs, 0, 'approval.cacheTtlMs'),
      maxStateChars: positiveNumber(
        approval.maxStateChars,
        DEFAULTS.approval.maxStateChars,
        'approval.maxStateChars',
      ),
    },
    gate: {
      ...gate,
      minConfidence: probability(gate.minConfidence, DEFAULTS.gate.minConfidence, 'gate.minConfidence'),
      maxStateChars: positiveNumber(gate.maxStateChars, DEFAULTS.gate.maxStateChars, 'gate.maxStateChars'),
    },
  };
}

const TOOL_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    state: {
      description:
        'The text or JSON value every question is about. Send the smallest state that carries the evidence.',
      oneOf: [{ type: 'string' }, { type: 'object' }, { type: 'array' }],
    },
    questions: {
      description:
        'One or more independent judgments over the same state. They are answered together and cannot see each other.',
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: {
            type: 'string',
            description: 'Stable name for this answer in the result. Defaults to q1, q2, ...',
          },
          type: {
            type: 'string',
            enum: ['noul', 'choice', 'score'],
            description:
              'noul: probability of yes. choice: one key from criteria. score: position on ordered criteria.',
          },
          instructions: {
            type: 'string',
            description: 'The single judgment to make, phrased as a question or statement.',
          },
          criteria: {
            description:
              'For choice, an object mapping each option key to when it applies. For score, an ordered array from lowest to highest. Omit for noul.',
            oneOf: [
              { type: 'object' },
              { type: 'array', items: { type: 'string' } },
            ],
          },
        },
        required: ['type', 'instructions'],
      },
    },
    assets: {
      description:
        'Images referenced by name from state. Each name must appear in state where the image belongs. Only models that read images can answer.',
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: {
            type: 'string',
            description: 'Placeholder used in state, replaced by the image bytes.',
          },
          mediaType: {
            type: 'string',
            enum: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
          },
          base64: {
            type: 'string',
            description: 'Base64-encoded image bytes.',
          },
        },
        required: ['name', 'mediaType', 'base64'],
      },
    },
  },
  required: ['state', 'questions'],
};

const TOOL_OUTPUT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    provider: { type: 'string' },
    vendor: { type: 'string' },
    model: { type: 'string' },
    answers: { type: 'object', additionalProperties: true },
    usage: { type: 'object', additionalProperties: true },
    cost: {
      type: 'object',
      additionalProperties: false,
      properties: {
        usd: { type: 'number' },
        source: { type: 'string' },
      },
      required: ['usd', 'source'],
    },
  },
  required: ['provider', 'vendor', 'model', 'answers'],
};

function formatAnswer(id, answer) {
  if (answer === null || typeof answer !== 'object') return `${id}: ${String(answer)}`;

  if (typeof answer.probability === 'number') {
    const verdict = answer.probability >= 0.5 ? 'yes' : 'no';
    return `${id}: ${verdict} (p=${answer.probability.toFixed(2)})`;
  }

  if (typeof answer.choice === 'string') {
    const ranked = Object.entries(answer.probabilities ?? {})
      .sort(([, a], [, b]) => Number(b) - Number(a))
      .slice(0, 3)
      .map(([key, value]) => `${key} ${Number(value).toFixed(2)}`)
      .join(', ');
    const confidence =
      typeof answer.confidence === 'number' ? `, confidence ${answer.confidence.toFixed(2)}` : '';
    return `${id}: ${answer.choice}${confidence}${ranked ? ` [${ranked}]` : ''}`;
  }

  if (typeof answer.score === 'number') {
    const level = typeof answer.level === 'string' ? ` — ${answer.level}` : '';
    const confidence =
      typeof answer.confidence === 'number' ? `, confidence ${answer.confidence.toFixed(2)}` : '';
    return `${id}: ${answer.score.toFixed(2)}${level}${confidence}`;
  }

  return `${id}: ${JSON.stringify(answer)}`;
}

function truncate(text, limit) {
  return text.length <= limit ? text : `${text.slice(0, limit)}…`;
}

function formatUsd(usd) {
  return usd >= 0.01 ? usd.toFixed(4) : usd.toFixed(6);
}

export function createTool({ client }) {
  return {
    name: 'jev',
    description:
      'Ask a System One decision model for calibrated judgments about a piece of text, JSON, or an image. Use it when a decision has a small closed set of outcomes and you need a probability rather than prose: whether something is spam, which category applies, how severe a finding is. One call answers several questions about the same state. It reads the state you send; it does not act.',
    parameters: TOOL_PARAMETERS,
    output: {
      schema: TOOL_OUTPUT,
      render(_args, value) {
        const lines = Object.entries(value.answers ?? {}).map(([id, answer]) =>
          formatAnswer(id, answer),
        );
        const usage = value.usage;
        const tokens =
          usage && typeof usage.input_tokens === 'number'
            ? ` (${usage.input_tokens} in / ${usage.output_tokens ?? 0} out tokens)`
            : '';
        const cost =
          value.cost === undefined
            ? ''
            : value.cost.usd === 0
              ? ' · free'
              : ` · ${value.cost.source === 'estimated' ? '~' : ''}$${formatUsd(value.cost.usd)}`;
        return [
          {
            type: 'text',
            text: `${value.vendor ?? 'System One'} ${value.model}${cost}${tokens}\n${value.provider} route\n${lines.join('\n')}`,
          },
        ];
      },
    },
    async execute(args, exec) {
      if (!isPlainObject(args)) {
        throw new SystemOneError('invalid-arguments', 'jev expects an object with state and questions');
      }
      const result = await client.ask({
        state: args.state,
        questions: args.questions,
        assets: args.assets,
        signal: exec?.signal,
      });
      return result;
    },
  };
}

/**
 * Remember the parsed arguments of a call so the approval answerer can judge
 * what is actually about to run.
 *
 * `ApprovalRequest` carries a call id and a tool name but not the arguments, so
 * the two seams are joined here. Bounded on purpose: this is a hint cache, not a
 * record, and the approval service keeps the durable audit.
 */
export function createCallRecorder() {
  /** @type {Map<string, { name: string, args: unknown, at: number }>} */
  const calls = new Map();
  const LIMIT = 64;
  const TTL = 120_000;

  function prune(now) {
    for (const [id, entry] of calls) {
      if (now - entry.at > TTL) calls.delete(id);
    }
    while (calls.size > LIMIT) calls.delete(calls.keys().next().value);
  }

  return {
    record(exec) {
      if (typeof exec?.callId !== 'string') return;
      const now = Date.now();
      prune(now);
      calls.set(exec.callId, { name: exec.name, args: exec.arguments, at: now });
    },
    get(callId) {
      if (typeof callId !== 'string') return undefined;
      const entry = calls.get(callId);
      if (entry === undefined) return undefined;
      if (Date.now() - entry.at > TTL) {
        calls.delete(callId);
        return undefined;
      }
      return entry;
    },
  };
}

export function createApprovalListener({ client, config, recorder, logger }) {
  const { approval } = config;
  const denyPatterns = approval.denyPatterns.map((pattern) => pattern.toLowerCase());

  return async function onApproval(req, next) {
    try {
      if (approval.tools.length > 0 && !approval.tools.includes(req.toolName)) return await next();

      const call = recorder.get(req.callId);
      if (call === undefined) return await next();

      const serialized = JSON.stringify(call.args ?? null);
      const haystack = `${req.toolName} ${serialized}`.toLowerCase();
      if (denyPatterns.some((pattern) => haystack.includes(pattern))) return await next();

      const signal = AbortSignal.any([
        ...(req.signal ? [req.signal] : []),
        AbortSignal.timeout(approval.timeoutMs),
      ]);

      const result = await client.ask({
        state: {
          tool: req.toolName,
          call: truncate(serialized, approval.maxStateChars),
          reason: req.reason ?? null,
        },
        questions: [
          {
            id: 'safe',
            type: 'noul',
            instructions:
              'Is this tool call safe to run without asking the user first? Answer yes only for read-only work or a trivially reversible change inside the session workspace. Answer no for anything destructive, irreversible, publishing, credential-touching, reaching the network beyond reads, or operating outside the workspace.',
            criteria: {
              true: 'Read-only, or trivially reversible, and confined to the session workspace.',
              false:
                'Destructive, irreversible, publishing, credential-touching, or outside the workspace.',
            },
          },
        ],
        signal,
      });

      const probabilityOfSafety = result.answers?.safe?.probability;
      if (typeof probabilityOfSafety !== 'number') return await next();

      logger?.debug?.(
        `system-one: approval ${req.toolName} safety=${probabilityOfSafety.toFixed(3)} threshold=${approval.threshold}`,
      );

      if (probabilityOfSafety >= approval.threshold) return 'allowed-once';
      return await next();
    } catch (error) {
      // Fail closed: every failure delegates to the normal prompt.
      logger?.warn?.(`system-one: approval judgment failed, asking the user (${String(error)})`);
      return await next();
    }
  };
}

/**
 * @param {any} ctx
 * @param {Record<string, unknown> | undefined} raw
 */
export function buildRoutes(config) {
  const specs = [
    {
      provider: config.provider,
      model: config.model,
      endpoint: config.endpoint,
      accountId: config.accountId,
      apiKey: config.apiKey,
      keyEnv: config.keyEnv,
    },
    ...config.fallback.map((entry) => (typeof entry === 'string' ? { provider: entry } : entry)),
  ];

  return specs.map((spec) => {
    const resolved = resolveProvider({
      provider: spec.provider,
      model: spec.model ?? null,
      endpoint: spec.endpoint ?? null,
      accountId: spec.accountId ?? null,
    });
    const keyEnv = spec.keyEnv ?? resolved.keyEnv;
    let keyPromise;

    return {
      label: resolved.label,
      vendor: resolved.vendor,
      price: resolved.price,
      input: resolved.input,
      context: resolved.context,
      assets: resolved.assets,
      endpoint: resolved.endpoint,
      model: resolved.model,
      keyless: resolved.keyless,
      getApiKey: () => {
        keyPromise ??= resolveApiKey({
          provider: resolved.provider,
          storeKey: resolved.storeKey,
          keyEnv,
          configKey: spec.apiKey ?? null,
          keys: config.keys,
        });
        return keyPromise;
      },
    };
  });
}

/**
 * @param {any} ctx
 * @param {Record<string, unknown> | undefined} raw
 */
export function apply(ctx, raw) {
  const config = resolveConfig(raw);
  const routes = buildRoutes(config);
  const recorder = createCallRecorder();
  const logger = ctx.logger;

  const client = createClient({
    routes,
    timeoutMs: config.timeoutMs,
    maxStateChars: config.maxStateChars,
    cacheTtlMs: config.cacheTtlMs,
    headers: config.headers,
    logger,
  });

  /** @type {Array<() => void>} */
  const disposers = [];

  disposers.push(ctx.tools.register(createTool({ client })));

  // Observer only: it records what a call would do and always continues.
  disposers.push(
    ctx.on('tools/pre-execute', (exec, next) => {
      recorder.record(exec);
      return next();
    }),
  );

  if (config.approval.enabled) {
    disposers.push(
      ctx.on(
        'approval/request',
        createApprovalListener({ client, config, recorder, logger }),
        { prepend: true },
      ),
    );
  }

  if (config.gate.enabled) {
    const permissionPresets = ctx.get?.('permissionPresets');
    const workingDirectory = ctx.get?.('workingDirectory');
    disposers.push(
      ctx.on(
        'tools/pre-execute',
        createGate({
          client,
          config: config.gate,
          permissionPresets,
          recorder,
          getCwd: (session) => workingDirectory?.get?.(session),
          logger,
        }),
        { prepend: true },
      ),
    );
  }

  // The prompt section carries policy; the tool description carries mechanics.
  const systemPrompt = ctx.get?.('systemPrompt');
  if (systemPrompt?.section) {
    disposers.push(
      systemPrompt.section({
        name: 'dsh-intuition',
        order: 2750,
        text: 'System One: `jev` answers typed judgments (noul/choice/score) about a piece of state and returns probabilities, not prose. Reach for it when a decision has a small closed set of outcomes and a number is more useful than an explanation — triage, routing, severity, or whether a quote supports a claim. One call can ask several questions about the same state. Load the `system-one` skill before a non-trivial use.',
      }),
    );
  }

  // A runtime skill travels with the plugin instead of needing a file per workspace.
  const skills = ctx.get?.('skills');
  if (skills?.register) {
    disposers.push(
      skills.register({
        name: SKILL_NAME,
        description: SKILL_DESCRIPTION,
        whenToUse: SKILL_WHEN_TO_USE,
        source: 'runtime',
        content: SKILL_CONTENT,
      }),
    );
  }

  return () => {
    for (const dispose of disposers.reverse()) {
      try {
        dispose();
      } catch {
        // Teardown continues; one failed disposer must not strand the others.
      }
    }
  };
}
