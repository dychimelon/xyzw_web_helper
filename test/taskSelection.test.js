import assert from "node:assert/strict";
import test from "node:test";
import {
  createScopedTaskExecutor,
  createSelectionBoundTasks,
  snapshotTokenSelection,
} from "../src/utils/batch/taskSelection.js";

test("snapshotTokenSelection isolates the captured account list", () => {
  const live = ["small-1", "small-2"];
  const snapshot = snapshotTokenSelection(live);

  live.push("big-1");
  live[0] = "big-0";

  assert.deepEqual(snapshot.value, ["small-1", "small-2"]);
});

test("a scoped executor keeps its account snapshot across subtasks", async () => {
  const calls = [];
  const live = ["small-1", "small-2"];
  const executor = createScopedTaskExecutor(
    (selection) => ({
      async sign() {
        await Promise.resolve();
        calls.push(["sign", [...selection.value]]);
      },
      pet() {
        calls.push(["pet", [...selection.value]]);
      },
    }),
    live,
  );

  live.splice(0, live.length, "big-1", "big-2");
  await executor.run("sign");
  await executor.run("pet");

  assert.deepEqual(calls, [
    ["sign", ["small-1", "small-2"]],
    ["pet", ["small-1", "small-2"]],
  ]);
  assert.deepEqual(executor.selection.value, ["small-1", "small-2"]);
  assert.throws(() => executor.run("missing"), /Unknown batch task/);
});

test("a UI task freezes the live selection when the task starts", async () => {
  const calls = [];
  const live = ["small-1", "small-2"];
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const tasks = createSelectionBoundTasks(
    ["pet"],
    (selection) => ({
      async pet() {
        calls.push(["before", [...selection.value]]);
        await gate;
        calls.push(["after", [...selection.value]]);
        return selection.value;
      },
    }),
    () => live,
  );

  const pending = tasks.pet();
  live.splice(0, live.length, "big-1", "big-2");
  release();

  assert.deepEqual(await pending, ["small-1", "small-2"]);
  assert.deepEqual(calls, [
    ["before", ["small-1", "small-2"]],
    ["after", ["small-1", "small-2"]],
  ]);
});
