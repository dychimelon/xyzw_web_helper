/**
 * 批量任务的账号选择隔离。
 *
 * 页面上的 selectedTokens 是用户随时可改的实时选择。一次已经开始的任务必须只使用
 * 启动时的账号快照，否则中途勾选/取消账号会让后续步骤临时换号。
 */

/**
 * 把账号 ID 复制成独立的、兼容 Vue ref 的只读快照载体。
 * @param {Iterable<string>} tokenIds 任务启动时选中的账号 ID。
 * @returns {{ value: string[] }} 与页面选择隔离的固定账号列表。
 */
export function snapshotTokenSelection(tokenIds) {
  return { value: [...tokenIds] };
}

/**
 * 创建绑定到同一份账号快照的任务执行器。
 * @param {(selection: { value: string[] }) => Record<string, Function>} buildTasks 按账号快照构建任务函数集合。
 * @param {Iterable<string>} tokenIds 本次执行固定的账号 ID。
 * @returns {{ selection: { value: string[] }, run: (taskName: string, ...args: unknown[]) => unknown }} 任务执行器。
 */
export function createScopedTaskExecutor(buildTasks, tokenIds) {
  const selection = snapshotTokenSelection(tokenIds);
  const tasks = buildTasks(selection);
  return {
    selection,
    run(taskName, ...args) {
      const task = tasks[taskName];
      if (typeof task !== "function") {
        throw new TypeError(`Unknown batch task: ${String(taskName)}`);
      }
      return task(...args);
    },
  };
}

/**
 * 为页面按钮创建任务函数；每次点击时才复制当前选择，运行期间不再读取页面选择。
 * @param {readonly string[]} taskNames 可调用的任务名。
 * @param {(selection: { value: string[] }) => Record<string, Function>} buildTasks 按账号快照构建任务函数集合。
 * @param {() => Iterable<string>} getTokenIds 读取页面当前账号选择。
 * @returns {Record<string, Function>} 点击时自动生成独立账号快照的任务函数。
 */
export function createSelectionBoundTasks(taskNames, buildTasks, getTokenIds) {
  return Object.fromEntries(
    taskNames.map((taskName) => [
      taskName,
      (...args) => {
        const executor = createScopedTaskExecutor(buildTasks, getTokenIds());
        return executor.run(taskName, ...args);
      },
    ]),
  );
}
