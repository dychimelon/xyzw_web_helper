<template>
  <div class="merit-book-page">
    <div class="page-header">
      <div>
        <h2>功德簿 · 星级挑战</h2>
        <p class="subtitle">
          房间、成员和星级通过游戏协议自动读取；只有你点击“录入 / 准备 /
          设为队长 / 踢出 /
          解散房间”时，才会发送修改游戏状态的指令。不会自动写入。
        </p>
      </div>
      <div class="week-nav">
        <n-button
          size="small"
          :disabled="!!busyKey || scanning"
          @click="changeWeek(-1)"
        >
          上一周
        </n-button>
        <n-button
          size="small"
          :disabled="!!busyKey || scanning || weekOffset === 0"
          @click="goCurrentWeek"
        >
          本周
        </n-button>
        <n-button
          size="small"
          :disabled="!!busyKey || scanning"
          @click="changeWeek(1)"
        >
          下一周
        </n-button>
      </div>
    </div>

    <n-card class="week-card" size="small">
      <div class="week-summary">
        <div class="week-title">
          <span>周期 {{ weekInfo.label }}</span>
          <n-tag size="small" :bordered="false"
            >周代号 {{ weekInfo.key }}</n-tag
          >
        </div>
        <div class="summary-stats">
          <span
            >房间 <strong>{{ board.rooms.length }}</strong></span
          >
          <span>
            已识别账号 <strong>{{ assignedCount }}</strong> /
            {{ tokens.length }}
          </span>
          <span v-if="enteredCount > 0">
            本周已录入 <strong>{{ enteredCount }}</strong>
          </span>
          <span v-if="lastScanAt">最近读取 {{ formatTime(lastScanAt) }}</span>
        </div>
      </div>
      <div class="scan-row">
        <n-button
          size="small"
          type="primary"
          :loading="scanning && scanScope === 'current'"
          :disabled="scanning || !!busyKey || !currentToken"
          @click="scanSelectedAccount"
        >
          读取当前账号
        </n-button>
        <n-button
          size="small"
          :loading="scanning && scanScope === 'all'"
          :disabled="scanning || !!busyKey || tokens.length === 0"
          @click="scanAllAccounts"
        >
          读取全部账号
        </n-button>
        <n-button
          v-if="scanning"
          size="small"
          type="error"
          secondary
          @click="stopScan"
        >
          停止读取
        </n-button>
        <span class="scan-status" v-if="scanning">
          正在读取 {{ scanProgress.done }}/{{ scanProgress.total }}
          <template v-if="scanProgress.current">
            · {{ scanProgress.current }}
          </template>
        </span>
        <span class="hint" v-else>
          当前顶部账号：{{
            currentToken?.name || "未选择"
          }}。进页面会自动读取该账号；全部账号需要点“读取全部账号”。
        </span>
      </div>
    </n-card>

    <div class="section-heading">
      <div>
        <h3>未加入已读取房间的账号</h3>
        <span class="hint">
          这里是当前 Token
          列表里、未被本周已读取房间包含的账号，只做展示，不会改动游戏房间。
        </span>
      </div>
    </div>
    <n-card class="panel-card" size="small">
      <div v-if="tokens.length === 0" class="empty-text">
        还没有账号，请先到 Token 管理导入。
      </div>
      <div v-else-if="unassignedTokens.length === 0" class="empty-text">
        当前 Token 列表中的账号都已出现在已读取房间中。
      </div>
      <div v-else class="unassigned-grid">
        <div
          v-for="token in unassignedTokens"
          :key="token.id"
          class="unassigned-item"
        >
          <strong :title="token.name">{{ token.name }}</strong>
          <span class="star-readonly">★ {{ starText(token.id) }}</span>
        </div>
      </div>
    </n-card>

    <div class="section-heading room-section-heading">
      <div>
        <h3>房间与成员</h3>
        <span class="hint">
          房间号、成员、队长、准备和录入状态都来自协议读取；“刷新”只会重新读取当前房间。
        </span>
      </div>
    </div>

    <div v-if="board.rooms.length === 0" class="empty-board">
      <div class="empty-title">尚未读取到房间</div>
      <div class="empty-subtitle">
        顶部选了账号后会自动读取该账号所在房间；要一次读取所有账号所在房间，请点“读取全部账号”。
      </div>
    </div>

    <div v-else class="rooms-grid">
      <n-card
        v-for="room in board.rooms"
        :key="room.id"
        class="room-card"
        size="small"
      >
        <template #header>
          <div class="room-header">
            <div class="room-heading-main">
              <strong class="room-name">{{ roomTitle(room) }}</strong>
              <n-tag v-if="room.teamId" size="small" :bordered="false">
                {{ room.teamId }}
              </n-tag>
              <n-tag
                v-if="room.teamCfgId != null"
                size="small"
                :bordered="false"
              >
                类型 {{ room.teamCfgId }}
              </n-tag>
              <span class="room-stars">★ {{ roomStarText(room) }}</span>
            </div>
            <div class="room-actions">
              <n-button
                size="tiny"
                type="info"
                secondary
                :loading="busyKey === `refresh:${room.id}`"
                :disabled="scanning || !!busyKey || !canReadRoom(room)"
                @click="refreshRoom(room)"
              >
                刷新
              </n-button>
              <n-button
                size="tiny"
                type="error"
                secondary
                :loading="busyKey === `dismiss:${room.id}`"
                :disabled="scanning || !!busyKey || !canOperateRoom(room)"
                @click="dismissRoom(room)"
              >
                解散游戏房间
              </n-button>
            </div>
          </div>
        </template>

        <div class="room-meta">
          <span>
            队长：
            <strong :class="{ 'missing-text': !room.leaderTokenId }">
              {{ roomLeaderLabel(room) }}
            </strong>
          </span>
          <template v-if="room.remote">
            <span>游戏内 {{ room.remote.members.length }} 人</span>
            <span>已准备 {{ remotePreparedCount(room) }} 人</span>
            <span>读取于 {{ formatTime(room.remote.fetchedAt) }}</span>
          </template>
          <span v-if="!room.leaderTokenId" class="warning-inline">
            游戏队长不在当前 Token 列表里，不能从这个页面录入、踢人或移交队长。
          </span>
        </div>

        <div v-if="room.memberTokenIds.length === 0" class="empty-text small">
          本工具没有这个房间成员的可用 Token。可先点“读取全部账号”，或在 Token
          管理补充对应账号。
        </div>
        <div v-else class="member-list">
          <div
            v-for="tokenId in room.memberTokenIds"
            :key="tokenId"
            class="member-row"
          >
            <div class="member-main">
              <div class="member-title">
                <strong :title="tokenName(tokenId)">{{
                  tokenName(tokenId)
                }}</strong>
                <n-tag
                  v-if="isGameLeader(room, tokenId)"
                  size="tiny"
                  type="warning"
                >
                  队长
                </n-tag>
                <n-tag
                  v-if="isEntered(room, tokenId)"
                  size="tiny"
                  type="success"
                >
                  已录入
                </n-tag>
                <n-tag v-else size="tiny" :bordered="false">未录入</n-tag>
                <n-tag v-if="isPrepared(room, tokenId)" size="tiny" type="info">
                  已准备
                </n-tag>
                <n-tag v-else size="tiny" :bordered="false">未准备</n-tag>
              </div>
              <div class="member-meta">
                <span>★ {{ starText(tokenId) }}</span>
                <span v-if="remoteMemberFor(room, tokenId)">
                  战力 {{ formatPower(remoteMemberFor(room, tokenId).power) }}
                </span>
                <span v-if="remoteMemberFor(room, tokenId)">
                  游戏内{{
                    remoteMemberFor(room, tokenId).prepared
                      ? "已准备"
                      : "未准备"
                  }}
                </span>
              </div>
            </div>
            <div class="member-actions">
              <n-button
                size="tiny"
                type="primary"
                :loading="busyKey === `enter:${room.id}:${tokenId}`"
                :disabled="scanning || !!busyKey || !canEnter(room, tokenId)"
                @click="enterMember(room, tokenId)"
              >
                录入
              </n-button>
              <n-button
                size="tiny"
                type="info"
                secondary
                :loading="busyKey === `prepare:${room.id}:${tokenId}`"
                :disabled="scanning || !!busyKey || !canPrepare(room, tokenId)"
                @click="prepareMember(room, tokenId)"
              >
                准备
              </n-button>
              <n-button
                v-if="!isGameLeader(room, tokenId)"
                size="tiny"
                secondary
                :loading="busyKey === `leader:${room.id}:${tokenId}`"
                :disabled="
                  scanning || !!busyKey || !canSetLeader(room, tokenId)
                "
                @click="setGameLeader(room, tokenId)"
              >
                设为队长
              </n-button>
              <n-button
                size="tiny"
                type="error"
                secondary
                :loading="busyKey === `kick:${room.id}:${tokenId}`"
                :disabled="scanning || !!busyKey || !canKick(room, tokenId)"
                @click="kickMember(room, tokenId)"
              >
                踢出
              </n-button>
            </div>
          </div>
        </div>

        <div v-if="remoteOnlyMembers(room).length > 0" class="remote-extra">
          <div class="remote-extra-title">
            游戏房间内其他成员（未匹配到本工具 Token）
          </div>
          <div
            v-for="member in remoteOnlyMembers(room)"
            :key="member.roleId"
            class="remote-only-row"
          >
            <span class="remote-name">{{ member.name || member.roleId }}</span>
            <span class="remote-id">roleId {{ member.roleId }}</span>
            <span>战力 {{ formatPower(member.power) }}</span>
            <span>★ 未读取</span>
            <n-tag size="tiny" :type="member.prepared ? 'success' : 'default'">
              {{ member.prepared ? "已准备" : "未准备" }}
            </n-tag>
            <n-tag size="tiny" :type="member.locked ? 'success' : 'default'">
              {{ member.locked ? "已录入" : "未录入" }}
            </n-tag>
            <n-button
              size="tiny"
              type="primary"
              :loading="busyKey === `enter:${room.id}:${member.roleId}`"
              :disabled="scanning || !!busyKey || !canEnterRemote(room, member)"
              @click="enterRemoteMember(room, member)"
            >
              录入
            </n-button>
          </div>
        </div>
      </n-card>
    </div>

    <n-card class="panel-card log-card" size="small">
      <template #header>
        <div class="log-header">
          <span>操作日志</span>
          <n-button
            size="tiny"
            quaternary
            :disabled="logs.length === 0"
            @click="clearLogs"
          >
            清空
          </n-button>
        </div>
      </template>
      <div v-if="logs.length === 0" class="empty-text small">
        还没有操作。自动读取、手动刷新和点击游戏操作都会记录在这里。
      </div>
      <div v-else class="log-list">
        <div
          v-for="entry in logs"
          :key="entry.id"
          class="log-row"
          :class="`log-${entry.type}`"
        >
          <span class="log-time">{{ entry.time }}</span>
          <span>{{ entry.message }}</span>
        </div>
      </div>
    </n-card>
  </div>
</template>

<script setup>
import { useMessage } from "naive-ui";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { selectedToken, useTokenStore } from "@/stores/tokenStore";
import {
  ensureWeekBoard,
  extractNightmareStarCount,
  formatPower,
  getWeekInfo,
  loadMeritBookState,
  mergeScannedTeamIntoBoard,
  normalizeRoleTeamsResponse,
  normalizeTeamInfoResponse,
  removeRoomFromBoard,
  roomTotalStars,
  saveMeritBookState,
  setRoomLeader,
  setTokenStar,
  toRoleIdNumber,
} from "@/utils/meritBook";
import {
  sendMeritCommand,
  withMeritConnection,
} from "@/utils/meritBookSession";

const tokenStore = useTokenStore();
const message = useMessage();
const tokens = computed(() => tokenStore.gameTokens || []);
const currentToken = computed(() => selectedToken.value || null);
const baseDay = new Date();
const weekOffset = ref(0);
const weekInfo = computed(() =>
  getWeekInfo(
    new Date(
      baseDay.getFullYear(),
      baseDay.getMonth(),
      baseDay.getDate() + weekOffset.value * 7,
    ),
  ),
);
const meritState = reactive(loadMeritBookState());
ensureWeekBoard(meritState, weekInfo.value.key);
const board = computed(() => meritState.weeks[weekInfo.value.key]);

const busyKey = ref("");
const scanning = ref(false);
const scanScope = ref("");
const scanCancelled = ref(false);
const scanProgress = reactive({ done: 0, total: 0, current: "" });
const lastScanAt = ref(0);
const logs = ref([]);

let storageWarningShown = false;
watch(
  meritState,
  () => {
    if (!saveMeritBookState(meritState) && !storageWarningShown) {
      storageWarningShown = true;
      message.error("本地保存失败，请检查浏览器存储空间");
    }
  },
  { deep: true },
);

watch(
  () => weekInfo.value.key,
  (key) => {
    ensureWeekBoard(meritState, key);
  },
);

const assignedTokenIds = computed(
  () => new Set(board.value.rooms.flatMap((room) => room.memberTokenIds)),
);
const assignedCount = computed(
  () =>
    tokens.value.filter((token) => assignedTokenIds.value.has(token.id)).length,
);
const enteredCount = computed(() =>
  board.value.rooms.reduce(
    (total, room) =>
      total +
      room.memberTokenIds.filter((tokenId) => isEntered(room, tokenId)).length,
    0,
  ),
);
const unassignedTokens = computed(() =>
  tokens.value.filter((token) => !assignedTokenIds.value.has(token.id)),
);

function tokenById(tokenId) {
  if (!tokenId) return null;
  return tokens.value.find((token) => token.id === tokenId) || null;
}

function tokenName(tokenId) {
  if (!tokenId) return "";
  return tokenById(tokenId)?.name || "账号已删除";
}

function roomTitle(room) {
  return room?.name || room?.teamId || "未命名房间";
}

function roleIdOfToken(tokenId) {
  const token = tokenById(tokenId);
  if (!token || token.roleId === undefined || token.roleId === null) return "";
  return String(token.roleId);
}

function remoteMemberFor(room, tokenId) {
  if (!room?.remote) return null;
  const roleId = roleIdOfToken(tokenId);
  if (!roleId) return null;
  return room.remote.members.find((member) => member.roleId === roleId) || null;
}

function remoteOnlyMembers(room) {
  if (!room?.remote) return [];
  const localRoles = new Set(
    room.memberTokenIds.map(roleIdOfToken).filter(Boolean),
  );
  return room.remote.members.filter((member) => !localRoles.has(member.roleId));
}

function remotePreparedCount(room) {
  return room.remote?.members.filter((member) => member.prepared).length || 0;
}

function isGameLeader(room, tokenId) {
  const roleId = roleIdOfToken(tokenId);
  if (room?.remote?.leaderId) {
    return Boolean(roleId && String(room.remote.leaderId) === roleId);
  }
  return room?.leaderTokenId === tokenId;
}

function roomLeaderLabel(room) {
  if (tokenById(room.leaderTokenId)) return tokenName(room.leaderTokenId);
  if (room.remote?.leaderId) {
    const gameLeader = room.remote.members.find(
      (member) => member.roleId === String(room.remote.leaderId),
    );
    if (gameLeader) {
      return `${gameLeader.name || gameLeader.roleId}（不在 Token 列表）`;
    }
    return `roleId ${room.remote.leaderId}（不在 Token 列表）`;
  }
  return "未读取到";
}

function roomBaseStars(room) {
  return roomTotalStars(board.value, room);
}

function roomMissingStarCount(room) {
  if (room.remote?.members?.length) {
    return room.remote.members.filter((member) => {
      const tokenId = room.memberTokenIds.find(
        (candidate) => roleIdOfToken(candidate) === member.roleId,
      );
      return !tokenId || typeof board.value.stars[tokenId] !== "number";
    }).length;
  }
  return room.memberTokenIds.filter(
    (tokenId) => typeof board.value.stars[tokenId] !== "number",
  ).length;
}

function roomStarText(room) {
  const missing = roomMissingStarCount(room);
  return missing
    ? `${roomBaseStars(room)}（${missing} 人未读取）`
    : String(roomBaseStars(room));
}

function starText(tokenId) {
  const star = board.value.stars[tokenId];
  return typeof star === "number" ? String(star) : "未读取";
}

function formatTime(timestamp) {
  if (!timestamp) return "-";
  return new Date(timestamp).toLocaleTimeString("zh-CN", { hour12: false });
}

function canReadRoom(room) {
  return Boolean(
    room?.teamId &&
    (tokenById(room.leaderTokenId) ||
      room.memberTokenIds.some((tokenId) => tokenById(tokenId))),
  );
}

function canOperateRoom(room) {
  return Boolean(room?.teamId && tokenById(room.leaderTokenId));
}

function canEnter(room, tokenId) {
  const roleId = toRoleIdNumber(tokenById(tokenId)?.roleId);
  return Boolean(roleId && canEnterRole(room, roleId));
}

function canEnterRole(room, roleId) {
  if (!canOperateRoom(room) || !room?.remote) return false;
  const normalizedRoleId = String(roleId ?? "");
  if (!normalizedRoleId || normalizedRoleId === "0") return false;
  if (normalizedRoleId === String(room.remote.leaderId || "")) return false;
  const member = room.remote.members.find(
    (item) => item.roleId === normalizedRoleId,
  );
  return Boolean(member?.prepared && !member.locked);
}

function canEnterRemote(room, member) {
  return canEnterRole(room, member?.roleId);
}

function canPrepare(room, tokenId) {
  return Boolean(room?.teamId && tokenById(tokenId));
}

function canSetLeader(room, tokenId) {
  return Boolean(
    canOperateRoom(room) &&
    !isGameLeader(room, tokenId) &&
    tokenById(tokenId) &&
    toRoleIdNumber(tokenById(tokenId).roleId),
  );
}

function canKick(room, tokenId) {
  return Boolean(canSetLeader(room, tokenId) && tokenById(tokenId));
}

function isPrepared(room, tokenId) {
  const remote = remoteMemberFor(room, tokenId);
  if (remote?.prepared) return true;
  const localPreparedAt = Number(room.prepared[tokenId]) || 0;
  if (!localPreparedAt) return false;
  return !room.remote || localPreparedAt > Number(room.remote.fetchedAt || 0);
}

function isEntered(room, tokenId) {
  const remote = remoteMemberFor(room, tokenId);
  if (remote?.locked) return true;
  const localEnteredAt = Number(room.entries[tokenId]) || 0;
  if (!localEnteredAt) return false;
  return !room.remote || localEnteredAt > Number(room.remote.fetchedAt || 0);
}

function addLog(text, type = "info") {
  logs.value.unshift({
    id: `${Date.now()}_${Math.random()}`,
    time: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
    message: text,
    type,
  });
  if (logs.value.length > 160) logs.value.length = 160;
}

function clearLogs() {
  logs.value = [];
}

async function runAction(key, description, operation) {
  if (busyKey.value) {
    message.warning("上一项操作还在执行中，请稍候");
    return { ok: false };
  }
  busyKey.value = key;
  addLog(`${description}：开始`, "info");
  try {
    const result = await operation();
    addLog(`${description}：成功`, "success");
    message.success(`${description}：成功`);
    return { ok: true, result };
  } catch (error) {
    const detail = error?.message || String(error);
    addLog(`${description}：失败 - ${detail}`, "error");
    message.error(`${description}：失败 - ${detail}`);
    return { ok: false };
  } finally {
    if (busyKey.value === key) busyKey.value = "";
  }
}

function changeWeek(delta) {
  if (busyKey.value || scanning.value) return;
  weekOffset.value += delta;
}

function goCurrentWeek() {
  if (busyKey.value || scanning.value) return;
  weekOffset.value = 0;
}

function roleIdFromRoleInfo(response) {
  const role =
    response?.role ||
    response?.data?.role ||
    response?.roleInfo?.role ||
    response;
  return toRoleIdNumber(role?.roleId ?? response?.roleId);
}

async function readAccountGameData(token, teamCache, teamRequests, issues) {
  return withMeritConnection(tokenStore, token, async () => {
    const send = (cmd, params = {}, timeout = 12000) =>
      tokenStore.sendMessageWithPromise(token.id, cmd, params, timeout);

    let roleId = toRoleIdNumber(token.roleId);
    let roleError = "";
    if (!roleId) {
      try {
        const response = await send("role_getroleinfo", {}, 15000);
        roleId = roleIdFromRoleInfo(response);
        if (roleId) tokenStore.updateToken(token.id, { roleId });
      } catch (error) {
        roleError = error?.message || String(error);
      }
    }

    let starCount = null;
    let starError = "";
    try {
      const response = await send("nmext_getinfo", {}, 12000);
      starCount = extractNightmareStarCount(response);
      if (starCount === null) starError = "回执中没有星级数据";
    } catch (error) {
      starError = error?.message || String(error);
    }

    let teams = [];
    let teamError = "";
    if (roleId) {
      try {
        const response = await send(
          "matchteam_getroleteaminfo",
          { roleID: roleId },
          12000,
        );
        teams = normalizeRoleTeamsResponse(response);
      } catch (error) {
        teamError = error?.message || String(error);
      }
    } else {
      teamError = roleError || "账号缺少 roleId";
    }

    for (const team of teams) {
      if (teamCache.has(team.teamId)) continue;
      if (!teamRequests.has(team.teamId)) {
        const request = (async () => {
          try {
            const response = await send(
              "matchteam_getteaminfo",
              { teamId: team.teamId },
              12000,
            );
            const remote = normalizeTeamInfoResponse(response);
            if (!remote) throw new Error("回执中没有房间信息");
            remote.teamId = remote.teamId || team.teamId;
            remote.teamCfgId = remote.teamCfgId ?? team.teamCfgId;
            teamCache.set(team.teamId, {
              ...remote,
              fetchedAt: Date.now(),
            });
          } catch (error) {
            issues.room += 1;
            addLog(
              `读取房间 ${team.teamId} 失败：${error?.message || error}`,
              "warning",
            );
          }
        })();
        teamRequests.set(team.teamId, request);
      }
      await teamRequests.get(team.teamId);
    }

    return { starCount, starError, teams, teamError };
  });
}

async function scanAccounts(
  accountTokens,
  label,
  { scope = "current", notify = true, pruneMissing = false } = {},
) {
  if (scanning.value) {
    if (notify) message.warning("正在读取游戏数据，请稍候");
    return;
  }
  if (busyKey.value) {
    if (notify) message.warning("正在执行操作，请稍后再读取");
    return;
  }
  const accounts = accountTokens.filter(
    (token) => token && token.id && token.token,
  );
  if (accounts.length === 0) {
    if (notify) message.warning("没有可读取的账号");
    return;
  }

  scanning.value = true;
  scanScope.value = scope;
  scanCancelled.value = false;
  scanProgress.total = accounts.length;
  scanProgress.done = 0;
  scanProgress.current = "";
  const teamCache = new Map();
  const teamRequests = new Map();
  const issues = { room: 0, star: 0 };
  let accountFailures = 0;
  let nextIndex = 0;
  addLog(`${label}：开始，共 ${accounts.length} 个账号`, "info");

  try {
    const workers = Array.from(
      { length: Math.min(3, accounts.length) },
      async () => {
        while (!scanCancelled.value) {
          const index = nextIndex++;
          if (index >= accounts.length) return;
          const token = accounts[index];
          scanProgress.current = token.name || token.id;
          try {
            const result = await readAccountGameData(
              token,
              teamCache,
              teamRequests,
              issues,
            );
            if (result.starCount !== null) {
              setTokenStar(board.value, token.id, result.starCount);
            }
            if (result.starError) {
              issues.star += 1;
              addLog(
                `${token.name || token.id} 星级未读取：${result.starError}`,
                "warning",
              );
            }
            if (result.teamError) {
              accountFailures += 1;
              addLog(
                `${token.name || token.id} 房间未读取：${result.teamError}`,
                "warning",
              );
            }
          } catch (error) {
            accountFailures += 1;
            addLog(
              `${token.name || token.id} 读取失败：${error?.message || error}`,
              "error",
            );
          } finally {
            scanProgress.done += 1;
          }
        }
      },
    );
    await Promise.all(workers);

    const updatedRooms = [];
    for (const remote of teamCache.values()) {
      const room = mergeScannedTeamIntoBoard(
        board.value,
        remote,
        tokens.value,
        Date.now(),
      );
      if (room) updatedRooms.push(room);
    }

    if (
      pruneMissing &&
      !scanCancelled.value &&
      accountFailures === 0 &&
      issues.room === 0
    ) {
      const seen = new Set(teamCache.keys());
      for (const room of [...board.value.rooms]) {
        if (room.teamId && !seen.has(room.teamId)) {
          removeRoomFromBoard(board.value, room.id);
        }
      }
    }

    lastScanAt.value = Date.now();
    const stopped = scanCancelled.value;
    const summary = `${label}${stopped ? "已停止" : "完成"}：读取 ${scanProgress.done}/${accounts.length} 个账号，更新 ${updatedRooms.length} 个房间${accountFailures ? `，${accountFailures} 个账号失败` : ""}${issues.room ? `，${issues.room} 个房间读取失败` : ""}${issues.star ? `，${issues.star} 个账号星级未读取` : ""}`;
    addLog(
      summary,
      stopped || accountFailures || issues.room ? "warning" : "success",
    );
    if (notify) {
      if (stopped || accountFailures || issues.room || issues.star) {
        message.warning(summary);
      } else {
        message.success(summary);
      }
    }
  } finally {
    scanning.value = false;
    scanScope.value = "";
    scanProgress.current = "";
  }
}

function scanSelectedAccount() {
  if (!currentToken.value) {
    message.warning("请先在顶部选择一个账号");
    return;
  }
  void scanAccounts([currentToken.value], "读取当前账号", {
    scope: "current",
    notify: true,
  });
}

function scanAllAccounts() {
  void scanAccounts(tokens.value, "读取全部账号", {
    scope: "all",
    notify: true,
    pruneMissing: true,
  });
}

function stopScan() {
  if (!scanning.value) return;
  scanCancelled.value = true;
  addLog("已请求停止读取，等待当前请求结束", "warning");
}

async function refreshRoom(room) {
  if (busyKey.value || scanning.value) return;
  const reader =
    tokenById(room.leaderTokenId) ||
    room.memberTokenIds.map((tokenId) => tokenById(tokenId)).find(Boolean);
  if (!reader) {
    message.warning("本工具没有这个房间成员的可读取账号");
    return;
  }
  await runAction(`refresh:${room.id}`, `刷新房间 ${room.teamId}`, async () => {
    const response = await sendMeritCommand(
      tokenStore,
      reader,
      "matchteam_getteaminfo",
      { teamId: room.teamId },
    );
    const remote = normalizeTeamInfoResponse(response);
    if (!remote) throw new Error("回执里没有队伍信息");
    remote.teamId = remote.teamId || room.teamId;
    remote.teamCfgId = remote.teamCfgId ?? room.teamCfgId;
    mergeScannedTeamIntoBoard(board.value, remote, tokens.value, Date.now());
    addLog(
      `房间 ${room.teamId} 读取到 ${remote.members.length} 人，已准备 ${remote.members.filter((member) => member.prepared).length} 人`,
      "info",
    );
    return remote;
  });
}

async function enterMember(room, tokenId) {
  if (busyKey.value || scanning.value) return;
  const member = tokenById(tokenId);
  if (!member) {
    message.warning("成员账号在 Token 管理中已不存在");
    return;
  }
  const roleId = toRoleIdNumber(member.roleId);
  if (!roleId) {
    message.warning("该账号缺少 roleId，请重新读取或刷新 Token 信息");
    return;
  }
  const leader = tokenById(room.leaderTokenId);
  if (!leader) {
    message.warning("游戏队长不在当前 Token 列表里，不能执行录入");
    return;
  }
  await lockRoomMember(
    room,
    leader,
    roleId,
    member.name,
    `enter:${room.id}:${tokenId}`,
  );
}

async function enterRemoteMember(room, member) {
  if (busyKey.value || scanning.value) return;
  const roleId = toRoleIdNumber(member?.roleId);
  if (!roleId) {
    message.warning("该成员缺少 roleId，不能执行录入");
    return;
  }
  const leader = tokenById(room.leaderTokenId);
  if (!leader) {
    message.warning("游戏队长不在当前 Token 列表里，不能执行录入");
    return;
  }
  await lockRoomMember(
    room,
    leader,
    roleId,
    member.name || String(roleId),
    `enter:${room.id}:${member.roleId}`,
  );
}

async function lockRoomMember(room, leader, roleId, targetName, actionKey) {
  await runAction(
    actionKey,
    `录入 ${targetName}（队长 ${leader.name} / 房间 ${room.teamId}）`,
    async () => {
      const response = await sendMeritCommand(
        tokenStore,
        leader,
        "matchteam_lock",
        { teamId: room.teamId, lockIds: [roleId] },
      );
      const now = Date.now();
      const localToken = tokens.value.find(
        (token) => String(toRoleIdNumber(token.roleId)) === String(roleId),
      );
      if (localToken) room.entries[localToken.id] = now;
      const remoteMember = room.remote?.members?.find(
        (item) => item.roleId === String(roleId),
      );
      if (remoteMember) remoteMember.locked = true;
      return response;
    },
  );
}

async function prepareMember(room, tokenId) {
  if (busyKey.value || scanning.value) return;
  const member = tokenById(tokenId);
  if (!member) {
    message.warning("成员账号在 Token 管理中已不存在");
    return;
  }
  await runAction(
    `prepare:${room.id}:${tokenId}`,
    `准备 ${member.name}（房间 ${room.teamId}）`,
    async () => {
      const response = await sendMeritCommand(
        tokenStore,
        member,
        "matchteam_memberprepare",
        { teamId: room.teamId },
      );
      room.prepared[tokenId] = Date.now();
      const remoteMember = remoteMemberFor(room, tokenId);
      if (remoteMember) remoteMember.prepared = true;
      return response;
    },
  );
}

async function setGameLeader(room, tokenId) {
  if (busyKey.value || scanning.value) return;
  const leader = tokenById(room.leaderTokenId);
  const target = tokenById(tokenId);
  if (!leader) {
    message.warning("当前游戏队长不在 Token 列表里，不能移交队长");
    return;
  }
  if (!target) {
    message.warning("目标账号在 Token 管理中已不存在");
    return;
  }
  const targetRoleId = toRoleIdNumber(target.roleId);
  if (!targetRoleId) {
    message.warning("目标账号缺少 roleId，请重新读取或刷新 Token 信息");
    return;
  }
  // eslint-disable-next-line no-alert -- 移交队长前保留原生确认，避免误操作。
  const confirmed = window.confirm(
    `确认把游戏房间 ${room.teamId} 的队长移交给 ${target.name}？`,
  );
  if (!confirmed) return;
  const outcome = await runAction(
    `leader:${room.id}:${tokenId}`,
    `移交队长：${leader.name} → ${target.name}（房间 ${room.teamId}）`,
    async () => {
      const response = await sendMeritCommand(
        tokenStore,
        leader,
        "matchteam_setleader",
        { teamId: room.teamId, leaderId: targetRoleId },
      );
      setRoomLeader(board.value, room.id, tokenId);
      if (room.remote) room.remote.leaderId = String(targetRoleId);
      return response;
    },
  );
  return outcome;
}

async function kickMember(room, tokenId) {
  if (busyKey.value || scanning.value) return;
  if (isGameLeader(room, tokenId)) {
    message.warning("不能踢出当前队长");
    return;
  }
  const member = tokenById(tokenId);
  const leader = tokenById(room.leaderTokenId);
  if (!leader) {
    message.warning("游戏队长不在当前 Token 列表里，不能执行踢出");
    return;
  }
  if (!member) {
    message.warning("成员账号在 Token 管理中已不存在");
    return;
  }
  const roleId = toRoleIdNumber(member.roleId);
  if (!roleId) {
    message.warning("该账号缺少 roleId，请重新读取或刷新 Token 信息");
    return;
  }
  // eslint-disable-next-line no-alert -- 踢人前保留原生确认，避免误操作。
  const confirmed = window.confirm(
    `确认让队长 ${leader.name} 把 ${member.name} 踢出游戏房间 ${room.teamId}？`,
  );
  if (!confirmed) return;
  await runAction(
    `kick:${room.id}:${tokenId}`,
    `踢出 ${member.name}（队长 ${leader.name} / 房间 ${room.teamId}）`,
    async () => {
      const response = await sendMeritCommand(
        tokenStore,
        leader,
        "matchteam_kick",
        { teamId: room.teamId, kickRoleId: roleId },
      );
      room.memberTokenIds = room.memberTokenIds.filter(
        (memberId) => memberId !== tokenId,
      );
      delete room.entries[tokenId];
      delete room.prepared[tokenId];
      if (room.remote) {
        room.remote.members = room.remote.members.filter(
          (remoteMember) => remoteMember.roleId !== String(roleId),
        );
      }
      addLog(`已从本地房间成员中移除被踢出的 ${member.name}`, "info");
      return response;
    },
  );
}

async function dismissRoom(room) {
  if (busyKey.value || scanning.value) return;
  const leader = tokenById(room.leaderTokenId);
  if (!leader) {
    message.warning("游戏队长不在当前 Token 列表里，不能解散房间");
    return;
  }
  // eslint-disable-next-line no-alert -- 解散房间前保留原生确认，避免误操作。
  const confirmed = window.confirm(
    `确认解散游戏房间 ${room.teamId}？这会修改游戏里的队伍，不只是删除页面显示。`,
  );
  if (!confirmed) return;
  await runAction(
    `dismiss:${room.id}`,
    `解散游戏房间 ${room.teamId}（队长 ${leader.name}）`,
    async () => {
      const response = await sendMeritCommand(
        tokenStore,
        leader,
        "matchteam_dismiss",
        { teamId: room.teamId },
      );
      removeRoomFromBoard(board.value, room.id);
      return response;
    },
  );
}

onMounted(() => {
  if (currentToken.value) {
    void scanAccounts([currentToken.value], "自动读取当前账号", {
      scope: "current",
      notify: false,
    });
  }
});
</script>

<style scoped>
.merit-book-page {
  height: 100vh;
  box-sizing: border-box;
  padding: 20px;
  overflow-y: auto;
  color: var(--text-primary);
  background: var(--bg-secondary);
}

.page-header,
.week-summary,
.room-header,
.room-heading-main,
.room-actions,
.room-meta,
.member-title,
.member-meta,
.member-actions,
.section-heading,
.log-header,
.remote-only-row,
.scan-row,
.unassigned-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.page-header,
.week-summary,
.section-heading,
.room-header,
.log-header {
  justify-content: space-between;
}

.page-header {
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 14px;
}

.page-header h2,
.section-heading h3 {
  margin: 0;
}

.page-header h2 {
  font-size: 22px;
}

.subtitle {
  max-width: 960px;
  margin: 8px 0 0;
  color: var(--text-secondary);
  line-height: 1.6;
}

.week-nav,
.summary-stats {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.week-summary {
  gap: 16px;
  flex-wrap: wrap;
}

.week-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.summary-stats {
  color: var(--text-secondary);
  font-size: 13px;
}

.summary-stats strong {
  color: var(--primary-color);
}

.scan-row {
  margin-top: 12px;
  flex-wrap: wrap;
}

.scan-status {
  color: var(--primary-color);
  font-size: 13px;
  font-weight: 600;
}

.hint,
.empty-text {
  color: var(--text-tertiary);
  font-size: 12px;
  line-height: 1.5;
}

.empty-text {
  padding: 8px 0;
}

.empty-text.small {
  padding: 4px 0;
}

.section-heading {
  align-items: flex-end;
  margin: 18px 0 8px;
}

.section-heading h3 {
  font-size: 16px;
}

.panel-card,
.room-card {
  margin-bottom: 12px;
}

.unassigned-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 8px;
}

.unassigned-item {
  justify-content: space-between;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--border-light);
  border-radius: 8px;
  background: var(--bg-primary);
}

.unassigned-item strong,
.member-title strong,
.room-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.star-readonly {
  flex: none;
  color: #d48806;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.empty-board {
  padding: 36px 16px;
  text-align: center;
  border: 1px dashed var(--border-medium);
  border-radius: 10px;
  background: var(--bg-primary);
}

.empty-title {
  font-size: 16px;
  font-weight: 600;
}

.empty-subtitle {
  margin-top: 8px;
  color: var(--text-secondary);
  font-size: 13px;
}

.rooms-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(460px, 1fr));
  gap: 12px;
  align-items: start;
}

.room-card {
  margin-bottom: 0;
}

.room-header {
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}

.room-heading-main {
  min-width: 0;
  flex-wrap: wrap;
}

.room-name {
  max-width: 220px;
  font-size: 15px;
}

.room-stars {
  color: #d48806;
  font-weight: 700;
  white-space: nowrap;
}

.room-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
}

.room-meta {
  flex-wrap: wrap;
  color: var(--text-secondary);
  font-size: 12px;
}

.warning-inline {
  color: #d48806;
}

.missing-text {
  color: #d03050;
}

.member-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
}

.member-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--border-light);
  border-radius: 8px;
  background: var(--bg-primary);
}

.member-main {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.member-title {
  flex-wrap: wrap;
  min-width: 0;
}

.member-meta {
  flex-wrap: wrap;
  color: var(--text-tertiary);
  font-size: 12px;
}

.member-actions {
  flex-wrap: wrap;
}

.remote-extra {
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px dashed var(--border-light);
}

.remote-extra-title {
  margin-bottom: 6px;
  color: var(--text-secondary);
  font-size: 12px;
}

.remote-only-row {
  flex-wrap: wrap;
  margin-bottom: 5px;
  color: var(--text-secondary);
  font-size: 12px;
}

.remote-name {
  max-width: 180px;
  overflow: hidden;
  color: var(--text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remote-id {
  color: var(--text-tertiary);
  font-family: monospace;
}

.log-card {
  margin-top: 14px;
}

.log-list {
  max-height: 240px;
  overflow-y: auto;
  font-size: 12px;
}

.log-row {
  display: flex;
  gap: 8px;
  padding: 4px 0;
  line-height: 1.5;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border-light);
}

.log-time {
  flex: none;
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
}

.log-success {
  color: #18a058;
}

.log-error {
  color: #d03050;
}

@media (max-width: 900px) {
  .merit-book-page {
    padding: 12px;
  }

  .rooms-grid {
    grid-template-columns: 1fr;
  }

  .page-header {
    flex-direction: column;
  }
}
</style>
