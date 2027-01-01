import assert from "node:assert/strict";
import { test } from "node:test";

import { createCommandPacer } from "../src/utils/batch/commandPacer.js";
import { loadModule } from "./helpers/loadModule.js";

test("command pacer serializes concurrent callers with a minimum gap", async () => {
  const waitForTurn = createCommandPacer(50);
  const starts = [];

  await Promise.all(
    [1, 2, 3].map(() =>
      waitForTurn().then(() => {
        starts.push(Date.now());
      }),
    ),
  );

  assert.equal(starts.length, 3);
  assert.ok(starts[1] - starts[0] >= 40);
  assert.ok(starts[2] - starts[1] >= 40);
});

test("command pacer ignores negative and invalid intervals", async () => {
  const now = 10;
  const sleep = async () => {
    throw new Error("should not sleep");
  };
  const waitForTurn = createCommandPacer(-5, { now: () => now, sleep });
  await waitForTurn();
  await waitForTurn();
  assert.equal(now, 10);

  const invalid = createCommandPacer("bad", { now: () => now, sleep });
  await invalid();
  assert.equal(now, 10);
});

test("batch recruit caps account concurrency even when maxActive is higher", async () => {
  const mod = await loadModule(
    new URL("../src/utils/batch/tasksItem.js", import.meta.url),
    {
      "@/utils/HeroList": { HERO_DICT: {} },
      "@/utils/PeachTaskIds": { PEACH_TASKS: [] },
      "./commandPacer.js": { createCommandPacer },
    },
  );

  const tokenIds = ["a", "b", "c", "d"];
  const tokens = {
    value: tokenIds.map((id) => ({ id, name: `账号${id}` })),
  };
  const selectedTokens = { value: [...tokenIds] };
  const tokenStatus = { value: {} };
  const isRunning = { value: false };
  const shouldStop = { value: false };
  const currentRunningTokenId = { value: null };
  const connectionQueue = { active: 0 };
  let activeConnections = 0;
  let maxActiveConnections = 0;
  let releasedSlots = 0;
  let closedConnections = 0;
  const recruitCalls = [];
  const recruitTimes = [];

  const { batchRecruit } = mod.createTasksItem({
    selectedTokens,
    tokens,
    tokenStatus,
    isRunning,
    shouldStop,
    connectionQueue,
    batchSettings: { maxActive: 11, recruitCount: 40 },
    helperSettings: { count: 40 },
    delayConfig: { command: 15, action: 0 },
    addLog: () => {},
    message: { success() {}, info() {}, warning() {}, error() {} },
    currentRunningTokenId,
    async ensureConnection(tokenId, maxRetries, onOwned) {
      activeConnections += 1;
      connectionQueue.active += 1;
      maxActiveConnections = Math.max(maxActiveConnections, activeConnections);
      await new Promise((resolve) => setTimeout(resolve, 2));
      activeConnections -= 1;
      onOwned?.(true);
      return true;
    },
    releaseConnectionSlot() {
      releasedSlots += 1;
      connectionQueue.active = Math.max(0, connectionQueue.active - 1);
    },
    tokenStore: {
      async sendMessageWithPromise(tokenId, cmd) {
        if (cmd === "hero_recruit") {
          recruitCalls.push(tokenId);
          recruitTimes.push(Date.now());
        }
        return {};
      },
      async sendMessage() {},
      closeWebSocketConnection() {
        closedConnections += 1;
      },
    },
  });

  await batchRecruit();

  assert.equal(maxActiveConnections, 2);
  assert.equal(recruitCalls.length, 16);
  for (let index = 1; index < recruitTimes.length; index += 1) {
    assert.ok(recruitTimes[index] - recruitTimes[index - 1] >= 10);
  }
  assert.equal(releasedSlots, 4);
  assert.equal(closedConnections, 4);
  assert.equal(isRunning.value, false);
  assert.deepEqual(tokenStatus.value, {
    a: "completed",
    b: "completed",
    c: "completed",
    d: "completed",
  });
});
