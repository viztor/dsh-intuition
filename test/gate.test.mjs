import assert from 'node:assert/strict';
import { createGate, RISK_CRITERIA } from '../lib/gate.js';
import { resolveConfig } from '../lib/index.js';

function build({ choice = 'low', confidence = 0.95, fail = false, overrides = {} } = {}) {
  const config = resolveConfig({ gate: { enabled: true, ...overrides } }).gate;
  let calls = 0;
  const client = {
    async ask() {
      calls += 1;
      if (fail) throw new Error('review unavailable');
      return { model: 'jev-1.14', answers: { risk: { choice, confidence } } };
    },
  };
  const gate = createGate({
    client,
    config,
    permissionPresets: { current: () => 'intuition' },
    recorder: { record() {} },
    getCwd: () => '/work/project',
    logger: { debug() {}, warn() {} },
  });
  const decide = async (exec = {}) => {
    let delegated = false;
    const decision = await gate(
      { name: 'bash', arguments: { command: 'ls' }, agent: { session: { id: 's' } }, ...exec },
      async () => {
        delegated = true;
        return { kind: 'ask' };
      },
    );
    return { decision, delegated };
  };
  return { decide, calls: () => calls };
}

// A clearly low-risk call is allowed without asking.
{
  const h = build();
  const { decision, delegated } = await h.decide();
  assert.deepEqual(decision, { kind: 'allow' });
  assert.equal(delegated, false);
  assert.equal(h.calls(), 1);
}

// Medium risk delegates, because full access still needs a human on ambiguity.
{
  const h = build({ choice: 'medium' });
  const { delegated } = await h.decide();
  assert.equal(delegated, true);
}

// Low risk below the confidence floor still delegates.
{
  const h = build({ confidence: 0.5 });
  const { delegated } = await h.decide();
  assert.equal(delegated, true);
}

// High risk is only denied when the operator opted into final denials.
{
  const soft = build({ choice: 'high' });
  assert.equal((await soft.decide()).delegated, true);

  const hard = build({ choice: 'high', overrides: { denyHighRisk: true } });
  const { decision } = await hard.decide();
  assert.equal(decision.kind, 'deny');
}

// A different preset leaves the gate inert.
{
  const h = build();
  const gate = createGate({
    client: { ask: async () => assert.fail('must not call') },
    config: resolveConfig({ gate: { enabled: true } }).gate,
    permissionPresets: { current: () => 'workspace-write' },
    recorder: { record() {} },
    logger: { debug() {}, warn() {} },
  });
  let delegated = false;
  const decision = await gate(
    { name: 'bash', arguments: {}, agent: { session: { id: 's' } } },
    async () => {
      delegated = true;
      return { kind: 'ask' };
    },
  );
  assert.equal(delegated, true);
  assert.equal(decision.kind, 'ask');
}

// Without the preset service the gate cannot know it is selected, so it defers.
{
  const gate = createGate({
    client: { ask: async () => assert.fail('must not call') },
    config: resolveConfig({ gate: { enabled: true } }).gate,
    permissionPresets: undefined,
    logger: { debug() {}, warn() {} },
  });
  let delegated = false;
  await gate({ name: 'bash', arguments: {}, agent: { session: { id: 's' } } }, async () => {
    delegated = true;
    return { kind: 'ask' };
  });
  assert.equal(delegated, true);
}

// The judgment tool itself is never reviewed.
{
  const h = build();
  const { delegated } = await h.decide({ name: 'jev' });
  assert.equal(delegated, true);
  assert.equal(h.calls(), 0);
}

// A failed review fails closed.
{
  const h = build({ fail: true });
  const { delegated } = await h.decide();
  assert.equal(delegated, true);
}

// The taxonomy stays three explicit classes.
assert.deepEqual(Object.keys(RISK_CRITERIA), ['low', 'medium', 'high']);

console.log('gate tests OK');
