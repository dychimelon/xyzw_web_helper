/**
 * 功德簿 / 星级挑战的本地数据与协议数据整理。
 *
 * 房间、成员、队长和星级都由页面读取游戏回执后写入这里；
 * 写入游戏状态的协议只由页面上的手动操作发送，不包含定时或自动执行逻辑。
 */

export const MERIT_BOOK_STORAGE_KEY = "xyzw:merit-book:v2";
export const MERIT_BOOK_VERSION = 1;

const pad2 = (value) => String(value).padStart(2, "0");

/**
 * 返回本地时间下当前周的周一至周日信息。
 * @param {Date} [date] 任意时间点。
 * @returns {{ key: string, label: string, start: number, end: number }} 周代号与显示区间。
 */
export function getWeekInfo(date = new Date()) {
  const input =
    date instanceof Date ? new Date(date.getTime()) : new Date(date);
  if (Number.isNaN(input.getTime())) return getWeekInfo(new Date());

  const start = new Date(
    input.getFullYear(),
    input.getMonth(),
    input.getDate(),
    0,
    0,
    0,
    0,
  );
  const day = start.getDay();
  start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));

  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  const key = `${String(start.getFullYear()).slice(-2)}${pad2(start.getMonth() + 1)}${pad2(start.getDate())}`;
  return {
    key,
    label: `${start.getMonth() + 1}月${start.getDate()}日-${end.getMonth() + 1}月${end.getDate()}日`,
    start: start.getTime(),
    end: end.getTime(),
  };
}

/** @returns 全新的空功德簿状态。 */
export function createEmptyMeritBookState() {
  return { version: MERIT_BOOK_VERSION, weeks: {} };
}

function sanitizeTimestampMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).filter(
      ([tokenId, timestamp]) =>
        typeof tokenId === "string" &&
        Number.isFinite(Number(timestamp)) &&
        Number(timestamp) > 0,
    ),
  );
}

function isActiveWeekTimestamp(value, nowMs = Date.now()) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return false;
  const date = new Date(nowMs);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const weekday = start.getDay();
  start.setDate(start.getDate() - (weekday === 0 ? 6 : weekday - 1));
  const startSeconds = Math.floor(start.getTime() / 1000);
  return seconds > startSeconds && seconds < startSeconds + 7 * 24 * 60 * 60;
}

function isRemotePrepared(value, nowMs = Date.now()) {
  if (value === true || value === 1 || value === "1") return true;
  return isActiveWeekTimestamp(value, nowMs);
}

function isRemoteLocked(member, nowMs = Date.now()) {
  if (member?.locked === true) return true;
  return isActiveWeekTimestamp(member?.lockedTime, nowMs);
}

function normalizeRemoteMembers(list, nowMs = Date.now()) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((member) => member && typeof member === "object")
    .map((member) => ({
      roleId:
        member.roleId === undefined || member.roleId === null
          ? ""
          : String(member.roleId),
      name: String(member.name ?? ""),
      headImg: String(member.headImg ?? ""),
      power: Number.isFinite(Number(member.power)) ? Number(member.power) : 0,
      prepared: isRemotePrepared(member.prepared, nowMs),
      locked: isRemoteLocked(member, nowMs),
      serverId:
        member.serverId === undefined || member.serverId === null
          ? ""
          : String(member.serverId),
    }))
    .filter((member) => member.roleId !== "" && member.roleId !== "0");
}

/**
 * 兼容直接返回 teamInfo、包一层 teamInfo、或放进 matchTeamData/data 的响应。
 * @param {unknown} response sendWithPromise 的返回值。
 * @returns {object|null} 归一化后的队伍信息，找不到时返回 null。
 */
export function normalizeTeamInfoResponse(response, nowMs = Date.now()) {
  if (!response || typeof response !== "object") return null;
  const candidates = [
    response.teamInfo,
    response.matchTeamData,
    response.data?.teamInfo,
    response.data?.matchTeamData,
    response.body?.teamInfo,
    response.body?.matchTeamData,
    response,
  ];
  const source = candidates.find(
    (item) =>
      item &&
      typeof item === "object" &&
      (Array.isArray(item.fightRoleBase) ||
        Object.hasOwn(item, "teamId") ||
        Object.hasOwn(item, "leaderId")),
  );
  if (!source) return null;

  const state = Number(source.state);
  const leaderId =
    source.leaderId === undefined || source.leaderId === null
      ? ""
      : String(source.leaderId);
  const members = normalizeRemoteMembers(source.fightRoleBase, nowMs);
  if (leaderId) {
    const leader = members.find((member) => member.roleId === leaderId);
    if (leader) leader.prepared = true;
  }
  return {
    teamId:
      source.teamId === undefined || source.teamId === null
        ? ""
        : String(source.teamId),
    teamCfgId: Number.isFinite(Number(source.teamCfgId))
      ? Number(source.teamCfgId)
      : null,
    name: typeof source.setting?.name === "string" ? source.setting.name : "",
    leaderId,
    state: Number.isFinite(state) ? state : null,
    members,
  };
}

function normalizeStoredRemote(remote) {
  if (!remote || typeof remote !== "object") return null;
  if (!Array.isArray(remote.members)) return null;
  const fetchedAt = Number(remote.fetchedAt);
  return {
    fetchedAt: Number.isFinite(fetchedAt) ? fetchedAt : 0,
    teamId:
      remote.teamId === undefined || remote.teamId === null
        ? ""
        : String(remote.teamId),
    teamCfgId: Number.isFinite(Number(remote.teamCfgId))
      ? Number(remote.teamCfgId)
      : null,
    name: String(remote.name ?? ""),
    leaderId:
      remote.leaderId === undefined || remote.leaderId === null
        ? ""
        : String(remote.leaderId),
    state: Number.isFinite(Number(remote.state)) ? Number(remote.state) : null,
    members: normalizeRemoteMembers(remote.members),
  };
}

function normalizeRoom(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id) return null;
  const memberTokenIds = Array.from(
    new Set(
      (Array.isArray(raw.memberTokenIds) ? raw.memberTokenIds : []).filter(
        (tokenId) => typeof tokenId === "string" && tokenId !== "",
      ),
    ),
  );
  const leaderTokenId =
    typeof raw.leaderTokenId === "string" ? raw.leaderTokenId : "";
  if (leaderTokenId && !memberTokenIds.includes(leaderTokenId)) {
    memberTokenIds.unshift(leaderTokenId);
  }

  return {
    id,
    name: String(raw.name ?? "").trim(),
    teamId: String(raw.teamId ?? "").trim(),
    teamCfgId: Number.isFinite(Number(raw.teamCfgId))
      ? Number(raw.teamCfgId)
      : null,
    leaderTokenId,
    memberTokenIds,
    remote: normalizeStoredRemote(raw.remote),
    entries: sanitizeTimestampMap(raw.entries),
    prepared: sanitizeTimestampMap(raw.prepared),
  };
}

function normalizeWeekBoard(raw) {
  const rooms = Array.isArray(raw?.rooms)
    ? raw.rooms.map(normalizeRoom).filter(Boolean)
    : [];
  const stars = {};
  if (raw?.stars && typeof raw.stars === "object") {
    for (const [tokenId, value] of Object.entries(raw.stars)) {
      const parsed = Number(value);
      if (Number.isFinite(parsed) && parsed >= 0) {
        stars[tokenId] = Math.floor(parsed);
      }
    }
  }
  return { rooms, stars };
}

/**
 * 将从 localStorage 读出的数据收紧成当前版本结构；坏数据不会阻断页面。
 * @param {unknown} raw 反序列化后的对象。
 * @returns {{ version: number, weeks: Record<string, object> }} 可用状态。
 */
export function normalizeMeritBookState(raw) {
  const state = createEmptyMeritBookState();
  if (!raw || typeof raw !== "object" || !raw.weeks) return state;
  for (const [weekKey, board] of Object.entries(raw.weeks)) {
    if (!/^\d{6}$/.test(weekKey)) continue;
    state.weeks[weekKey] = normalizeWeekBoard(board);
  }
  return state;
}

/**
 * @param {Pick<Storage, "getItem">} [storage] 持久化存储。
 * @returns {{ version: number, weeks: Record<string, object> }} 已读取的状态。
 */
export function loadMeritBookState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(MERIT_BOOK_STORAGE_KEY);
    return raw
      ? normalizeMeritBookState(JSON.parse(raw))
      : createEmptyMeritBookState();
  } catch {
    return createEmptyMeritBookState();
  }
}

/**
 * @param {object} state 当前状态。
 * @param {Pick<Storage, "setItem">} [storage] 持久化存储。
 * @returns {boolean} 是否成功写入。
 */
export function saveMeritBookState(state, storage = globalThis.localStorage) {
  try {
    storage?.setItem(MERIT_BOOK_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * 取得某周的数据，没有时为该周创建一份空数据。
 * @param {{ weeks: Record<string, object> }} state 总状态。
 * @param {string} weekKey 周代号。
 * @returns {{ rooms: object[], stars: Record<string, number> }} 该周数据。
 */
export function ensureWeekBoard(state, weekKey) {
  if (!state.weeks) state.weeks = {};
  if (!state.weeks[weekKey]) {
    state.weeks[weekKey] = { rooms: [], stars: {} };
  }
  return state.weeks[weekKey];
}

/**
 * @param {object} [options] 房间字段。
 * @returns {object} 新建房间对象。
 */
export function createMeritRoom(options = {}) {
  const {
    id = `room_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name = "",
    teamId = "",
    teamCfgId = null,
    leaderTokenId = "",
    memberTokenIds = [],
  } = options;
  const members = Array.from(
    new Set(memberTokenIds.filter((tokenId) => typeof tokenId === "string")),
  );
  if (leaderTokenId && !members.includes(leaderTokenId)) {
    members.unshift(leaderTokenId);
  }
  return {
    id,
    name: String(name).trim(),
    teamId: String(teamId).trim(),
    teamCfgId: Number.isFinite(Number(teamCfgId)) ? Number(teamCfgId) : null,
    leaderTokenId,
    memberTokenIds: members,
    remote: null,
    entries: {},
    prepared: {},
  };
}

/**
 * 记录已经通过游戏协议成功移交后的队长；本函数自身不发协议。
 * @returns {boolean} 是否设置成功。
 */
export function setRoomLeader(board, roomId, tokenId) {
  const room = board.rooms.find((item) => item.id === roomId);
  if (!room || !room.memberTokenIds.includes(tokenId)) return false;
  room.leaderTokenId = tokenId;
  return true;
}

/**
 * @returns {boolean} 是否删除成功。
 */
export function removeRoomFromBoard(board, roomId) {
  const index = board.rooms.findIndex((room) => room.id === roomId);
  if (index === -1) return false;
  board.rooms.splice(index, 1);
  return true;
}

/**
 * 记录从 nmext_getinfo 读取到的账号星级；只接受非负数字。
 * @returns {boolean} 是否接受该值。
 */
export function setTokenStar(board, tokenId, value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return false;
  board.stars[tokenId] = Math.floor(parsed);
  return true;
}

/** @returns 房间内本地已编组账号的星级合计。 */
export function roomTotalStars(board, room) {
  return room.memberTokenIds.reduce(
    (total, tokenId) => total + (Number(board.stars[tokenId]) || 0),
    0,
  );
}

/**
 * 把服务端返回的 roleId 转成协议用的正整数；无效返回 null。
 * @param {unknown} value 原始 roleId。
 * @returns {number|null} 安全正整数。
 */
export function toRoleIdNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * 从 matchteam_getroleteaminfo 回执读取账号所在的队伍列表。
 * 兼容直接返回、包一层 data/body 的写法。
 * @param {unknown} response 协议回执。
 * @returns {{ teamId: string, teamCfgId: number|null }[]} 唯一的队伍列表。
 */
export function normalizeRoleTeamsResponse(response) {
  if (!response || typeof response !== "object") return [];
  const candidates = [
    response.roleMTData?.gDMTData,
    response.data?.roleMTData?.gDMTData,
    response.body?.roleMTData?.gDMTData,
    response.gDMTData,
    response.data?.gDMTData,
    response.body?.gDMTData,
  ];
  const toEntries = (value) => {
    if (Array.isArray(value)) return value;
    if (value instanceof Map) return Array.from(value.values());
    if (value && typeof value === "object") return Object.values(value);
    return null;
  };
  const list = candidates.map(toEntries).find((value) => value !== null);
  if (!list) return [];
  const seen = new Set();
  const teams = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const teamId = String(item.teamId ?? "").trim();
    if (!teamId || seen.has(teamId)) continue;
    seen.add(teamId);
    teams.push({
      teamId,
      teamCfgId: Number.isFinite(Number(item.teamCfgId))
        ? Number(item.teamCfgId)
        : null,
    });
  }
  return teams;
}

function countTrueLeaves(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return 0;
  if (value instanceof Map) {
    let total = 0;
    for (const nested of value.values()) {
      total += countTrueLeaves(nested, depth + 1);
    }
    return total;
  }
  if (Array.isArray(value)) {
    return value.reduce(
      (total, nested) => total + countTrueLeaves(nested, depth + 1),
      0,
    );
  }
  if (typeof value === "object") {
    let total = 0;
    for (const nested of Object.values(value)) {
      total += countTrueLeaves(nested, depth + 1);
    }
    return total;
  }
  return value === true ? 1 : 0;
}

/**
 * 从 nmext_getinfo 回执统计 “夜魇星级挑战” 总星级：
 * roleNMExt.starBossCompleteMap = { bossId: { starIndex: boolean } }。
 * 客户端自己的 totalStarCount 就是对该两层 map 中 truthy 值计数。
 * @param {unknown} response 协议回执。
 * @returns {number|null} 总星级；回执里找不到星级数据时返回 null。
 */
export function extractNightmareStarCount(response) {
  if (!response || typeof response !== "object") return null;
  const roots = [
    response.roleNMExt,
    response.nightmareExtendInfo,
    response.data?.roleNMExt,
    response.data?.nightmareExtendInfo,
    response.body?.roleNMExt,
    response.body?.nightmareExtendInfo,
    response.roleNMExt?.nightmareExtendInfo,
    response,
  ];
  for (const root of roots) {
    if (!root || typeof root !== "object") continue;
    const direct = Number(root.totalStarCount);
    if (Number.isFinite(direct)) return Math.max(0, Math.trunc(direct));
    if (root.starBossCompleteMap !== undefined) {
      return countTrueLeaves(root.starBossCompleteMap);
    }
    const nested = root.nightmareExtendInfo;
    if (nested && typeof nested === "object") {
      const nestedTotal = Number(nested.totalStarCount);
      if (Number.isFinite(nestedTotal))
        return Math.max(0, Math.trunc(nestedTotal));
      if (nested.starBossCompleteMap !== undefined) {
        return countTrueLeaves(nested.starBossCompleteMap);
      }
    }
  }
  return null;
}

/**
 * 把协议读取回来的一份房间快照合并进当前周：
 * 房间按 teamId 更新；本地成员按 roleId 精确匹配；队长同步成游戏里的 leaderId。
 * 不会修改游戏，只整理本地展示数据。
 * @param {object} board 当前周数据。
 * @param {object} remote 已归一化的房间快照。
 * @param {object[]} tokens 当前全部 Token。
 * @param {number} [fetchedAt] 读取时间戳。
 * @returns {object|null} 更新后的本地房间。
 */
export function mergeScannedTeamIntoBoard(
  board,
  remote,
  tokens,
  fetchedAt = Date.now(),
) {
  const teamId = String(remote?.teamId ?? "").trim();
  if (!teamId) return null;
  const roleToToken = new Map();
  for (const token of tokens || []) {
    const roleId = toRoleIdNumber(token?.roleId);
    if (roleId) roleToToken.set(String(roleId), token.id);
  }
  const matchedTokenIds = Array.from(
    new Set(
      (remote.members || [])
        .map((member) => roleToToken.get(member.roleId))
        .filter(Boolean),
    ),
  );

  let room = board.rooms.find((item) => item.teamId === teamId);
  if (!room) {
    room = createMeritRoom({
      id: `team_${teamId}`,
      teamId,
      teamCfgId: remote.teamCfgId,
      name: remote.name,
    });
    board.rooms.push(room);
  } else {
    if (remote.name) room.name = remote.name;
    if (remote.teamCfgId !== null && remote.teamCfgId !== undefined) {
      room.teamCfgId = remote.teamCfgId;
    }
  }

  room.teamId = teamId;
  room.memberTokenIds = matchedTokenIds;
  room.leaderTokenId = remote.leaderId
    ? matchedTokenIds.find(
        (tokenId) =>
          String(tokenByIdFromList(tokens, tokenId)?.roleId) ===
          remote.leaderId,
      ) || ""
    : "";
  room.remote = { ...remote, fetchedAt };
  for (const tokenId of Object.keys(room.entries)) {
    if (!matchedTokenIds.includes(tokenId)) delete room.entries[tokenId];
  }
  for (const tokenId of Object.keys(room.prepared)) {
    if (!matchedTokenIds.includes(tokenId)) delete room.prepared[tokenId];
  }
  return room;
}

function tokenByIdFromList(tokens, tokenId) {
  return (tokens || []).find((token) => token.id === tokenId) || null;
}

/**
 * 把战力格式化为亿/万，仅用于显示。
 * @param {unknown} value 战力数值。
 * @returns {string} 便于阅读的文本。
 */
export function formatPower(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return "-";
  if (parsed >= 1e8) return `${(parsed / 1e8).toFixed(2)}亿`;
  if (parsed >= 1e4) return `${(parsed / 1e4).toFixed(1)}万`;
  return String(Math.round(parsed));
}
