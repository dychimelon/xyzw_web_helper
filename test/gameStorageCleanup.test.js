import assert from "node:assert/strict";
import test from "node:test";
import {
  ensureGameStorageHealthy,
  localStorageWritable,
  purgeStaleGameScopes,
} from "../src/utils/gameStorageCleanup.js";

function makeStorage(entries = {}, { capacity = Infinity } = {}) {
  const map = new Map(Object.entries(entries));
  const used = () =>
    [...map.entries()].reduce(
      (total, [key, value]) => total + key.length + String(value).length,
      0,
    );
  const api = {
    get length() {
      return map.size;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      const previous = map.has(key) ? key.length + map.get(key).length : 0;
      if (used() - previous + key.length + String(value).length > capacity) {
        const error = new Error("quota");
        error.name = "QuotaExceededError";
        throw error;
      }
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    keys: () => [...map.keys()],
  };
  return api;
}

test("stale game scopes are removed but leased and explicit scopes are kept", () => {
  const now = 1_000_000_000;
  const stale = `mg-${"a".repeat(32)}`;
  const fresh = `mg-${"b".repeat(32)}`;
  const pinned = `mg-${"c".repeat(32)}`;
  const storage = makeStorage({
    gameTokens: "[{}]",
    [`multi-game:${stale}:current_bin_id`]: "1",
    [`multi-game:${stale}:bin_data_1`]: "abcd",
    [`multi-game:${fresh}:current_bin_id`]: "2",
    [`multi-game:${fresh}:__qqwj_lease`]: String(now - 1000),
    [`multi-game:${pinned}:current_bin_id`]: "3",
  });

  const removed = purgeStaleGameScopes(storage, {
    now,
    keepScopes: [pinned],
  });
  assert.equal(removed, 2);
  assert.deepEqual(storage.keys().sort(), [
    "gameTokens",
    `multi-game:${fresh}:__qqwj_lease`,
    `multi-game:${fresh}:current_bin_id`,
    `multi-game:${pinned}:current_bin_id`,
  ]);
});

test("expired leases are removed while fresh leases survive", () => {
  const now = 10_000_000;
  const oldLease = `mg-${"d".repeat(32)}`;
  const freshLease = `mg-${"e".repeat(32)}`;
  const storage = makeStorage({
    [`multi-game:${oldLease}:x`]: "1",
    [`multi-game:${oldLease}:__qqwj_lease`]: String(now - 20 * 60_000),
    [`multi-game:${freshLease}:x`]: "1",
    [`multi-game:${freshLease}:__qqwj_lease`]: String(now - 60_000),
  });
  assert.equal(purgeStaleGameScopes(storage, { now }), 2);
  assert.deepEqual(storage.keys().sort(), [
    `multi-game:${freshLease}:__qqwj_lease`,
    `multi-game:${freshLease}:x`,
  ]);
});

test("storage health check reports writable storage and removes legacy script cache when full", () => {
  const writable = makeStorage({});
  assert.equal(localStorageWritable(writable), true);
  assert.deepEqual(ensureGameStorageHealthy(writable), {
    writableBefore: true,
    removedScopes: 0,
    removedLegacyKeys: 0,
    writableAfter: true,
  });

  const scope = `mg-${"f".repeat(32)}`;
  const full = makeStorage(
    {
      gameTokens: "[]",
      [`multi-game:${scope}:bin_data_1`]: "abcd",
      userScripts: "huge",
      userScript_code_x: "huge",
    },
    { capacity: 60 },
  );
  assert.equal(localStorageWritable(full), false);
  const result = ensureGameStorageHealthy(full);
  assert.equal(result.writableBefore, false);
  assert.equal(result.removedScopes, 1);
  assert.equal(result.removedLegacyKeys, 2);
  assert.equal(result.writableAfter, true);
  assert.deepEqual(full.keys(), ["gameTokens"]);
});
