<template>
  <div class="merit-book-page">
    <header class="page-header">
      <div class="title-block">
        <div class="title-line">
          <span class="title-mark">功</span>
          <h2>功德簿</h2>
          <span class="title-subtitle">协议直读 · 房间同步 · 本周状态</span>
        </div>
        <p class="subtitle">
          房间、成员和星级自动读取；只有点击“录入 / 准备 / 设为队长 / 踢出 /
          解散”才会写入游戏，不会自动执行。
        </p>
      </div>
      <div class="week-nav" aria-label="切换周">
        <n-button
          size="small"
          :disabled="!!busyKey || scanning"
          @click="changeWeek(-1)"
        >
          上一周
        </n-button>
        <n-button
          size="small"
          secondary
          :disabled="!!busyKey || scanning || weekOffset === 0"
          @click="goCurrentWeek"
        >
          回到本周
        </n-button>
        <n-button
          size="small"
          :disabled="!!busyKey || scanning"
          @click="changeWeek(1)"
        >
          下一周
        </n-button>
      </div>
    </header>

    <section class="summary-card">
      <div class="summary-period">
        <span class="summary-label">当前周期</span>
        <strong>{{ weekInfo.label }}</strong>
        <span class="week-code">周 {{ weekInfo.key }}</span>
      </div>
      <div class="summary-stat">
        <span class="summary-label">房间</span>
        <strong>{{ board.rooms.length }}</strong>
        <small>个</small>
      </div>
      <div class="summary-stat">
        <span class="summary-label">成员</span>
        <strong>{{ totalMemberCount }}</strong>
        <small>人</small>
      </div>
      <div class="summary-stat">
        <span class="summary-label">总星级</span>
        <strong class="star-value">★ {{ totalStarCount }}</strong>
      </div>
      <div class="summary-stat">
        <span class="summary-label">星级已读</span>
        <strong>{{ readStarCount }}</strong>
        <small>/ {{ tokens.length }} 个账号</small>
      </div>
      <div class="summary-stat">
        <span class="summary-label">已录入</span>
        <strong>{{ enteredCount }}</strong>
        <small>/ {{ totalMemberCount }} 人</small>
      </div>
      <div class="summary-actions">
        <n-button
          size="small"
          :loading="scanning && scanScope === 'current'"
          :disabled="scanning || !!busyKey || !currentToken"
          @click="scanSelectedAccount"
        >
          读取当前
        </n-button>
        <n-button
          size="small"
          type="primary"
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
          停止
        </n-button>
      </div>
    </section>

    <div class="scan-context" :class="{ active: scanning }">
      <template v-if="scanning">
        <span class="scan-pulse"></span>
        <span class="scan-status">
          正在读取 {{ scanProgress.done }}/{{ scanProgress.total }}
        </span>
        <span v-if="scanProgress.current" class="scan-current">
          {{ scanProgress.current }}
        </span>
      </template>
      <template v-else>
        <span>
          当前账号：<strong>{{ currentToken?.name || "未选择" }}</strong>
        </span>
        <span class="context-divider">·</span>
        <span>{{
          lastScanAt
            ? `最近读取 ${formatTime(lastScanAt)}`
            : "进入页面会自动读取当前账号"
        }}</span>
        <span class="context-divider">·</span>
        <span>全部读取会清理本周已不存在的旧房间</span>
      </template>
    </div>

    <section class="pending-card">
      <button
        type="button"
        class="pending-header"
        :aria-expanded="showUnassigned"
        @click="showUnassigned = !showUnassigned"
      >
        <span class="pending-title">
          <span class="section-dot"></span>
          未加入已读取房间
          <span class="count-badge">{{ unassignedTokens.length }}</span>
          <small>仅展示，不会自动分配或修改房间</small>
        </span>
        <span class="collapse-text">{{
          showUnassigned ? "收起" : "展开"
        }}</span>
      </button>
      <div v-show="showUnassigned" class="pending-body">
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
            :title="token.name"
          >
            <span class="account-avatar">{{ memberInitial(token.name) }}</span>
            <strong>{{ token.name }}</strong>
            <span
              class="account-star"
              :class="{ unknown: typeof board.stars[token.id] !== 'number' }"
            >
              ★ {{ starText(token.id) }}
            </span>
          </div>
        </div>
      </div>
    </section>

    <div class="section-heading room-section-heading">
      <div>
        <h3>
          房间与成员
          <span class="count-badge">{{ board.rooms.length }}</span>
        </h3>
        <p>
          房间号、成员、队长、准备和录入状态均来自游戏回执；刷新只重新读取当前房间。
        </p>
      </div>
    </div>

    <div v-if="board.rooms.length === 0" class="empty-board">
      <div class="empty-icon">◎</div>
      <div class="empty-title">尚未读取到房间</div>
      <div class="empty-subtitle">
        顶部选好账号后会自动读取所在房间；也可以点“读取全部账号”一次扫描所有账号。
      </div>
    </div>

    <div v-else class="rooms-grid">
      <article
        v-for="(room, roomIndex) in board.rooms"
        :key="room.id"
        class="room-card"
      >
        <header class="room-header">
          <div class="room-identity">
            <span class="room-index">{{
              String(roomIndex + 1).padStart(2, "0")
            }}</span>
            <div class="room-heading-copy">
              <div class="room-title-line">
                <h3 class="room-name" :title="roomTitle(room)">
                  {{ roomTitle(room) }}
                </h3>
                <span v-if="room.teamId" class="room-id"
                  >N{{ room.teamId }}</span
                >
                <span v-if="room.teamCfgId != null" class="room-type">
                  类型 {{ room.teamCfgId }}
                </span>
              </div>
              <div class="room-meta">
                <span
                  class="leader-meta"
                  :class="{ 'missing-text': !room.leaderTokenId }"
                >
                  队长 <strong>{{ roomLeaderLabel(room) }}</strong>
                </span>
                <span v-if="!room.leaderTokenId" class="external-tag"
                  >不在 Token 列表</span
                >
                <span class="meta-divider"></span>
                <span>{{ roomMemberCount(room) }} 人</span>
                <span>已准备 {{ roomReadyCount(room) }}</span>
                <span v-if="room.remote?.fetchedAt" class="room-fetched">
                  读取于 {{ formatTime(room.remote.fetchedAt) }}
                </span>
              </div>
            </div>
          </div>
          <div class="room-header-right">
            <div class="room-star-pill" title="已读取账号的星级合计">
              <span>★</span>
              <strong>{{ roomBaseStars(room) }}</strong>
              <small v-if="roomMissingStarCount(room) > 0">
                {{ roomMissingStarCount(room) }} 人未读
              </small>
            </div>
            <div class="room-actions">
              <n-button
                size="small"
                quaternary
                :loading="busyKey === `refresh:${room.id}`"
                :disabled="scanning || !!busyKey || !canReadRoom(room)"
                @click="refreshRoom(room)"
              >
                刷新
              </n-button>
              <n-button
                size="small"
                quaternary
                type="error"
                title="解散游戏房间"
                :loading="busyKey === `dismiss:${room.id}`"
                :disabled="scanning || !!busyKey || !canOperateRoom(room)"
                @click="dismissRoom(room)"
              >
                解散
              </n-button>
            </div>
          </div>
        </header>

        <div v-if="!room.leaderTokenId" class="room-warning">
          <span class="warning-icon">!</span>
          游戏队长不在当前 Token 列表里，不能从这个页面录入、踢人或移交队长。
        </div>

        <div class="member-table">
          <div class="member-table-head">
            <span>玩家</span>
            <span>战力</span>
            <span>星级</span>
            <span>状态</span>
            <span>操作</span>
          </div>

          <div
            v-if="roomRows(room).length === 0"
            class="empty-text small room-empty"
          >
            暂未读取到成员，可点“刷新”重新读取房间。
          </div>

          <div
            v-for="row in roomRows(room)"
            :key="row.key"
            class="member-row"
            :class="{ 'is-leader': row.isLeader, 'is-external': !row.matched }"
          >
            <div class="player-cell">
              <span class="member-avatar" :class="{ leader: row.isLeader }">
                {{ memberInitial(row.name) }}
              </span>
              <div class="player-copy">
                <div class="player-name-line">
                  <strong :title="row.name">{{ row.name }}</strong>
                  <span v-if="row.isLeader" class="leader-badge">队长</span>
                </div>
                <span v-if="!row.matched" class="role-id"
                  >roleId {{ row.roleId }}</span
                >
              </div>
            </div>

            <div class="power-cell">{{ formatPower(row.power) }}</div>

            <div class="star-cell" :class="{ unknown: row.star === null }">
              <template v-if="row.star !== null">★ {{ row.star }}</template>
              <template v-else>未读取</template>
            </div>

            <div class="status-cell">
              <span
                class="status-pill"
                :class="row.prepared ? 'is-ready' : 'is-neutral'"
              >
                {{ row.prepared ? "已准备" : "未准备" }}
              </span>
              <span
                class="status-pill"
                :class="row.entered ? 'is-entered' : 'is-neutral'"
              >
                {{ row.entered ? "已录入" : "未录入" }}
              </span>
            </div>

            <div class="action-cell">
              <n-button
                v-if="!row.isLeader && !row.entered"
                size="tiny"
                type="primary"
                secondary
                :loading="busyKey === row.enterKey"
                :disabled="scanning || !!busyKey || !row.canEnter"
                @click="enterRow(room, row)"
              >
                录入
              </n-button>
              <n-button
                v-if="row.matched && !row.isLeader"
                size="tiny"
                type="info"
                secondary
                :loading="busyKey === row.prepareKey"
                :disabled="scanning || !!busyKey || !row.canPrepare"
                @click="prepareMember(room, row.tokenId)"
              >
                准备
              </n-button>
              <n-button
                v-if="row.matched && !row.isLeader"
                size="tiny"
                quaternary
                :loading="busyKey === row.leaderKey"
                :disabled="scanning || !!busyKey || !row.canSetLeader"
                @click="setGameLeader(room, row.tokenId)"
              >
                设为队长
              </n-button>
              <n-button
                v-if="row.matched && !row.isLeader"
                size="tiny"
                quaternary
                type="error"
                :loading="busyKey === row.kickKey"
                :disabled="scanning || !!busyKey || !row.canKick"
                @click="kickMember(room, row.tokenId)"
              >
                踢出
              </n-button>
            </div>
          </div>
        </div>
      </article>
    </div>

    <n-card class="panel-card log-card" size="small">
      <template #header>
        <div class="log-header">
          <div class="log-title">
            <span class="section-dot"></span>
            <span>操作日志</span>
            <span class="count-badge">{{ logs.length }}</span>
          </div>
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
        还没有操作。自动读取、手动刷新和游戏操作都会记录在这里。
      </div>
      <div v-else class="log-list">
        <div
          v-for="entry in logs"
          :key="entry.id"
          class="log-row"
          :class="`log-${entry.type}`"
        >
          <span class="log-time">{{ entry.time }}</span>
          <span class="log-dot"></span>
          <span class="log-message">{{ entry.message }}</span>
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
const showUnassigned = ref(true);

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
const totalMemberCount = computed(() =>
  board.value.rooms.reduce((total, room) => total + roomMemberCount(room), 0),
);
const totalStarCount = computed(() =>
  tokens.value.reduce((total, token) => {
    const star = board.value.stars[token.id];
    return total + (typeof star === "number" ? star : 0);
  }, 0),
);
const readStarCount = computed(
  () =>
    tokens.value.filter(
      (token) => typeof board.value.stars[token.id] === "number",
    ).length,
);
const enteredCount = computed(() =>
  board.value.rooms.reduce(
    (total, room) => total + roomRows(room).filter((row) => row.entered).length,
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
  return room?.name || "未命名队伍";
}

function memberInitial(name) {
  return Array.from(String(name || "?"))[0] || "?";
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

function roomMemberCount(room) {
  return Math.max(
    room.remote?.members?.length || 0,
    room.memberTokenIds?.length || 0,
  );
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
      return gameLeader.name || `roleId ${gameLeader.roleId}`;
    }
    return `roleId ${room.remote.leaderId}`;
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

/** 将已匹配 Token 和未匹配的游戏成员整理成同一张表的行数据。 */
function roomRows(room) {
  const matchedRows = room.memberTokenIds.map((tokenId) => {
    const remote = remoteMemberFor(room, tokenId);
    const isLeader = isGameLeader(room, tokenId);
    return {
      key: `token:${tokenId}`,
      matched: true,
      tokenId,
      remote,
      roleId: roleIdOfToken(tokenId),
      name: tokenName(tokenId),
      power: remote?.power || 0,
      star:
        typeof board.value.stars[tokenId] === "number"
          ? board.value.stars[tokenId]
          : null,
      prepared: isLeader || isPrepared(room, tokenId),
      entered: isEntered(room, tokenId),
      isLeader,
      canEnter: canEnter(room, tokenId),
      canPrepare: canPrepare(room, tokenId),
      canSetLeader: canSetLeader(room, tokenId),
      canKick: canKick(room, tokenId),
      enterKey: `enter:${room.id}:${tokenId}`,
      prepareKey: `prepare:${room.id}:${tokenId}`,
      leaderKey: `leader:${room.id}:${tokenId}`,
      kickKey: `kick:${room.id}:${tokenId}`,
    };
  });

  const externalRows = remoteOnlyMembers(room).map((member) => {
    const isLeader =
      String(member.roleId) === String(room.remote?.leaderId || "");
    return {
      key: `role:${member.roleId}`,
      matched: false,
      tokenId: "",
      remote: member,
      roleId: member.roleId,
      name: member.name || `玩家 ${member.roleId}`,
      power: member.power || 0,
      star: null,
      prepared: isLeader || Boolean(member.prepared),
      entered: Boolean(member.locked),
      isLeader,
      canEnter: canEnterRemote(room, member),
      canPrepare: false,
      canSetLeader: false,
      canKick: false,
      enterKey: `enter:${room.id}:${member.roleId}`,
      prepareKey: "",
      leaderKey: "",
      kickKey: "",
    };
  });

  return [...matchedRows, ...externalRows];
}

function roomReadyCount(room) {
  return roomRows(room).filter((row) => row.prepared).length;
}

function enterRow(room, row) {
  if (row.matched) return enterMember(room, row.tokenId);
  return enterRemoteMember(room, row.remote);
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
  --mb-surface: var(--bg-primary, #ffffff);
  --mb-subtle: var(--bg-secondary, #f7f8fa);
  --mb-border: var(--border-light, #eceff3);
  --mb-border-strong: var(--border-medium, #dfe4ea);
  --mb-text: var(--text-primary, #1f2937);
  --mb-muted: var(--text-secondary, #667085);
  --mb-faint: var(--text-tertiary, #98a2b3);
  height: 100vh;
  box-sizing: border-box;
  padding: 22px 24px 34px;
  overflow-y: auto;
  color: var(--mb-text);
  background:
    radial-gradient(circle at 8% -10%, rgb(64 128 255 / 7%), transparent 30%),
    var(--mb-subtle);
}

.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 16px;
}

.title-block {
  min-width: 0;
}

.title-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.title-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  color: #fff;
  font-size: 17px;
  font-weight: 700;
  background: linear-gradient(135deg, #3b82f6, #6366f1);
  box-shadow: 0 5px 14px rgb(59 130 246 / 24%);
}

.page-header h2 {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
  letter-spacing: 0.02em;
}

.title-subtitle {
  padding-left: 10px;
  border-left: 1px solid var(--mb-border-strong);
  color: var(--mb-faint);
  font-size: 12px;
}

.subtitle {
  max-width: 900px;
  margin: 9px 0 0 44px;
  color: var(--mb-muted);
  font-size: 12px;
  line-height: 1.7;
}

.week-nav {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 4px;
  border: 1px solid var(--mb-border);
  border-radius: 10px;
  background: var(--mb-surface);
}

.summary-card {
  display: grid;
  grid-template-columns:
    minmax(170px, 1.35fr) repeat(5, minmax(78px, 0.72fr))
    auto;
  align-items: center;
  gap: 0;
  padding: 16px 18px;
  border: 1px solid var(--mb-border);
  border-radius: 14px;
  background: var(--mb-surface);
  box-shadow: 0 4px 18px rgb(15 23 42 / 4%);
}

.summary-period,
.summary-stat {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
  padding: 0 18px;
  border-right: 1px solid var(--mb-border);
}

.summary-period {
  padding-left: 0;
}

.summary-period strong {
  font-size: 16px;
  white-space: nowrap;
}

.week-code {
  color: var(--mb-faint);
  font-size: 11px;
}

.summary-label {
  color: var(--mb-faint);
  font-size: 11px;
  white-space: nowrap;
}

.summary-stat {
  min-height: 43px;
  justify-content: center;
}

.summary-stat strong {
  color: var(--mb-text);
  font-size: 21px;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.summary-stat small {
  color: var(--mb-faint);
  font-size: 10px;
  white-space: nowrap;
}

.summary-stat .star-value {
  color: #d48806;
  font-size: 19px;
}

.summary-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 18px;
  white-space: nowrap;
}

.scan-context {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 34px;
  padding: 0 4px;
  color: var(--mb-faint);
  font-size: 11px;
}

.scan-context strong {
  color: var(--mb-muted);
  font-weight: 600;
}

.scan-context.active {
  color: var(--primary-color, #2080f0);
}

.scan-pulse {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--primary-color, #2080f0);
  box-shadow: 0 0 0 4px rgb(32 128 240 / 12%);
  animation: mb-pulse 1.2s ease-in-out infinite;
}

.scan-status {
  font-weight: 600;
}

.scan-current {
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.context-divider {
  color: var(--mb-border-strong);
}

.pending-card {
  overflow: hidden;
  margin-bottom: 18px;
  border: 1px solid var(--mb-border);
  border-radius: 13px;
  background: var(--mb-surface);
}

.pending-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 13px 16px;
  border: 0;
  color: var(--mb-text);
  text-align: left;
  cursor: pointer;
  background: transparent;
}

.pending-header:hover {
  background: rgb(127 127 127 / 3%);
}

.pending-title,
.log-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
}

.pending-title small {
  margin-left: 4px;
  color: var(--mb-faint);
  font-size: 11px;
  font-weight: 400;
}

.section-dot {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
  background: var(--primary-color, #2080f0);
}

.count-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 21px;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  color: var(--mb-muted);
  font-size: 11px;
  font-weight: 600;
  background: var(--mb-subtle);
  border: 1px solid var(--mb-border);
}

.collapse-text {
  flex: none;
  color: var(--primary-color, #2080f0);
  font-size: 12px;
}

.pending-body {
  padding: 0 16px 15px;
}

.unassigned-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(235px, 1fr));
  gap: 9px;
}

.unassigned-item {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--mb-border);
  border-radius: 10px;
  background: var(--mb-subtle);
}

.unassigned-item strong {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}

.account-avatar,
.member-avatar {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: var(--primary-color, #2080f0);
  background: color-mix(
    in srgb,
    var(--primary-color, #2080f0) 12%,
    transparent
  );
  font-weight: 600;
}

.account-avatar {
  width: 27px;
  height: 27px;
  font-size: 11px;
}

.account-star {
  flex: none;
  color: #d48806;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.account-star.unknown {
  color: var(--mb-faint);
  font-weight: 400;
}

.section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin: 0 2px 11px;
}

.section-heading h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 16px;
}

.section-heading p {
  margin: 6px 0 0;
  color: var(--mb-faint);
  font-size: 11px;
  line-height: 1.5;
}

.empty-text {
  padding: 8px 0;
  color: var(--mb-faint);
  font-size: 12px;
  line-height: 1.6;
}

.empty-text.small {
  padding: 5px 0;
}

.empty-board {
  padding: 48px 20px;
  text-align: center;
  border: 1px dashed var(--mb-border-strong);
  border-radius: 14px;
  background: rgb(255 255 255 / 35%);
}

.empty-icon {
  margin-bottom: 8px;
  color: var(--mb-faint);
  font-size: 30px;
}

.empty-title {
  font-size: 15px;
  font-weight: 600;
}

.empty-subtitle {
  max-width: 620px;
  margin: 8px auto 0;
  color: var(--mb-muted);
  font-size: 12px;
  line-height: 1.7;
}

.rooms-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.room-card {
  overflow: hidden;
  border: 1px solid var(--mb-border);
  border-radius: 14px;
  background: var(--mb-surface);
  box-shadow: 0 4px 16px rgb(15 23 42 / 3.5%);
}

.room-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 15px 17px 13px;
  border-bottom: 1px solid var(--mb-border);
  background: linear-gradient(180deg, rgb(127 145 170 / 4%), transparent);
}

.room-identity {
  display: flex;
  min-width: 0;
  align-items: flex-start;
  gap: 11px;
}

.room-index {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  margin-top: 1px;
  border: 1px solid var(--mb-border);
  border-radius: 9px;
  color: var(--mb-faint);
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  background: var(--mb-surface);
}

.room-heading-copy {
  min-width: 0;
}

.room-title-line {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex-wrap: wrap;
}

.room-name {
  max-width: 280px;
  overflow: hidden;
  margin: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 15px;
  line-height: 1.5;
}

.room-id,
.room-type {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 500;
  white-space: nowrap;
}

.room-id {
  color: var(--mb-muted);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  background: var(--mb-subtle);
  border: 1px solid var(--mb-border);
}

.room-type {
  color: var(--mb-faint);
  background: transparent;
  border: 1px solid var(--mb-border);
}

.room-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 6px;
  flex-wrap: wrap;
  color: var(--mb-faint);
  font-size: 11px;
}

.room-meta strong {
  color: var(--mb-muted);
  font-weight: 500;
}

.leader-meta.missing-text strong {
  color: #d48806;
}

.external-tag {
  padding: 1px 5px;
  border-radius: 4px;
  color: #b26a00;
  font-size: 10px;
  background: rgb(250 173 20 / 11%);
}

.meta-divider {
  width: 1px;
  height: 10px;
  background: var(--mb-border-strong);
}

.room-fetched {
  font-variant-numeric: tabular-nums;
}

.room-header-right {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
}

.room-star-pill {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-height: 30px;
  padding: 4px 10px;
  border: 1px solid rgb(212 136 6 / 16%);
  border-radius: 999px;
  color: #d48806;
  background: rgb(250 173 20 / 9%);
  white-space: nowrap;
}

.room-star-pill strong {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

.room-star-pill small {
  margin-left: 2px;
  color: #b7832f;
  font-size: 9px;
}

.room-actions {
  display: flex;
  align-items: center;
  gap: 1px;
}

.room-warning {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 11px 16px 0;
  padding: 8px 10px;
  border: 1px solid rgb(250 173 20 / 18%);
  border-radius: 8px;
  color: #a86800;
  font-size: 11px;
  line-height: 1.5;
  background: rgb(250 173 20 / 7%);
}

.warning-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  background: #e8a317;
}

.member-table {
  padding: 4px 12px 12px;
}

.member-table-head,
.member-row {
  display: grid;
  grid-template-columns: minmax(165px, 1.45fr) 78px 68px 126px minmax(
      220px,
      1.25fr
    );
  align-items: center;
  gap: 10px;
}

.member-table-head {
  padding: 9px 10px 7px;
  color: var(--mb-faint);
  font-size: 10px;
  font-weight: 600;
}

.member-row {
  min-height: 59px;
  padding: 9px 10px;
  border-top: 1px solid var(--mb-border);
  border-radius: 8px;
  font-size: 12px;
}

.member-row + .member-row {
  margin-top: 2px;
}

.member-row:hover {
  background: var(--mb-subtle);
}

.member-row.is-leader {
  background: rgb(250 173 20 / 3.5%);
}

.player-cell {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 9px;
}

.member-avatar {
  width: 32px;
  height: 32px;
  font-size: 12px;
}

.member-avatar.leader {
  color: #b26a00;
  background: rgb(250 173 20 / 15%);
}

.player-copy {
  min-width: 0;
}

.player-name-line {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
}

.player-name-line strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
}

.leader-badge {
  flex: none;
  padding: 1px 5px;
  border-radius: 4px;
  color: #b26a00;
  font-size: 9px;
  background: rgb(250 173 20 / 13%);
}

.role-id {
  display: block;
  max-width: 210px;
  margin-top: 3px;
  overflow: hidden;
  color: var(--mb-faint);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.power-cell {
  color: var(--mb-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.star-cell {
  color: #d48806;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.star-cell.unknown {
  color: var(--mb-faint);
  font-size: 10px;
  font-weight: 400;
}

.status-cell {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  height: 21px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 10px;
  white-space: nowrap;
}

.status-pill.is-ready {
  color: #16803d;
  background: rgb(24 160 88 / 10%);
}

.status-pill.is-entered {
  color: #2563eb;
  background: rgb(32 128 240 / 10%);
}

.status-pill.is-neutral {
  color: var(--mb-faint);
  background: var(--mb-subtle);
  border: 1px solid var(--mb-border);
}

.action-cell {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 3px;
  flex-wrap: wrap;
}

.room-empty {
  padding: 18px 10px;
  border-top: 1px solid var(--mb-border);
  text-align: center;
}

.log-card {
  margin-top: 18px;
  border-radius: 13px;
}

.log-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.log-list {
  max-height: 260px;
  overflow-y: auto;
  padding-right: 4px;
  font-size: 11px;
}

.log-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 2px;
  color: var(--mb-muted);
  border-bottom: 1px solid var(--mb-border);
  line-height: 1.55;
}

.log-row:last-child {
  border-bottom: 0;
}

.log-time {
  flex: none;
  color: var(--mb-faint);
  font-variant-numeric: tabular-nums;
}

.log-dot {
  width: 4px;
  height: 4px;
  flex: none;
  margin-top: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.55;
}

.log-message {
  min-width: 0;
  overflow-wrap: anywhere;
}

.log-success {
  color: #18a058;
}

.log-error {
  color: #d03050;
}

.log-warning {
  color: #b26a00;
}

@keyframes mb-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

@media (min-width: 1500px) {
  .rooms-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 1240px) {
  .summary-card {
    grid-template-columns: minmax(160px, 1.3fr) repeat(5, minmax(72px, 0.8fr));
    row-gap: 14px;
  }

  .summary-actions {
    grid-column: 1 / -1;
    justify-content: flex-end;
    padding: 12px 0 0;
    border-top: 1px solid var(--mb-border);
  }
}

@media (max-width: 900px) {
  .merit-book-page {
    padding: 15px;
  }

  .page-header {
    flex-direction: column;
  }

  .week-nav {
    align-self: stretch;
    justify-content: flex-end;
  }

  .summary-card {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .summary-period {
    grid-column: span 1;
  }

  .summary-stat,
  .summary-period {
    padding: 0 12px;
  }

  .summary-stat:nth-child(4) {
    border-right: 0;
  }

  .summary-actions {
    justify-content: flex-start;
  }

  .room-header {
    flex-direction: column;
  }

  .room-header-right {
    width: 100%;
    justify-content: space-between;
    padding-left: 41px;
  }

  .member-table-head,
  .member-row {
    grid-template-columns: minmax(150px, 1.4fr) 70px 62px 116px minmax(
        200px,
        1.2fr
      );
    gap: 7px;
  }
}

@media (max-width: 720px) {
  .title-subtitle,
  .subtitle {
    display: none;
  }

  .summary-card {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 0;
  }

  .summary-period,
  .summary-stat {
    border-right: 0;
    padding: 0 12px;
  }

  .summary-period {
    grid-column: span 2;
    padding-left: 12px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--mb-border);
  }

  .summary-actions {
    flex-wrap: wrap;
  }

  .scan-context {
    align-items: flex-start;
    flex-wrap: wrap;
    padding: 8px 3px;
  }

  .context-divider {
    display: none;
  }

  .pending-title small {
    display: none;
  }

  .member-table {
    padding: 4px 9px 10px;
  }

  .member-table-head {
    display: none;
  }

  .member-row {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      "player power"
      "star status"
      "actions actions";
    gap: 8px 10px;
    padding: 12px 9px;
  }

  .player-cell {
    grid-area: player;
  }

  .power-cell {
    grid-area: power;
    text-align: right;
  }

  .star-cell {
    grid-area: star;
  }

  .status-cell {
    grid-area: status;
    justify-content: flex-end;
  }

  .action-cell {
    grid-area: actions;
    padding-top: 7px;
    border-top: 1px dashed var(--mb-border);
  }

  .room-header-right {
    padding-left: 0;
    flex-wrap: wrap;
  }

  .room-meta .meta-divider {
    display: none;
  }

  .room-name {
    max-width: 210px;
  }
}
</style>
