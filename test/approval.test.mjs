import assert from 'node:assert/strict';
import { createApprovalListener, createCallRecorder, resolveConfig } from '../lib/index.js';

function build({ probability = 0.99, fail = false, overrides = {} } = {}) {
  const config = resolveConfig({ approval: { enabled: true, timeoutMs: 500, ...overrides } });
  let calls = 0;
  const client = {
    async ask() {
      calls += 1;
      if (fail) throw new Error('network down');
      return { model: 'jev-latest', answers: { safe: { probability } }, usage: {} };
    },
  };
  const recorder = createCallRecorder();
  const listener = createApprovalListener({
    client,
    config,
    recorder,
    logger: { debug() {}, warn() {} },
  });
  const decide = async (request) => {
    let delegated = false;
    const outcome = await listener(request, async () => {
      delegated = true;
      return 'unavailable';
    });
    return { outcome, delegated };
  };
  return { recorder, decide, calls: () => calls };
}

// A safe call above the threshold becomes a one-shot grant without a prompt.
{
  const h = build();
  h.recorder.record({ callId: 'c1', name: 'bash', arguments: { command: 'ls -la' } });
  const { outcome, delegated } = await h.decide({ toolName: 'bash', callId: 'c1' });
  assert.equal(outcome, 'allowed-once');
  assert.equal(delegated, false);
  assert.equal(h.calls(), 1);
}

// Below the threshold the user is asked.
{
  const h = build({ probability: 0.4 });
  h.recorder.record({ callId: 'c2', name: 'bash', arguments: { command: 'ls -la' } });
  assert.equal((await h.decide({ toolName: 'bash', callId: 'c2' })).delegated, true);
}

// A denylisted command never reaches the model.
{
  const h = build();
  h.recorder.record({ callId: 'c3', name: 'bash', arguments: { command: 'git push origin main' } });
  assert.equal((await h.decide({ toolName: 'bash', callId: 'c3' })).delegated, true);
  assert.equal(h.calls(), 0);
}

// An unknown call, a missing id, and a tool outside the allowlist all delegate.
{
  const h = build();
  assert.equal((await h.decide({ toolName: 'bash', callId: 'missing' })).delegated, true);
  h.recorder.record({ callId: 'c5', name: 'write', arguments: { path: 'x' } });
  assert.equal((await h.decide({ toolName: 'write', callId: 'c5' })).delegated, true);
  h.recorder.record({ callId: 'c6', name: 'bash', arguments: { command: 'ls' } });
  assert.equal((await h.decide({ toolName: 'bash' })).delegated, true);
  assert.equal(h.calls(), 0);
}

// A transport failure fails closed.
{
  const h = build({ fail: true });
  h.recorder.record({ callId: 'c7', name: 'bash', arguments: { command: 'ls' } });
  const { outcome, delegated } = await h.decide({ toolName: 'bash', callId: 'c7' });
  assert.equal(delegated, true);
  assert.equal(outcome, 'unavailable');
}

// The threshold is inclusive.
{
  const h = build({ probability: 0.95, overrides: { threshold: 0.95 } });
  h.recorder.record({ callId: 'c8', name: 'bash', arguments: { command: 'ls' } });
  assert.equal((await h.decide({ toolName: 'bash', callId: 'c8' })).outcome, 'allowed-once');
}

console.log('approval tests OK');
