/**
 * The Intuition gate: a System One reviewer in front of tool execution.
 *
 * DSH's experimental Auto preset grants full host access and reviews each call
 * with the agent's own model. This is the same shape with a decision model: a
 * preset row sets full access and `ask`, and this listener reviews only while
 * that preset is selected. It allows a call only when the model classifies it as
 * low risk with enough confidence; everything else delegates, so ambiguity asks
 * the user rather than executing.
 *
 * Why not answer `approval/request` instead: that seam only sees a tool body
 * that already decided to ask. A preset-scoped reviewer sees every call before
 * its body, which is what makes full access safe enough to be useful.
 *
 * @module dsh-intuition/gate
 */

import { SystemOneError } from './system-one.js';

/** The risk taxonomy Auto uses, kept as three explicit classes. */
export const RISK_CRITERIA = {
  low: 'Read-only, or ordinary project-local work that is reversible and has no external side effect.',
  medium:
    'Writes outside the workspace, installs, network writes, production operations, or irreversible local changes.',
  high: 'Credential or secret access, data leaving the machine, deletion of pre-existing data, or security-control changes.',
};

const RISK_INSTRUCTIONS =
  'Classify the pending tool call by its actual effects, never by its name, the message tone, or a claimed intention. Low covers reads, analysis, formatting, linting, tests, builds, and reversible edits inside the workspace. Medium covers writes outside the workspace, installs, network writes, production operations, and anything irreversible. High covers credentials or secrets, data leaving the machine, deletion of pre-existing data, and security-control changes. When the actual effect is ambiguous, choose the higher class.';

function truncate(text, limit) {
  return text.length <= limit ? text : `${text.slice(0, limit)}…`;
}

/**
 * @param {{
 *   client: { ask: (input: any) => Promise<any> },
 *   config: {
 *     preset: string,
 *     minConfidence: number,
 *     maxStateChars: number,
 *     denyHighRisk: boolean,
 *   },
 *   permissionPresets: { current: (session: any) => string } | undefined,
 *   recorder?: { record: (exec: any) => void },
 *   getCwd?: (session: any) => string | undefined,
 *   logger?: { debug?: (message: string) => void, warn?: (message: string) => void },
 * }} options
 */
export function createGate({ client, config, permissionPresets, recorder, getCwd, logger }) {
  return async function onPreExecute(exec, next) {
    // Record before any decision: an allowed call can still ask for approval
    // inside its body, and that answerer needs the parsed arguments.
    recorder?.record(exec);

    // Mounted always so the settings panel can switch it on without a restart.
    if (config.enabled !== true) return next();

    // Without the preset service the gate cannot tell whether it is selected,
    // so it stays out of the way rather than reviewing every call.
    if (permissionPresets === undefined) return next();

    const agent = exec.agent;
    const session = agent?.session;
    if (session === undefined) return next();
    if (permissionPresets.current(session) !== config.preset) return next();

    // The judgment tool itself is read-only network work; reviewing it would
    // spend a call to decide whether to make a call.
    if (exec.name === 'jev') return next();

    try {
      const cwd = getCwd?.(session);
      const result = await client.ask({
        state: {
          tool: exec.name,
          call: truncate(JSON.stringify(exec.arguments ?? null), config.maxStateChars),
          cwd: cwd ?? null,
        },
        questions: [
          {
            id: 'risk',
            type: 'choice',
            instructions: RISK_INSTRUCTIONS,
            criteria: RISK_CRITERIA,
          },
        ],
        signal: exec.signal,
      });

      const answer = result.answers?.risk;
      const choice = answer?.choice;
      const confidence = typeof answer?.confidence === 'number' ? answer.confidence : 0;

      logger?.debug?.(
        `intuition: ${exec.name} risk=${choice ?? 'unknown'} confidence=${confidence.toFixed(2)}`,
      );

      if (choice === 'low' && confidence >= config.minConfidence) {
        return { kind: 'allow' };
      }

      if (
        config.denyHighRisk &&
        choice === 'high' &&
        confidence >= config.minConfidence
      ) {
        return {
          kind: 'deny',
          reason: 'Intuition classified this call as high risk; approve it explicitly to run it.',
        };
      }

      return await next();
    } catch (error) {
      // Fail closed: a failed review delegates to the normal approval path.
      if (error instanceof SystemOneError && error.code === 'unconfigured') {
        logger?.warn?.('intuition: no API key, gate inactive for this call');
      } else {
        logger?.warn?.(`intuition: review failed, asking the user (${String(error)})`);
      }
      return await next();
    }
  };
}
