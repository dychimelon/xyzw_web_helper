/**
 * 功德簿页面的连接辅助。
 * 进入页面自动读取或点击读取按钮时使用只读连接；只有用户点击写入按钮才会调用
 * sendMeritCommand 发送修改游戏状态的命令。
 */

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 确保账号已有可用的 WebSocket 连接。
 * @param {object} tokenStore Token store。
 * @param {{ id: string, name?: string, token: string, wsUrl?: string|null }} token 账号。
 * @param {{ timeoutMs?: number, pollMs?: number, sleep?: (ms: number) => Promise<void> }} [options] 等待参数。
 * @returns {Promise<void>} 连接失败时抛错。
 */
export async function ensureAccountConnected(
  tokenStore,
  token,
  { timeoutMs = 20000, pollMs = 250, sleep = defaultSleep } = {},
) {
  if (!token?.id || !token?.token) {
    throw new Error("账号或 Token 缺失，无法连接");
  }
  const statusOf = () => tokenStore.getWebSocketStatus(token.id);
  if (statusOf() === "connected") return;

  const created = await tokenStore.createWebSocketConnection(
    token.id,
    token.token,
    token.wsUrl ?? null,
  );
  if (statusOf() === "connected") return;
  if (!created && statusOf() !== "connecting") {
    throw new Error("创建连接失败，请检查 Token 或是否被其他标签页占用");
  }

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const status = statusOf();
    if (status === "connected") return;
    if (status === "error") {
      throw new Error("账号连接失败，请到 Token 管理检查 Token 是否有效");
    }
    await sleep(pollMs);
  }
  throw new Error("连接超时，请稍后重试");
}

/**
 * 用指定账号发送一次游戏协议命令。
 * @param {object} tokenStore Token store。
 * @param {{ id: string, name?: string, token: string, wsUrl?: string|null }} token 账号。
 * @param {string} cmd 已注册协议命令。
 * @param {object} [params] 请求参数。
 * @param {{ timeoutMs?: number, connectTimeoutMs?: number, pollMs?: number, sleep?: Function }} [options] 选项。
 * @returns {Promise<unknown>} 协议回执。
 */
export async function sendMeritCommand(
  tokenStore,
  token,
  cmd,
  params = {},
  {
    timeoutMs = 12000,
    connectTimeoutMs = 20000,
    pollMs = 250,
    sleep = defaultSleep,
  } = {},
) {
  await ensureAccountConnected(tokenStore, token, {
    timeoutMs: connectTimeoutMs,
    pollMs,
    sleep,
  });
  return tokenStore.sendMessageWithPromise(token.id, cmd, params, timeoutMs);
}

/**
 * 在连接可用时执行一组只读协议请求，并在连接原本未建立时于结束后关闭。
 * 只用于自动读取，不会发送写入游戏状态的命令。
 * @param {object} tokenStore Token store。
 * @param {{ id: string, name?: string, token: string, wsUrl?: string|null }} token 账号。
 * @param {() => Promise<unknown>} run 连接上的只读操作。
 * @param {{ timeoutMs?: number, pollMs?: number, sleep?: Function }} [options] 连接选项。
 * @returns {Promise<unknown>} run 的返回结果。
 */
export async function withMeritConnection(
  tokenStore,
  token,
  run,
  { timeoutMs = 20000, pollMs = 250, sleep = defaultSleep } = {},
) {
  if (typeof run !== "function") throw new TypeError("run must be a function");
  const before = tokenStore.getWebSocketStatus(token.id);
  const closeAfter = before !== "connected" && before !== "connecting";
  await ensureAccountConnected(tokenStore, token, {
    timeoutMs,
    pollMs,
    sleep,
  });
  try {
    return await run();
  } finally {
    if (closeAfter) {
      const closing = tokenStore.closeWebSocketConnection(token.id);
      if (closing && typeof closing.then === "function") await closing;
    }
  }
}
