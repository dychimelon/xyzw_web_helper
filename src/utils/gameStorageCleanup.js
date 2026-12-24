const SCOPE_KEY_PATTERN = /^multi-game:(mg-[a-f0-9]{32}):/;
const SCOPE_LEASE_KEY = "__qqwj_lease";
const SCOPE_LEASE_TTL_MS = 15 * 60_000;

function storageKeys(storage) {
  const keys = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (typeof key === "string") keys.push(key);
  }
  return keys;
}

/**
 * Remove cached multi-window game scopes that are not in use.
 *
 * Scopes with a fresh `__qqwj_lease` are kept so another tab that is still
 * running the new multi-window page is not disturbed. Legacy scopes from the
 * old version have no lease and are reclaimed, which is how the 5MB quota is
 * recovered. Tokens, BIN records and normal app settings are never touched.
 * @param {Storage} storage Browser localStorage-compatible storage.
 * @param {{ now?: number, keepScopes?: string[] }} options Pruning options.
 * @returns {number} Number of removed localStorage entries.
 */
export function purgeStaleGameScopes(
  storage = localStorage,
  { now = Date.now(), keepScopes = [] } = {},
) {
  const keep = new Set(keepScopes);
  const scopes = new Set();
  for (const key of storageKeys(storage)) {
    const match = SCOPE_KEY_PATTERN.exec(key);
    if (match) scopes.add(match[1]);
  }

  let removed = 0;
  for (const scopeId of scopes) {
    if (keep.has(scopeId)) continue;
    const leaseRaw = storage.getItem(
      `multi-game:${scopeId}:${SCOPE_LEASE_KEY}`,
    );
    const lease = leaseRaw ? Number(leaseRaw) : Number.NaN;
    if (
      Number.isFinite(lease) &&
      lease <= now + 60_000 &&
      now - lease < SCOPE_LEASE_TTL_MS
    ) {
      continue;
    }
    const prefix = `multi-game:${scopeId}:`;
    for (const key of storageKeys(storage)) {
      if (!key.startsWith(prefix)) continue;
      storage.removeItem(key);
      removed += 1;
    }
  }
  return removed;
}

/**
 * Check whether a small value can still be written to localStorage.
 * @param {Storage} storage Browser localStorage-compatible storage.
 * @returns {boolean} True when the write test succeeds.
 */
export function localStorageWritable(storage = localStorage) {
  try {
    const probe = "__xyzw_storage_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reclaim storage before the app starts writing scheduled-task settings.
 *
 * 1. Always remove stale multi-window scopes.
 * 2. If localStorage is still full, remove legacy snowflake script caches
 *    (single-game `userScripts*`). Built-in enhancements are re-fetched by
 *    the game page, so this only resets the script panel's saved list.
 * @param {Storage} storage Browser localStorage-compatible storage.
 * @returns {{ writableBefore: boolean, removedScopes: number, removedLegacyKeys: number, writableAfter: boolean }} Cleanup result with writable flags and removed counts.
 */
export function ensureGameStorageHealthy(storage = localStorage) {
  const writableBefore = localStorageWritable(storage);
  const removedScopes = purgeStaleGameScopes(storage);
  let removedLegacyKeys = 0;

  if (!localStorageWritable(storage)) {
    for (const key of storageKeys(storage)) {
      if (
        key === "userScripts_meta" ||
        key === "userScripts_chunked" ||
        key === "userScripts" ||
        key === "xyzw_enhancement_state_v1" ||
        key.startsWith("userScript_code_")
      ) {
        storage.removeItem(key);
        removedLegacyKeys += 1;
      }
    }
  }

  return {
    writableBefore,
    removedScopes,
    removedLegacyKeys,
    writableAfter: localStorageWritable(storage),
  };
}
