/**
 * The System One wire client.
 *
 * One request carries a state and any number of typed questions; the response
 * answers each by the name the caller chose. This module owns the parts that must
 * not vary between callers: request shape, timeout, one retry on a transient
 * status, an optional verdict cache, and a compact answer shape.
 *
 * A client holds an ordered list of routes. The first route answers; when it
 * fails for a reason another provider could fix — a missing key, a dead
 * credential, a rate limit, a 5xx, an unreachable host — the next route is tried.
 * A malformed request is never retried elsewhere, because every provider would
 * reject it the same way.
 *
 * @module dsh-intuition/system-one
 */

import { createHash } from 'node:crypto';

export class SystemOneError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {number} [status]
   */
  constructor(code, message, status) {
    super(message);
    this.name = 'SystemOneError';
    this.code = code;
    this.status = status;
  }
}

const QUESTION_TYPES = new Set(['noul', 'choice', 'score']);
const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);
/** A bad request is bad everywhere; these never fall through. */
const NO_FALLBACK_STATUS = new Set([400, 409, 413, 422]);
const USER_AGENT = 'dsh-intuition/0.1.0';
const IMAGE_FORMATS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/**
 * Turn the tool's question array into the API's keyed object.
 *
 * Validation lives here rather than in a schema so a bad question produces one
 * readable message instead of a generic argument error.
 *
 * @param {unknown} questions
 * @returns {Record<string, { type: string, instructions: string, criteria?: unknown }>}
 */
export function normalizeQuestions(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new SystemOneError('invalid-questions', 'questions must be a non-empty array');
  }

  const normalized = {};
  for (const [index, question] of questions.entries()) {
    if (question === null || typeof question !== 'object' || Array.isArray(question)) {
      throw new SystemOneError('invalid-questions', `question ${index + 1} must be an object`);
    }

    const id =
      typeof question.id === 'string' && question.id.trim().length > 0
        ? question.id.trim()
        : `q${index + 1}`;
    if (normalized[id] !== undefined) {
      throw new SystemOneError('invalid-questions', `question id "${id}" appears twice`);
    }

    const type = question.type;
    if (!QUESTION_TYPES.has(type)) {
      throw new SystemOneError(
        'invalid-questions',
        `question "${id}" has type "${type}"; expected noul, choice, or score`,
      );
    }

    const instructions =
      typeof question.instructions === 'string' ? question.instructions.trim() : '';
    if (instructions.length === 0) {
      throw new SystemOneError('invalid-questions', `question "${id}" needs instructions`);
    }

    /** @type {{ type: string, instructions: string, criteria?: unknown }} */
    const entry = { type, instructions };

    if (type === 'choice') {
      const criteria = question.criteria;
      if (criteria === null || typeof criteria !== 'object' || Array.isArray(criteria)) {
        throw new SystemOneError(
          'invalid-questions',
          `choice "${id}" needs criteria as an object mapping each option key to what it means, for example {"spam": "bulk unsolicited mail", "real": "an ordinary message"}. An array is only valid for score, where it means the ordered levels.`,
        );
      }
      const keys = Object.keys(criteria);
      if (keys.length < 2) {
        throw new SystemOneError('invalid-questions', `choice "${id}" needs at least two options`);
      }
      entry.criteria = Object.fromEntries(keys.map((key) => [key, String(criteria[key] ?? key)]));
    }

    if (type === 'score') {
      const levels = question.criteria;
      if (!Array.isArray(levels) || levels.length < 2) {
        throw new SystemOneError(
          'invalid-questions',
          `score "${id}" needs criteria as an ordered array of at least two levels from lowest to highest, for example ["minor", "moderate", "severe"]. An object is only valid for choice.`,
        );
      }
      if (levels.length > 10) {
        throw new SystemOneError('invalid-questions', `score "${id}" accepts at most ten levels`);
      }
      entry.criteria = levels.map(String);
    }

    if (type === 'noul' && question.criteria !== undefined && question.criteria !== null) {
      if (typeof question.criteria !== 'object' || Array.isArray(question.criteria)) {
        throw new SystemOneError(
          'invalid-questions',
          `noul "${id}" criteria must be an object with true/false meanings`,
        );
      }
      entry.criteria = question.criteria;
    }

    normalized[id] = entry;
  }

  return normalized;
}

/**
 * Reduce each answer to the fields a caller acts on.
 *
 * @param {Record<string, any>} answers
 * @returns {Record<string, any>}
 */
export function compactAnswers(answers) {
  const compact = {};
  for (const [id, answer] of Object.entries(answers ?? {})) {
    if (answer === null || typeof answer !== 'object') {
      compact[id] = answer;
      continue;
    }

    if (answer.type === 'noul') {
      compact[id] = { probability: answer.noul };
    } else if (answer.type === 'choice') {
      compact[id] = {
        choice: answer.choice,
        confidence: answer.confidence,
        probabilities: answer.probabilities,
      };
    } else if (answer.type === 'score') {
      compact[id] = {
        score: answer.score,
        confidence: answer.confidence,
        level: answer.legend?.[String(Math.round(answer.score))],
        probabilities: answer.probabilities,
      };
    } else {
      compact[id] = answer;
    }
  }
  return compact;
}

function requestKey(scope, state, questions) {
  return createHash('sha256')
    .update(JSON.stringify({ scope, state, questions }))
    .digest('hex');
}

function numberOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Turn the tool's asset array into the API's keyed object.
 *
 * Assets are referenced by name from `state`; the API replaces each placeholder
 * with the bytes. Only images are accepted, because that is the one modality the
 * TypeSafe family reads today.
 *
 * @param {unknown} assets
 * @returns {Record<string, { type: 'image', format: string, data_base64: string }> | null}
 */
export function normalizeAssets(assets) {
  if (assets === undefined || assets === null) return null;
  if (!Array.isArray(assets)) {
    throw new SystemOneError('invalid-assets', 'assets must be an array');
  }
  if (assets.length === 0) return null;

  const normalized = {};
  for (const [index, asset] of assets.entries()) {
    if (asset === null || typeof asset !== 'object') {
      throw new SystemOneError('invalid-assets', `asset ${index + 1} must be an object`);
    }
    const name = typeof asset.name === 'string' ? asset.name.trim() : '';
    if (name.length === 0) {
      throw new SystemOneError('invalid-assets', `asset ${index + 1} needs a name`);
    }
    if (normalized[name] !== undefined) {
      throw new SystemOneError('invalid-assets', `asset name "${name}" appears twice`);
    }
    const format = IMAGE_FORMATS[asset.mediaType];
    if (format === undefined) {
      throw new SystemOneError(
        'invalid-assets',
        `asset "${name}" has mediaType "${asset.mediaType}"; expected ${Object.keys(IMAGE_FORMATS).join(', ')}`,
      );
    }
    const base64 = typeof asset.base64 === 'string' ? asset.base64.trim() : '';
    if (base64.length === 0) {
      throw new SystemOneError('invalid-assets', `asset "${name}" needs base64 data`);
    }
    normalized[name] = { type: 'image', format, data_base64: base64 };
  }
  return normalized;
}

/**
 * Pull token counts and any cost the provider reported.
 *
 * Providers disagree on field names and only some report money at all, so the
 * caller gets nulls rather than zeros it would mistake for "free".
 *
 * @param {unknown} usage
 * @returns {{ inputTokens: number | null, outputTokens: number | null, reportedCost: number | null }}
 */
export function normalizeUsage(usage) {
  if (usage === null || typeof usage !== 'object') {
    return { inputTokens: null, outputTokens: null, reportedCost: null };
  }
  const record = /** @type {Record<string, any>} */ (usage);
  return {
    inputTokens: numberOrNull(record.input_tokens ?? record.prompt_tokens ?? record.tokens_in),
    outputTokens: numberOrNull(
      record.output_tokens ?? record.completion_tokens ?? record.tokens_out,
    ),
    reportedCost: numberOrNull(record.cost ?? record.opencode?.cost),
  };
}

/**
 * Prefer the provider's own figure; fall back to the table price.
 *
 * @param {{ price?: { input: number, output: number } | null }} route
 * @param {{ inputTokens: number | null, outputTokens: number | null, reportedCost: number | null }} usage
 * @returns {{ usd: number, source: 'reported' | 'estimated' } | null}
 */
export function resolveCost(route, usage) {
  if (usage.reportedCost !== null) return { usd: usage.reportedCost, source: 'reported' };
  if (route.price === null || route.price === undefined) return null;
  if (usage.inputTokens === null && usage.outputTokens === null) return null;

  const input = usage.inputTokens ?? 0;
  const output = usage.outputTokens ?? 0;
  return {
    usd: (input * route.price.input + output * route.price.output) / 1_000_000,
    source: 'estimated',
  };
}

/**
 * Whether a failure is worth retrying on another provider.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function fallbackEligible(error) {
  if (!(error instanceof SystemOneError)) return true;
  switch (error.code) {
    case 'unconfigured':
    case 'transport':
    case 'timeout':
    case 'invalid-response':
    case 'unsupported-modality':
      return true;
    case 'http':
      return !NO_FALLBACK_STATUS.has(error.status);
    default:
      return false;
  }
}

/**
 * @param {{
 *   routes: Array<{
 *     label: string,
 *     endpoint: string,
 *     model: string,
 *     keyless?: boolean,
 *     getApiKey: () => Promise<string | null>,
 *   }>,
 *   timeoutMs: number,
 *   maxStateChars: number,
 *   cacheTtlMs: number,
 *   headers?: Record<string, string>,
 *   fetchImpl?: typeof fetch,
 *   logger?: { debug?: (message: string) => void, warn?: (message: string) => void },
 * }} options
 */
export function createClient(options) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (!Array.isArray(options.routes) || options.routes.length === 0) {
    throw new SystemOneError('invalid-config', 'createClient needs at least one route');
  }
  /** @type {Map<string, { at: number, value: any }>} */
  const cache = new Map();

  async function send(route, body, callerSignal, hasAssets) {
    let apiKey = null;
    if (!route.keyless) {
      apiKey = await route.getApiKey();
      if (apiKey === null) {
        throw new SystemOneError(
          'unconfigured',
          `${route.label}: no API key — set \`apiKey\`, \`keys.${route.provider ?? route.label}\`, the \`${route.keyEnv ?? 'provider'}\` environment variable, or run \`jev auth set\``,
        );
      }
    }

    const signal = AbortSignal.any([
      ...(callerSignal ? [callerSignal] : []),
      AbortSignal.timeout(options.timeoutMs),
    ]);

    for (let attempt = 0; ; attempt += 1) {
      let response;
      try {
        response = await fetchImpl(route.endpoint, {
          method: 'POST',
          signal,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': USER_AGENT,
            ...(apiKey === null ? {} : { Authorization: `Bearer ${apiKey}` }),
            ...(hasAssets ? { 'TypeSafe-Danger-Zone-Images': 'true' } : {}),
            ...options.headers,
          },
          body: JSON.stringify(body),
        });
      } catch (error) {
        if (callerSignal?.aborted) throw error;
        throw new SystemOneError(
          signal.aborted ? 'timeout' : 'transport',
          `${route.label}: ${error?.message ?? 'request failed'}`,
        );
      }

      if (response.ok) return response.json();

      if (attempt === 0 && RETRYABLE.has(response.status)) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }

      const detail = await response.text().catch(() => '');
      throw new SystemOneError(
        'http',
        `${route.label} answered ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`,
        response.status,
      );
    }
  }

  return {
    /**
     * @param {{ state: unknown, questions: unknown, signal?: AbortSignal, model?: string }} input
     * @returns {Promise<{ provider: string, model: string, answers: Record<string, any>, usage?: unknown }>}
     */
    async ask(input) {
      const state = input.state;
      const serialized = typeof state === 'string' ? state : JSON.stringify(state);
      if (typeof serialized !== 'string' || serialized.length === 0) {
        throw new SystemOneError('invalid-state', 'state must be a non-empty string or object');
      }
      if (serialized.length > options.maxStateChars) {
        throw new SystemOneError(
          'state-too-large',
          `state is ${serialized.length} characters; the limit is ${options.maxStateChars}`,
        );
      }

      const questions = normalizeQuestions(input.questions);
      const assets = normalizeAssets(input.assets);
      let lastError;

      for (const [index, route] of options.routes.entries()) {
        const model = input.model ?? route.model;
        const key = requestKey(`${route.label}\u0000${model}`, state, questions);

        const cached = cache.get(key);
        if (cached !== undefined && Date.now() - cached.at < options.cacheTtlMs) {
          // Say so. A cache hit is indistinguishable from a fresh answer in the
          // result, so without a line here a stale judgment looks exactly like a
          // current one — and the usual way to read that is "the model changed
          // its mind", which it did not.
          options.logger?.debug?.(
            `system-one: ${cached.value.provider} (${cached.value.model}) answered ${Object.keys(cached.value.answers).length} question(s) from cache`,
          );
          return { ...cached.value, cached: true };
        }

        try {
          if (assets !== null && (route.assets !== true || !route.input?.includes('image'))) {
            throw new SystemOneError(
              'unsupported-modality',
              `${route.label} (${route.model}) cannot read images`,
            );
          }

          const body = await send(
            route,
            { model, state, questions, ...(assets === null ? {} : { assets }) },
            input.signal,
            assets !== null,
          );
          const answers = body?.answers;
          if (answers === null || typeof answers !== 'object') {
            throw new SystemOneError(
              'invalid-response',
              `${route.label} carried no answers object`,
            );
          }

          const usage = normalizeUsage(body.usage);
          const value = {
            provider: route.label,
            vendor: route.vendor ?? route.label,
            model: typeof body.model === 'string' ? body.model : model,
            answers: compactAnswers(answers),
            usage: body.usage,
          };
          const cost = resolveCost(route, usage);
          if (cost !== null) value.cost = cost;

          if (options.cacheTtlMs > 0) {
            if (cache.size >= 200) cache.delete(cache.keys().next().value);
            cache.set(key, { at: Date.now(), value });
          }

          options.logger?.debug?.(
            `system-one: ${route.label} (${value.model}) answered ${Object.keys(value.answers).length} question(s)`,
          );

          return value;
        } catch (error) {
          lastError = error;
          const next = options.routes[index + 1];
          if (next === undefined || !fallbackEligible(error)) throw error;
          options.logger?.warn?.(
            `system-one: ${route.label} failed (${error?.code ?? 'error'}); trying ${next.label}`,
          );
        }
      }

      throw lastError;
    },
  };
}
