<template>
  <section class="qqwj-workspace">
    <header class="workspace-heading">
      <div>
        <h1>在线游戏（群友版）</h1>
        <p>选择 BIN 账号，独立开启游戏窗口，可同时多开</p>
      </div>
      <div class="heading-actions">
        <n-tag :type="windows.length ? 'success' : 'default'"
          >{{ windows.length }} 个窗口</n-tag
        >
        <n-button @click="openLauncher">打开上号器</n-button>
        <n-button :disabled="!windows.length" @click="stopAll"
          >全部停止</n-button
        >
      </div>
    </header>
    <div class="workspace-body">
      <aside class="account-list">
        <div class="account-heading">
          <strong>账号 · {{ accounts.length }}</strong>
          <n-button text type="primary" @click="loadAccounts">刷新</n-button>
        </div>
        <n-input
          v-model:value="search"
          clearable
          placeholder="搜索账号名称"
        ></n-input>
        <div class="account-scroll">
          <n-empty
            v-if="!accounts.length"
            description="BIN 库里没有账号，请先导入 BIN"
          ></n-empty>
          <n-empty
            v-else-if="!filteredAccounts.length"
            description="没有匹配的账号"
          ></n-empty>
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
              <n-button
                size="small"
                :type="running(account.id) ? 'error' : 'primary'"
                @click="toggle(account)"
              >
                {{ running(account.id) ? "停止" : "进入游戏" }}
              </n-button>
            </div>
          </article>
        </div>
      </aside>
      <div ref="gameArea" class="game-area">
        <div v-if="focusId" class="focus-bar">
          <n-button size="small" @click="focusId = ''">显示全部窗口</n-button>
        </div>
        <n-empty
          v-if="!windows.length"
          class="workspace-empty"
          description="选择左侧账号开始游戏；每个账号一个独立窗口"
        ></n-empty>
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
              <n-tag
                size="small"
                :type="
                  win.status === 'ready'
                    ? 'success'
                    : win.status === 'fatal'
                      ? 'error'
                      : 'default'
                "
                >{{ statusLabel(win.status) }}</n-tag
              >
            </div>
            <div class="panel-toolbar">
              <n-button
                size="tiny"
                :disabled="win.status === 'loading'"
                @click="reload(win)"
                >重登</n-button
              >
              <n-button
                size="tiny"
                :disabled="win.order === 0"
                @click="move(win, -1)"
                >←</n-button
              >
              <n-button
                size="tiny"
                :disabled="win.order === windows.length - 1"
                @click="move(win, 1)"
                >→</n-button
              >
              <n-button size="tiny" @click="focusId = win.scopeId"
                >聚焦</n-button
              >
              <n-button size="tiny" type="error" @click="close(win)"
                >关闭</n-button
              >
            </div>
            <div class="game-screen">
              <iframe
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
import { NButton, NEmpty, NInput, NTag } from "naive-ui";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { convertBinToLx } from "@/utils/gameLauncher";

const DB_NAME = "xyzw";
const DB_STORE = "tokens";
const FRAME_TIMEOUT_MS = 120_000;
const GAME_PATH = "game-qqwj/index.html";

const accounts = ref([]);
const windows = ref([]);
const search = ref("");
const focusId = ref("");
const gameArea = ref(null);
const frameElements = new Map();
const timers = new Map();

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
    request.onerror = () => reject(request.error || new Error("打开 BIN 库失败"));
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
}

function clearStorage(scopeId) {
  const prefix = scopePrefix(scopeId);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(prefix)) localStorage.removeItem(key);
  }
}

function statusLabel(status) {
  return { loading: "加载中", ready: "已启动", fatal: "加载失败" }[status] ||
    "加载中";
}

function running(binId) {
  return windows.value.find((win) => win.binId === binId);
}

function armTimeout(scopeId) {
  clearTimeout(timers.get(scopeId));
  timers.set(
    scopeId,
    setTimeout(() => {
      const win = windows.value.find((item) => item.scopeId === scopeId);
      if (win && win.status === "loading") win.status = "fatal";
      timers.delete(scopeId);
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
  try {
    const bytes = convertBinToLx(account.data);
    const scopeId = `mg-${randomHex(32)}`;
    const win = {
      scopeId,
      binId: account.id,
      name: account.name,
      size: account.size,
      byteLength: account.byteLength,
      hex: toHex(bytes),
      revision: 0,
      status: "loading",
      order: windows.value.length,
      src: "",
    };
    win.src = `${import.meta.env.BASE_URL}${GAME_PATH}?scope=${encodeURIComponent(
      scopeId,
    )}&bin_id=${encodeURIComponent(account.id)}`;
    seedStorage(win);
    windows.value.push(win);
    armTimeout(scopeId);
  } catch (error) {
    console.warn("准备 BIN 失败", error);
  }
}

function reload(win) {
  win.status = "loading";
  win.revision += 1;
  frameElements.delete(win.scopeId);
  armTimeout(win.scopeId);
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
}

function stopAll() {
  for (const win of [...windows.value]) close(win);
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
  win.status = payload.type;
  if (payload.type === "ready") {
    clearTimeout(timers.get(win.scopeId));
    timers.delete(win.scopeId);
  }
}

onMounted(() => {
  window.addEventListener("message", handleMessage);
  loadAccounts();
});

onBeforeUnmount(() => {
  window.removeEventListener("message", handleMessage);
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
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
