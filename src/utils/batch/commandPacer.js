/**
 * 跨账号命令节流器。
 *
 * 批量任务里每个账号的循环各自等待延迟，账号之间仍可能在同一时刻一起发命令。
 * 用这个节流器把多个账号的命令依次放行，并保证相邻两次开始发送至少间隔 intervalMs。
 *
 * @param {number} intervalMs 相邻命令的最小间隔（毫秒）。
 * @param {{ now?: () => number, sleep?: (ms: number) => Promise<void> }} [options] 测试钩子。
 * @returns {() => Promise<void>} 取得下一个发送时机的函数。
 */
export function createCommandPacer(intervalMs, options = {}) {
  const parsed = Number(intervalMs);
  const gap = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  const now = options.now || (() => Date.now());
  const sleep =
    options.sleep ||
    ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  let tail = Promise.resolve();
  let nextAvailableAt = 0;

  return function waitForCommandTurn() {
    let release;
    const previous = tail;
    tail = new Promise((resolve) => {
      release = resolve;
    });

    return previous.then(async () => {
      try {
        const waitMs = Math.max(0, nextAvailableAt - now());
        if (waitMs > 0) await sleep(waitMs);
        nextAvailableAt = now() + gap;
      } finally {
        release();
      }
    });
  };
}
