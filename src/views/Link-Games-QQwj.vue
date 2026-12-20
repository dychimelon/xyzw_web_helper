<template>
  <section class="qqwj-workspace">
    <header class="workspace-heading">
      <div>
        <h1>在线游戏（群友版）</h1>
        <p>选择 BIN 账号，窗口按顺序逐个加载，可同时多开</p>
      </div>
      <div class="heading-actions">
        <NTag :type="windows.length ? 'success' : 'default'"
          >{{ windows.length }} 个窗口</NTag
        >
        <NButton @click="openLauncher">打开上号器</NButton>
        <NButton :disabled="!windows.length" @click="stopAll">全部停止</NButton>
      </div>
    </header>
    <div class="workspace-body">
      <aside class="account-list">
        <div class="account-heading">
          <strong>账号 · {{ accounts.length }}</strong>
          <NButton text type="primary" @click="loadAccounts">刷新</NButton>
        </div>
        <NInput
          v-model:value="search"
          clearable
          placeholder="搜索账号名称"
        ></NInput>
        <div class="account-scroll">
          <NEmpty
            v-if="!accounts.length"
            description="BIN 库里没有账号，请先导入 BIN"
          ></NEmpty>
          <NEmpty
            v-else-if="!filteredAccounts.length"
            description="没有匹配的账号"
          ></NEmpty>
          <article
            v-for="account in filteredAccounts"
            :key="account.id"
            class="account-row"
          >
            <div class="account-name">
              <span
                class="account-dot"
                :class="{ running: running(account.id) }"
              ></span>
              <strong :title="account.name">{{ account.name }}</strong>
            </div>
            <div class="account-meta">
              <span>{{ account.size }}</span>
              <NButton
                size="small"
                :type="running(account.id) ? 'error' : 'primary'"
                :loading="preparingIds.has(account.id)"
                @click="toggle(account)"
              >
                {{ running(account.id) ? "停止" : "进入游戏" }}
              </NButton>
            </div>
          </article>
        </div>
      </aside>
      <div ref="gameArea" class="game-area">
        <div v-if="focusId" class="focus-bar">
          <NButton size="small" @click="focusId = ''">显示全部窗口</NButton>
        </div>
        <NEmpty
          v-if="!windows.length"
          class="workspace-empty"
          description="选择左侧账号开始游戏；每个账号一个独立窗口"
        ></NEmpty>
        <div class="game-grid">
          <article
            v-for="win in windows"
            :key="win.scopeId"
            v-show="!focusId || focusId === win.scopeId"
            class="game-panel"
            :style="{ order: win.order }"
          >
            <div class="panel-heading">
              <strong :title="win.name">{{ win.name }}</strong>
              <NTag size="small" :type="statusType(win.status)">{{
                statusLabel(win.status)
              }}</NTag>
            </div>
            <p v-if="win.error" class="panel-error">{{ win.error }}</p>
            <div class="panel-toolbar">
              <NButton
                size="tiny"
                :disabled="
                  win.status === 'preparing' ||
                  win.status === 'queued' ||
                  win.status === 'loading'
                "
                title="重新读取 BIN 后重登"
                @click="reload(win)"
                >重登</NButton
              >
              <NButton
                size="tiny"
                :disabled="win.order === 0"
                @click="move(win, -1)"
                >←</NButton
              >
              <NButton
                size="tiny"
                :disabled="win.order === windows.length - 1"
                @click="move(win, 1)"
                >→</NButton
              >
              <NButton size="tiny" @click="focusId = win.scopeId">聚焦</NButton>
              <NButton size="tiny" type="error" @click="close(win)"
                >关闭</NButton
              >
            </div>
            <div class="game-screen">
              <div v-if="!win.src" class="game-placeholder">
                {{ win.status === "queued" ? "排队等待加载…" : "准备中…" }}
              </div>
              <iframe
                v-if="win.src"
                :key="`${win.scopeId}:${win.revision}`"
                :ref="(element) => attachFrame(win.scopeId, element)"
                :src="win.src"
                :title="`${win.name} 的游戏窗口`"
                allow="autoplay; fullscreen; clipboard-read; clipboard-write"
                referrerpolicy="no-referrer"
              ></iframe>
            </div>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { NButton, NEmpty, NInput, NTag, useMessage } from "naive-ui";
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { convertBinToLx } from "@/utils/gameLauncher";

const DB_NAME = "xyzw";
const DB_STORE = "tokens";
// 父页面等 180 秒后把窗口标成失败并继续队列；iframe 不销毁，客户端之后
// 上报 ready 时仍会改回「已启动」。
const FRAME_TIMEOUT_MS = 180_000;
const NEXT_LOAD_DELAY_MS = 1_000;
const LOAD_CONCURRENCY = 1;
const ACTIVE_SCOPES_KEY = "qqwj_workspace_scopes_v1";
const SCOPE_LEASE_KEY = "__qqwj_lease";
const SCOPE_PATTERN = /^mg-[a-f0-9]{32}$/;
// 其他标签页还开着群友版时，靠 lease 让本页不要清掉它的 scope。
const LEASE_TTL_MS = 15 * 60_000;
const GAME_PATH = "game-qqwj/index.html";

const message = useMessage();
const accounts = ref([]);
const windows = ref([]);
const search = ref("");
const focusId = ref("");
const gameArea = ref(null);
const frameElements = new Map();
const timers = new Map();
const preparingIds = ref(new Set());
let pumpTimer = null;
let leaseTimer = null;
let suppressQueue = false;

const filteredAccounts = computed(() => {
  const keyword = search.value.trim().toLowerCase();
  if (!keyword) return accounts.value;
  return accounts.value.filter((account) =>
    `${account.name} ${account.id}`.toLowerCase().includes(keyword),
  );
});

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("打开 BIN 库失败"));
  });
}

function readAllRecords(db) {
  return new Promise((resolve, reject) => {
    const request = db
      .transaction(DB_STORE, "readonly")
      .objectStore(DB_STORE)
      .getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

async function readAccountRecord(id) {
  let db;
  try {
    db = await openDb();
    return await new Promise((resolve, reject) => {
      const request = db
        .transaction(DB_STORE, "readonly")
        .objectStore(DB_STORE)
        .get(String(id));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () =>
        reject(request.error || new Error("读取 BIN 数据失败"));
    });
  } finally {
    try {
      db?.close();
    } catch {
      /* 忽略 */
    }
  }
}

async function loadAccounts() {
  if (typeof indexedDB === "undefined") return;
  let db;
  try {
    db = await openDb();
    const records = await readAllRecords(db);
    accounts.value = records
      .filter((record) => record?.id && record?.data)
      .map((record) => ({
        id: String(record.id),
        name: record.name || `未命名-${String(record.id).slice(0, 8)}`,
        size: `${(record.data.byteLength / 1024).toFixed(1)} KB`,
        byteLength: record.data.byteLength,
        data: record.data,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  } catch (error) {
    console.warn("读取 BIN 库失败", error);
    accounts.value = [];
  } finally {
    try {
      db?.close();
    } catch {
      /* 忽略 */
    }
  }
}

function randomHex(length) {
  const bytes = new Uint8Array(length / 2);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function scopePrefix(scopeId) {
  return `multi-game:${scopeId}:`;
}

function seedStorage(win) {
  const prefix = scopePrefix(win.scopeId);
  localStorage.setItem(`${prefix}current_bin_id`, win.binId);
  localStorage.setItem(`${prefix}bin_data_${win.binId}`, win.hex);
  localStorage.setItem(
    `${prefix}bin_file_list`,
    JSON.stringify([
      {
        id: win.binId,
        name: win.name,
        byteLength: win.byteLength,
        size: win.size,
        order: 0,
      },
    ]),
  );
  localStorage.setItem(`${prefix}${SCOPE_LEASE_KEY}`, String(Date.now()));
}

function clearStorage(scopeId) {
  const prefix = scopePrefix(scopeId);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(prefix)) localStorage.removeItem(key);
  }
}

function persistScopes() {
  try {
    sessionStorage.setItem(
      ACTIVE_SCOPES_KEY,
      JSON.stringify(windows.value.map((win) => win.scopeId)),
    );
  } catch {
    /* 忽略存储异常 */
  }
}

function cleanupPreviousScopes() {
  try {
    const raw = sessionStorage.getItem(ACTIVE_SCOPES_KEY);
    if (!raw) return;
    const scopes = JSON.parse(raw);
    if (Array.isArray(scopes)) {
      for (const scopeId of scopes) {
        if (typeof scopeId === "string" && SCOPE_PATTERN.test(scopeId)) {
          clearStorage(scopeId);
        }
      }
    }
    sessionStorage.removeItem(ACTIVE_SCOPES_KEY);
  } catch {
    /* 忽略损坏的会话记录 */
  }
}

function isQuotaError(error) {
  return (
    error?.name === "QuotaExceededError" ||
    /quota|exceeded the quota/i.test(String(error?.message || ""))
  );
}

/**
 * 清掉不属于当前窗口、也没有活跃租约的 scope。
 *
 * 旧版本每次打开窗口都换随机 scope，刷新/关页时又不清理，这些
 * `multi-game:mg-…:*` 键会把 localStorage 的 5MB 慢慢占满；这里回收它们。
 * 其他标签页如果还开着新版群友版，会通过 `__qqwj_lease` 心跳保留自己的 scope。
 */
function purgeStaleScopes() {
  const keep = new Set(windows.value.map((win) => win.scopeId));
  const now = Date.now();
  const scopeIds = new Set();
  for (const key of Object.keys(localStorage)) {
    const match = key.match(/^multi-game:(mg-[a-f0-9]{32}):/);
    if (match) scopeIds.add(match[1]);
  }
  for (const scopeId of scopeIds) {
    if (keep.has(scopeId)) continue;
    const leaseValue = localStorage.getItem(
      `${scopePrefix(scopeId)}${SCOPE_LEASE_KEY}`,
    );
    const lease = leaseValue ? Number(leaseValue) : Number.NaN;
    if (Number.isFinite(lease) && now - lease < LEASE_TTL_MS) continue;
    clearStorage(scopeId);
  }
}

function seedWithRecovery(win) {
  try {
    seedStorage(win);
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    // 页面打开期间可能又被旧 scope 占满：先回收一次再写。
    purgeStaleScopes();
    seedStorage(win);
  }
}

function refreshLeases() {
  const now = String(Date.now());
  for (const win of windows.value) {
    try {
      localStorage.setItem(
        `${scopePrefix(win.scopeId)}${SCOPE_LEASE_KEY}`,
        now,
      );
    } catch {
      /* 配额不足时忽略，下次写或重登再处理 */
    }
  }
}

function cleanupOpenScopes() {
  for (const win of windows.value) clearStorage(win.scopeId);
  try {
    sessionStorage.removeItem(ACTIVE_SCOPES_KEY);
  } catch {
    /* 忽略存储异常 */
  }
}

function handlePageHide(event) {
  if (event.persisted) return; // 进 bfcache 时保留页面状态，真正卸载时再清
  suppressQueue = true;
  clearTimeout(pumpTimer);
  pumpTimer = null;
  cleanupOpenScopes();
}

function frameSrc(win) {
  return `${import.meta.env.BASE_URL}${GAME_PATH}?scope=${encodeURIComponent(
    win.scopeId,
  )}&bin_id=${encodeURIComponent(win.binId)}`;
}

function statusLabel(status) {
  return (
    {
      preparing: "准备中",
      queued: "排队中",
      loading: "加载中",
      ready: "已启动",
      fatal: "加载失败",
    }[status] || "加载中"
  );
}

function statusType(status) {
  if (status === "ready") return "success";
  if (status === "fatal") return "error";
  if (status === "loading") return "warning";
  return "default";
}

function describeFatal(code) {
  if (code === "bridge-install-failed") {
    return "BIN 初始化失败：可点「重登」重新读取 BIN 后再试";
  }
  return code ? `加载失败：${code}` : "加载失败";
}

function running(binId) {
  return windows.value.find((win) => win.binId === binId);
}

function schedulePump(delay = 0) {
  if (suppressQueue) return;
  clearTimeout(pumpTimer);
  pumpTimer = setTimeout(() => {
    pumpTimer = null;
    pumpQueue();
  }, delay);
}

function pumpQueue() {
  if (suppressQueue) return;
  const loadingCount = windows.value.filter(
    (win) => win.status === "loading",
  ).length;
  if (loadingCount >= LOAD_CONCURRENCY) return;
  const next = windows.value.find((win) => win.status === "queued");
  if (!next) return;
  next.error = "";
  next.status = "loading";
  next.src = frameSrc(next);
  armTimeout(next.scopeId);
}

function armTimeout(scopeId) {
  clearTimeout(timers.get(scopeId));
  timers.set(
    scopeId,
    setTimeout(() => {
      timers.delete(scopeId);
      const win = windows.value.find((item) => item.scopeId === scopeId);
      if (!win || win.status !== "loading") return;
      win.status = "fatal";
      win.error = "加载超时：可点「重登」重试；窗口较多时先关闭部分窗口";
      schedulePump(NEXT_LOAD_DELAY_MS);
    }, FRAME_TIMEOUT_MS),
  );
}

function attachFrame(scopeId, element) {
  if (element) frameElements.set(scopeId, element);
  else frameElements.delete(scopeId);
}

async function toggle(account) {
  const existing = running(account.id);
  if (existing) {
    close(existing);
    return;
  }
  if (preparingIds.value.has(account.id)) return;
  preparingIds.value.add(account.id);
  try {
    // 每次进入都重新读 IndexedDB，避免 Token 管理里刷新/重新导入 BIN 后
    // 本页仍使用页面加载时的旧快照。
    const record = await readAccountRecord(account.id);
    if (!record?.data) {
      message.error(
        `未找到「${account.name}」的 BIN 数据，请在 Token 管理里重新导入或刷新`,
      );
      await loadAccounts();
      return;
    }
    const data = record.data;
    const bytes = convertBinToLx(data);
    const win = {
      scopeId: `mg-${randomHex(32)}`,
      binId: account.id,
      name: record.name || account.name,
      size: `${(data.byteLength / 1024).toFixed(1)} KB`,
      byteLength: data.byteLength,
      hex: toHex(bytes),
      revision: 0,
      status: "queued",
      error: "",
      order: windows.value.length,
      src: "",
    };
    seedWithRecovery(win);
    windows.value.push(win);
    persistScopes();
    schedulePump();
  } catch (error) {
    console.warn("准备 BIN 失败", error);
    const reason = isQuotaError(error)
      ? "本地存储已满：已尝试清理旧缓存，请关闭部分窗口或刷新页面后再试"
      : error.message || "未知错误";
    message.error(`准备 BIN 失败：${reason}`);
  } finally {
    preparingIds.value.delete(account.id);
  }
}

async function reload(win) {
  if (
    !win ||
    win.reloadBusy ||
    ["preparing", "queued", "loading"].includes(win.status)
  )
    return;
  win.reloadBusy = true;
  try {
    const record = await readAccountRecord(win.binId);
    if (!record?.data) {
      throw new Error("IndexedDB 里已找不到这个账号的 BIN，请重新导入");
    }
    const data = record.data;
    const bytes = convertBinToLx(data);
    const nextScope = `mg-${randomHex(32)}`;
    const nextHex = toHex(bytes);
    const nextSize = `${(data.byteLength / 1024).toFixed(1)} KB`;
    const nextName = record.name || win.name;
    // 先把新 scope 的数据写好；失败时旧窗口保持原样。
    seedWithRecovery({
      scopeId: nextScope,
      binId: win.binId,
      hex: nextHex,
      byteLength: data.byteLength,
      size: nextSize,
      name: nextName,
    });
    const oldScope = win.scopeId;
    clearTimeout(timers.get(oldScope));
    timers.delete(oldScope);
    frameElements.delete(oldScope);
    win.status = "preparing";
    win.src = "";
    win.revision += 1;
    win.scopeId = nextScope;
    if (focusId.value === oldScope) focusId.value = nextScope;
    win.hex = nextHex;
    win.byteLength = data.byteLength;
    win.size = nextSize;
    win.name = nextName;
    win.error = "";
    await nextTick();
    clearStorage(oldScope);
    persistScopes();
    win.status = "queued";
    schedulePump();
  } catch (error) {
    console.warn("重登失败", error);
    if (win.status === "preparing") {
      win.status = "fatal";
      win.src = "";
    }
    win.error = isQuotaError(error)
      ? "本地存储已满，已尝试清理旧缓存；请关闭部分窗口或刷新页面后再试"
      : error.message || "重登失败";
    message.error(`重登失败：${win.error}`);
  } finally {
    win.reloadBusy = false;
  }
}

function move(win, direction) {
  const target = win.order + direction;
  if (target < 0 || target >= windows.value.length) return;
  const other = windows.value.find((item) => item.order === target);
  if (!other) return;
  other.order = win.order;
  win.order = target;
}

function close(win) {
  clearTimeout(timers.get(win.scopeId));
  timers.delete(win.scopeId);
  frameElements.delete(win.scopeId);
  clearStorage(win.scopeId);
  windows.value = windows.value.filter((item) => item.scopeId !== win.scopeId);
  if (focusId.value === win.scopeId) focusId.value = "";
  windows.value.forEach((item, index) => (item.order = index));
  persistScopes();
  schedulePump();
}

function stopAll() {
  suppressQueue = true;
  try {
    for (const win of [...windows.value]) close(win);
  } finally {
    suppressQueue = false;
  }
  clearTimeout(pumpTimer);
  pumpTimer = null;
  persistScopes();
}

function openLauncher() {
  window.open(
    `${import.meta.env.BASE_URL}game-qqwj/m.html`,
    "_blank",
    "noopener",
  );
}

function handleMessage(event) {
  if (event.origin !== window.location.origin) return;
  const payload = event.data;
  if (
    payload?.channel !== "multi-game" ||
    payload.version !== 1 ||
    !["ready", "fatal"].includes(payload.type)
  ) {
    return;
  }
  const win = windows.value.find((item) => item.scopeId === payload.scope);
  const frame = frameElements.get(payload.scope);
  if (!win || !frame || event.source !== frame.contentWindow) return;
  clearTimeout(timers.get(win.scopeId));
  timers.delete(win.scopeId);
  win.status = payload.type;
  win.error = payload.type === "fatal" ? describeFatal(payload.code) : "";
  schedulePump(NEXT_LOAD_DELAY_MS);
}

function handleWindowFocus() {
  loadAccounts();
}

function handleVisibilityChange() {
  if (document.visibilityState === "visible") loadAccounts();
}

onMounted(() => {
  cleanupPreviousScopes();
  purgeStaleScopes();
  leaseTimer = setInterval(refreshLeases, 60_000);
  window.addEventListener("message", handleMessage);
  window.addEventListener("focus", handleWindowFocus);
  window.addEventListener("pagehide", handlePageHide);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  loadAccounts();
});

onBeforeUnmount(() => {
  suppressQueue = true;
  clearTimeout(pumpTimer);
  pumpTimer = null;
  clearInterval(leaseTimer);
  leaseTimer = null;
  window.removeEventListener("message", handleMessage);
  window.removeEventListener("focus", handleWindowFocus);
  window.removeEventListener("pagehide", handlePageHide);
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  cleanupOpenScopes();
});
</script>

<style scoped>
.qqwj-workspace {
  position: fixed;
  inset: 64px 0 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 22px;
  background: var(--bg-secondary);
  color: var(--text-primary);
}
.workspace-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.heading-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
h1 {
  margin: 0;
  font-size: 23px;
  font-weight: 700;
}
.workspace-heading p {
  margin: 4px 0 0;
  color: #758197;
  font-size: 12px;
}
.workspace-body {
  display: flex;
  gap: 16px;
  flex: 1;
  min-height: 0;
}
.account-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 228px;
  flex-shrink: 0;
  padding: 14px;
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: 12px;
}
.account-heading,
.account-meta,
.account-name {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.account-scroll {
  min-height: 0;
  overflow-y: auto;
  flex: 1;
}
.account-row {
  padding: 12px 0;
  border-bottom: 1px solid var(--border-light);
}
.account-name {
  justify-content: flex-start;
  margin-bottom: 8px;
}
.account-name strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}
.account-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #cbd5e1;
  flex-shrink: 0;
}
.account-dot.running {
  background: #22a06b;
}
.account-meta {
  color: #758197;
  font-size: 12px;
}
.game-area {
  flex: 1;
  min-width: 0;
  overflow: auto;
}
.game-grid {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 14px;
}
.game-panel {
  width: 380px;
  min-width: 0;
  max-width: 100%;
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 3px 12px #26344d08;
}
.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 10px;
}
.panel-heading strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}
.panel-error {
  margin: 0;
  padding: 4px 10px 8px;
  color: #b91c1c;
  font-size: 12px;
  line-height: 1.5;
  word-break: break-word;
}
.panel-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 0 8px 8px;
}
.game-screen {
  position: relative;
  width: 100%;
  aspect-ratio: 9 / 16;
  background: #12151b;
}
iframe {
  display: block;
  position: absolute;
  width: 100%;
  height: 100%;
  border: 0;
}
.game-placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #94a3b8;
  font-size: 13px;
}
.workspace-empty {
  margin-top: 100px;
  padding: 20px;
}
.focus-bar {
  margin-bottom: 12px;
}
@media (max-width: 768px) {
  .qqwj-workspace {
    top: 56px;
    padding: 12px;
  }
  .account-list {
    width: 190px;
  }
}
@media (max-width: 640px) {
  .workspace-body {
    flex-direction: column;
  }
  .account-list {
    width: auto;
    max-height: 220px;
  }
  .account-scroll {
    display: flex;
    gap: 12px;
    overflow: auto;
  }
  .account-row {
    min-width: 180px;
  }
  .workspace-heading p {
    display: none;
  }
}
</style>
