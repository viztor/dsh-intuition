/**
 * Tests for the hand-written client bundle.
 *
 * `lib/client.js` is a script, not a module: the browser evaluates it and hands
 * its factory a `require`. So it is loaded here the same way — with a stub
 * `require` supplying the two things the page would supply — rather than
 * imported. That also makes the test the place where the loader contract is
 * pinned: a factory that never registers with `__ModuleLoader__`, or one that
 * registers under the wrong id, fails here instead of in a browser console.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Load the bundle the way a browser does.
 *
 * @param {(name: string) => unknown} resolve - supplies `react` and the primitives.
 * @returns {object} the module the factory exported.
 */
function loadBundle(resolve) {
  const source = readFileSync(join(ROOT, 'lib', 'client.js'), 'utf8');
  const previous = globalThis.window;
  let registered;
  // The bundle registers through `window.__ModuleLoader__` when it is present,
  // and falls back to a CommonJS `module.exports` otherwise.
  globalThis.window = {
    __ModuleLoader__: {
      load(entry) {
        registered = entry;
      },
    },
  };
  try {
    // Indirect eval keeps the script in global scope, as a page would.
    (0, eval)(source);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
  assert.ok(registered, 'bundle never called window.__ModuleLoader__.load');
  assert.equal(registered.id, 'dsh-intuition', 'bundle registered under the wrong id');
  return registered.factory(resolve);
}

/** Minimal stand-ins for the two packages the page supplies. */
function stubs() {
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: (initial) => [initial, () => {}],
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  };
  return {
    react: React,
    '@deepseek-ai/dsh-client-ui-primitives': {
      SettingsForm: 'SettingsForm',
      SettingsFormModel: class {
        constructor(scope, specs) {
          this.scope = scope;
          this.specs = specs;
        }
        bind(project) {
          this.project = project;
          return {
            subscribe: () => () => {},
            getSnapshot: () =>
              this.project(),
          };
        }
        field(name) {
          return { text: '', overridden: false, invalid: false, name };
        }
        shell() {
          return { available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false };
        }
        actions() {
          return { edit: () => {}, resetField: () => {}, save: () => {}, discard: () => {} };
        }
        dispose() {}
      },
      settingsNumberField: (field) => ({ field, format: String, parse: () => undefined }),
      settingsTextField: (field) => ({ field, format: String, parse: () => undefined }),
      Switch: 'Switch',
    },
  };
}

test('the bundle registers with the loader under its package name', () => {
  const supplied = stubs();
  const mod = loadBundle((name) => {
    if (!(name in supplied)) throw new Error(`unexpected require(${name})`);
    return supplied[name];
  });
  assert.equal(typeof mod.apply, 'function');
  assert.deepEqual(mod.inject, ['slots', 'locale', 'configForms']);
});

test('every field has a dictionary entry in both locales', () => {
  const mod = loadBundle(() => ({}));
  for (const lang of ['en', 'zh']) {
    for (const [name, meta] of Object.entries(mod.FIELDS)) {
      for (const key of [meta.label, meta.hint]) {
        assert.equal(
          typeof mod.STRINGS[lang][key],
          'string',
          `${lang} dictionary is missing ${key} (field ${name})`,
        );
      }
    }
    for (const group of mod.GROUPS) {
      assert.equal(
        typeof mod.STRINGS[lang][group.title],
        'string',
        `${lang} dictionary is missing ${group.title}`,
      );
    }
  }
});

test('every grouped field is declared, and every field is grouped', () => {
  const mod = loadBundle(() => ({}));
  const grouped = mod.GROUPS.flatMap((group) => group.fields).sort();
  assert.deepEqual(grouped, Object.keys(mod.FIELDS).sort(), 'a field is unreachable from the panel');
});

test('the panel wires the flat keys the settings form can actually save', async () => {
  const { Config } = await import('../lib/config.js');
  const declared = Object.keys(Config.dict ?? {});
  const mod = loadBundle((name) => (name === 'react' ? stubs().react : stubs()['@deepseek-ai/dsh-client-ui-primitives']));
  for (const name of Object.keys(mod.FIELDS)) {
    assert.ok(
      declared.includes(name),
      `panel field ${name} is not a key of Config, so the settings form would never save it`,
    );
  }
});

test('a flat edit reaches the nested config the plugin consumes', async () => {
  const { resolveConfig } = await import('../lib/index.js');
  const resolved = resolveConfig({
    approvalEnabled: true,
    approvalThreshold: 0.8,
    approvalTools: 'bash, write',
    gateEnabled: true,
    gatePreset: 'intuition',
  });
  assert.equal(resolved.approval.enabled, true);
  assert.equal(resolved.approval.threshold, 0.8);
  assert.deepEqual(resolved.approval.tools, ['bash', 'write']);
  assert.equal(resolved.gate.enabled, true);
});

test('a hand-written nested row still wins over the panel spelling', async () => {
  const { resolveConfig } = await import('../lib/index.js');
  const resolved = resolveConfig({ approval: { enabled: false }, approvalEnabled: true });
  assert.equal(resolved.approval.enabled, false, 'nested must beat its flat alias');
});

test('the panel registers into the bundle slot, keyed by package name', () => {
  const mod = loadBundle((name) => (name === 'react' ? stubs().react : stubs()['@deepseek-ai/dsh-client-ui-primitives']));
  const registrations = [];
  const ctx = {
    effect: (run) => {
      run();
    },
    locale: { register: () => () => {} },
    configForms: {
      get: () => ({ getSnapshot: () => ({}), subscribe: () => () => {}, mutate: async () => true }),
      whileServed: (_namespaces, run) => {
        run();
        return () => {};
      },
    },
    slots: {
      inject: (name, run) => {
        run();
        return () => {};
      },
      register: (options, component) => {
        registrations.push({ options, component });
        return () => {};
      },
    },
  };
  mod.apply(ctx);
  assert.equal(registrations.length, 1, 'expected exactly one panel registration');
  const [{ options, component }] = registrations;
  assert.equal(options.name, 'plugins.bundle.config', 'registering elsewhere renders nothing');
  assert.equal(options.key, 'dsh-intuition', 'the key must be the npm package name');
  assert.equal(component, mod.Panel);
  // Every declared field must be addressable by the injected model.
  const injected = options.inject();
  assert.equal(typeof injected.store.getSnapshot, 'function');
  const snapshot = injected.store.getSnapshot();
  assert.deepEqual(Object.keys(snapshot.fields).sort(), Object.keys(mod.FIELDS).sort());
});
