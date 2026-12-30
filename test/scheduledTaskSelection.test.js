import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { createScopedTaskExecutor } from "../src/utils/batch/taskSelection.js";

const component = await readFile(
  new URL("../src/views/BatchDailyTasks.vue", import.meta.url),
  "utf8",
);
const script = component.match(/<script setup[^>]*>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, "BatchDailyTasks must contain a setup script");
const source = ts.createSourceFile(
  "BatchDailyTasks.js",
  script,
  ts.ScriptTarget.Latest,
  true,
);
const executeDeclaration = source.statements.find(
  (statement) =>
    ts.isVariableStatement(statement) &&
    statement.declarationList.declarations.some(
      (declaration) =>
        declaration.name.getText(source) === "executeScheduledTask",
    ),
);
assert.ok(executeDeclaration, "executeScheduledTask declaration must exist");

test("a scheduled task keeps its own accounts while the page selection changes", async () => {
  const logs = [];
  const calls = [];
  const small = ["small-1", "small-2", "small-3"];
  const big = ["big-1", "big-2"];
  const selectedTokens = { value: [...small] };
  const tokens = {
    value: [...small, ...big].map((id) => ({ id, name: id })),
  };
  const context = {
    addLog: (entry) => logs.push(entry),
    verifyTaskDependencies: async (task, tokenIds) => {
      assert.deepEqual([...tokenIds], small);
      return true;
    },
    tokens,
    selectedTokens,
    availableTasks: [
      { value: "batchclubsign", label: "俱乐部签到" },
      { value: "batchCampChallengePet", label: "营地挑战宠物" },
      { value: "startBatch", label: "日常任务" },
    ],
    ismengjingActivityOpen: { value: true },
    isarenaActivityOpen: { value: true },
    isWeirdTowerActivityOpen: { value: true },
    shouldStop: { value: false },
    createScopedTaskExecutor,
    createTaskDeps: (selection) => ({ selectedTokens: selection }),
    createTaskModules: (getDependencies) => {
      const selection = getDependencies().selectedTokens;
      return {
        async batchclubsign() {
          calls.push(["batchclubsign", [...selection.value]]);
          selectedTokens.value = [...big];
          await Promise.resolve();
        },
        batchCampChallengePet() {
          calls.push(["batchCampChallengePet", [...selection.value]]);
        },
      };
    },
    runDailyBatch: async (selection) => {
      calls.push(["startBatch", [...selection.value]]);
    },
    getScheduledTask: (taskName) => () => taskName,
  };
  vm.createContext(context);
  vm.runInContext(
    `${executeDeclaration.getText(source)}\nglobalThis.runScheduledTask = executeScheduledTask;`,
    context,
  );

  const task = {
    id: "task-small",
    name: "小号任务",
    enabled: true,
    selectedTokens: [...small],
    selectedTasks: ["batchclubsign", "batchCampChallengePet", "startBatch"],
  };
  await context.runScheduledTask(task);

  assert.deepEqual(calls, [
    ["batchclubsign", small],
    ["batchCampChallengePet", small],
    ["startBatch", small],
  ]);
  assert.deepEqual(selectedTokens.value, big);
  assert.equal(task.connectedTokens, undefined);
  assert.ok(
    logs.some((entry) => entry.message === "执行任务: 营地挑战宠物"),
    "the scheduled task should still run its configured pet action",
  );
});
