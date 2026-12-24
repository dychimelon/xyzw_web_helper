import assert from "node:assert/strict";
import test from "node:test";
import { batchTaskLogs } from "../src/utils/batch/batchTaskLogs.js";

test("batch task logs are a module-level ref shared across component mounts", () => {
  batchTaskLogs.value = [];
  const firstMount = batchTaskLogs;
  firstMount.value.push({
    time: "10:05:00",
    message: "test log",
    type: "info",
  });

  const secondMount = batchTaskLogs;
  assert.equal(secondMount, firstMount);
  assert.equal(secondMount.value.length, 1);
  assert.equal(secondMount.value[0].message, "test log");

  batchTaskLogs.value = [];
  assert.equal(secondMount.value.length, 0);
});
