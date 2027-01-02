import assert from "node:assert/strict";
import test from "node:test";
import {
  batchTaskLogs,
  buildBatchLogFileName,
  formatBatchLogsAsText,
} from "../src/utils/batch/batchTaskLogs.js";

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

test("formatBatchLogsAsText keeps chronological order and readable fields", () => {
  const text = formatBatchLogsAsText([
    { time: "12:30:21", message: "领取成功" },
    { time: "12:30:22", message: "连接已关闭" },
  ]);

  assert.equal(text, "12:30:21 领取成功\n12:30:22 连接已关闭");
  assert.equal(formatBatchLogsAsText(), "");
  assert.equal(
    formatBatchLogsAsText([{ message: "缺少时间" }, { time: "12:00:00" }]),
    " 缺少时间\n12:00:00 ",
  );
});

test("buildBatchLogFileName uses a local timestamp and txt extension", () => {
  const date = new Date(2027, 0, 2, 9, 5, 7);
  assert.equal(
    buildBatchLogFileName(date),
    "xyzw-batch-logs-20270102-090507.txt",
  );
});
