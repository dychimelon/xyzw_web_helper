/**
 * 赛事预约与赛事奖励领取（2026-12-19 收编上游 tasksEvents.js）
 *
 * 上游 commit fb2b08d「Add guarded batch event appointments and earned reward claims」
 * 把 #436 的赛事操作改成带保护的批量任务：
 *   - 逐个账号执行，连接归属校验（不误关别人的连接）、取消时释放连接槽位；
 *   - 领奖只对「进度已达标且未领取」的任务发 apex_taskclaim，
 *     服务端未确认结果时直接报错停止，绝不重发第二次（避免重复提交）。
 *
 * 本地适配（保持 11-26 的既有行为）：
 *   - 没有赛事房间时不抛红错，黄色提示「当前没有可预约的赛事」并跳过（completed）；
 *   - pkroom_appoint 返回 7300234 时按「当前没有可预约的场次或不在预约时间」黄色跳过。
 */
import { toRaw } from "vue";
import { ApexAction, runApexAction } from "@/utils/apexRateLimit";
import { runWithDailyTaskLock } from "@/utils/dailyTaskState";

// One progress counter can unlock several distinct milestones.
const milestones = [
  { confId: 1, type: 1, need: 1 },
  { confId: 2, type: 1, need: 2 },
  { confId: 3, type: 1, need: 4 },
  { confId: 4, type: 2, need: 50 },
  { confId: 5, type: 2, need: 100 },
  { confId: 6, type: 3, need: 1 },
  { confId: 7, type: 4, need: 1 },
];

async function appoint(send) {
  const result = await send("pkroom_getfightroominfo");
  const room = result?.roomInfo ?? result;
  if (!room?.roomId) {
    // 本地旧行为：查不到赛事房间直接跳过，不再发预约（避免无意义的业务错误）
    return {
      text: "当前没有可预约的赛事（查不到赛事房间），已跳过预约",
      type: "warning",
    };
  }
  try {
    await send("pkroom_appoint");
  } catch (error) {
    const raw = String(error.message || error);
    const text = raw.replace(/^服务器错误:\s*\d+\s*-\s*/, "");
    if (
      !/^(?:感谢您预约本场比赛(?:，开赛后可领取奖励)?|(?:本场比赛)?已经?预约)[。！!]?$/.test(
        text,
      )
    ) {
      if (/7300234/.test(raw)) {
        return {
          text: `预约被拒绝（${raw.replace(/^服务器错误:\s*/, "")}）：当前没有可预约的场次或不在预约时间`,
          type: "warning",
        };
      }
      throw error;
    }
  }
  return `已预约 ${room.roomName || room.roomId}`;
}

async function claim(send) {
  const request = (cmd, params) =>
    runApexAction(ApexAction.READ, () => send(cmd, params), { maxRetry: 0 });
  const response = await request("apex_getroleinfo");
  const info = response?.apexRoleInfo;
  if (!info?.taskProgress) throw new Error("未获取到赛事任务进度");
  let count = 0;
  for (const { confId, type, need } of milestones) {
    const progress = Number(info.taskProgress[type]);
    if (
      info.taskClaimedMap?.[confId] ||
      !Number.isFinite(progress) ||
      progress < need
    )
      continue;
    const receipt = await request("apex_taskclaim", { confId });
    if (
      !receipt?.reward?.length &&
      !receipt?.apexRoleInfo?.taskClaimedMap?.[confId]
    )
      throw new Error(`任务 ${confId} 领奖结果未确认`);
    count++;
  }
  return count ? `已领取 ${count} 项赛事奖励` : "暂无可领取的赛事奖励";
}

export function createEventTasks(deps) {
  const {
    selectedTokens,
    tokens,
    tokenStatus,
    isRunning,
    shouldStop,
    waitForConnectionSlot,
    releaseConnectionSlot,
    tokenStore,
    addLog,
    message,
  } = deps;
  async function run(label, action) {
    if (isRunning.value || !selectedTokens.value.length) return;
    const ids = [...new Set(selectedTokens.value)];
    isRunning.value = true;
    shouldStop.value = false;
    const status = tokenStatus.value;
    for (const id of ids) status[id] = "waiting";
    try {
      for (const id of ids) {
        if (shouldStop.value) {
          status[id] = "stopped";
          continue;
        }
        const token = tokens.value.find((t) => t.id === id);
        const log = (text, type) =>
          addLog({
            time: new Date().toLocaleTimeString(),
            message: `${token?.name || "已删除账号"} · ${text}`,
            type,
          });
        status[id] = "running";
        try {
          if (!token) throw new Error("账号已移除");
          const result = await runWithDailyTaskLock(id, async () => {
            let connection = tokenStore.wsConnections[id];
            let owned = false;
            let slot = false;
            const check = () => {
              if (shouldStop.value) throw new Error("已停止");
              if (!tokens.value.some((t) => t.id === id))
                throw new Error("账号已移除");
            };
            try {
              check();
              if (
                !connection ||
                ["disconnected", "error"].includes(connection.status)
              ) {
                await waitForConnectionSlot();
                slot = true;
                check();
                if (tokenStore.wsConnections[id] !== connection)
                  throw new Error("连接已变更");
                const client = await tokenStore.createWebSocketConnection(
                  id,
                  token.token,
                  token.wsUrl,
                  connection ?? null,
                );
                connection = tokenStore.wsConnections[id];
                if (
                  !client ||
                  !connection ||
                  toRaw(connection.client) !== client
                )
                  throw new Error("未能建立连接");
                owned = true;
              }
              const started = Date.now();
              while (!connection.authenticated) {
                check();
                if (
                  tokenStore.wsConnections[id] !== connection ||
                  !["connecting", "connected"].includes(connection.status) ||
                  Date.now() - started >= 21000
                )
                  throw new Error("登录未完成");
                await new Promise((resolve) => setTimeout(resolve, 100));
              }
              const send = async (cmd, params = {}) => {
                const verify = () => {
                  check();
                  if (
                    tokenStore.wsConnections[id] !== connection ||
                    connection.status !== "connected" ||
                    !connection.authenticated
                  )
                    throw new Error("连接已变更");
                };
                verify();
                const response = await tokenStore.sendMessageWithPromise(
                  id,
                  cmd,
                  params,
                  10000,
                );
                verify();
                return response;
              };
              return await action(send);
            } finally {
              try {
                if (owned && connection === tokenStore.wsConnections[id])
                  await tokenStore.closeWebSocketConnection(id, connection);
              } finally {
                if (slot) releaseConnectionSlot();
              }
            }
          });
          status[id] = "completed";
          if (typeof result === "string") log(result, "success");
          else log(result?.text || label, result?.type || "success");
        } catch (error) {
          status[id] = shouldStop.value ? "stopped" : "failed";
          log(error.message || label, shouldStop.value ? "warning" : "error");
        }
      }
    } finally {
      isRunning.value = false;
    }
    const completed = ids.filter((id) => status[id] === "completed").length;
    const summary = `${label}完成 ${completed}/${ids.length} 个账号`;
    if (completed === ids.length) message.success(summary);
    else message.warning(summary);
  }
  return {
    batchAppointPkRoom: () => run("赛事预约", appoint),
    batchApexClaimTasks: () => run("赛事领奖", claim),
  };
}
