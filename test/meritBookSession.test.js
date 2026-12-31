import assert from "node:assert/strict";
import test from "node:test";
import {
  ensureAccountConnected,
  sendMeritCommand,
  withMeritConnection,
} from "../src/utils/meritBookSession.js";

function fixture(initialStatus = "disconnected") {
  const statuses = new Map([["t1", initialStatus]]);
  const calls = [];
  const store = {
    getWebSocketStatus: (id) => statuses.get(id) ?? "disconnected",
    createWebSocketConnection: async () => {
      calls.push(["create"]);
      statuses.set("t1", "connected");
      return {};
    },
    closeWebSocketConnection: () => {
      calls.push(["close"]);
      statuses.set("t1", "disconnected");
    },
    sendMessageWithPromise: async (id, cmd, params, timeout) => {
      calls.push(["send", id, cmd, params, timeout]);
      return { ok: true };
    },
  };
  return { store, statuses, calls };
}

const token = { id: "t1", name: "队长", token: "fixture", wsUrl: null };

test("an already connected account is reused without opening another socket", async () => {
  const f = fixture("connected");
  await ensureAccountConnected(f.store, token);
  assert.deepEqual(f.calls, []);
});

test("a manual command connects only when invoked and then sends once", async () => {
  const f = fixture();
  const result = await sendMeritCommand(
    f.store,
    token,
    "matchteam_lock",
    { teamId: "N1", lockIds: [10] },
    { timeoutMs: 1234 },
  );
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(f.calls, [
    ["create"],
    ["send", "t1", "matchteam_lock", { teamId: "N1", lockIds: [10] }, 1234],
  ]);
});

test("connection errors fail before a command is sent", async () => {
  const f = fixture();
  f.store.createWebSocketConnection = async () => {
    f.statuses.set("t1", "error");
    return null;
  };
  await assert.rejects(
    sendMeritCommand(f.store, token, "matchteam_lock"),
    /创建连接失败|连接失败/,
  );
  assert.equal(f.calls.length, 0);
});

test("a missing token is rejected before touching the store", async () => {
  const f = fixture();
  await assert.rejects(
    ensureAccountConnected(f.store, { id: "t1", token: "" }),
    /账号或 Token 缺失/,
  );
  assert.equal(f.calls.length, 0);
});

test("read-only batches close only connections they opened themselves", async () => {
  const opened = fixture();
  assert.equal(
    await withMeritConnection(opened.store, token, async () => "result"),
    "result",
  );
  assert.deepEqual(opened.calls, [["create"], ["close"]]);

  const reused = fixture("connected");
  assert.equal(
    await withMeritConnection(reused.store, token, async () => "result"),
    "result",
  );
  assert.deepEqual(reused.calls, []);
});
