/**
 * Where the API key comes from.
 *
 * Order: an explicit config value, the provider's environment variable, then the
 * credential store that `jev auth set` writes. Sharing that store means one key
 * serves the CLI, the MCP server, and this plugin instead of three copies that
 * drift apart.
 *
 * @module dsh-intuition/credentials
 */

import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** The `jev` CLI credential store, honouring `XDG_CONFIG_HOME`. */
export function jevCredentialPath() {
  const root = process.env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config');
  return join(root, 'jev-cli', 'credentials.json');
}

/** OpenCode's provider credentials, honouring `XDG_DATA_HOME`. */
export function opencodeAuthPath() {
  const root = process.env.XDG_DATA_HOME?.trim() || join(homedir(), '.local', 'share');
  return join(root, 'opencode', 'auth.json');
}

/**
 * Resolve a key, most specific source first.
 *
 * `configKey` is the escape hatch for a one-off override; `keys` keeps one key
 * per provider so switching providers does not silently reuse the wrong one;
 * `keyEnv` renames the variable the provider would otherwise read.
 *
 * @param {{
 *   provider: string,
 *   storeKey?: string,
 *   keyEnv: string,
 *   configKey?: string | null,
 *   keys?: Record<string, string> | null,
 * }} input
 * @returns {Promise<string | null>}
 */
export async function resolveApiKey({ provider, storeKey = provider, keyEnv, configKey, keys }) {
  const explicit = configKey?.trim();
  if (explicit) return explicit;

  const mapped = keys?.[provider];
  if (typeof mapped === 'string' && mapped.trim().length > 0) return mapped.trim();

  const fromEnv = process.env[keyEnv]?.trim();
  if (fromEnv) return fromEnv;

  // An OpenCode Go subscription already stores its key; reuse it rather than
  // asking for a second copy. Only the plain API-key shape is usable here:
  // an OAuth entry needs a refresh this plugin does not perform.
  if (provider === 'opencode' || provider === 'opencode-zen') {
    try {
      const raw = JSON.parse(await readFile(opencodeAuthPath(), 'utf8'));
      const stored = raw?.opencode?.key;
      if (typeof stored === 'string' && stored.trim().length > 0) return stored.trim();
    } catch {
      // Fall through to the Jev store.
    }
  }

  try {
    const raw = JSON.parse(await readFile(jevCredentialPath(), 'utf8'));
    const providers = raw?.providers;
    const stored = providers?.[storeKey] ?? (storeKey === 'official' ? raw?.api_key : undefined);
    if (typeof stored === 'string' && stored.trim().length > 0) return stored.trim();
  } catch {
    // A missing or unreadable store is not an error here; the caller reports one.
  }

  return null;
}
