/**
 * BIN 凭据库（IndexedDB: xyzw / tokens）与 Token 列表对账。
 *
 * 为什么需要：
 *   1) 我们写 BIN 记录时只存了 id + data，没有 name 字段，
 *      上号器（public 下各版本 game 目录里的 m.html）读不到名字，
 *      就拿 id（一串 hex）当标题显示，看起来像"乱码账号"。
 *   2) 换 id 重新导入、删号等情况会留下没有对应 Token 的旧记录，
 *      越攒越多（上号器列表里一堆无名项）。
 *
 * 这个函数在应用启动时跑一次：
 *   - 有对应 Token 的记录 → 补上/更新 name（上号器以后显示真名）
 *   - 没有对应 Token、且本来就没名字的记录 → 删掉（纯残留）
 *   - 没有对应 Token、但有名字的记录 → 一律保留（可能是游戏壳自己导入的账号，别乱删）
 *
 * 只操作 name 字段和无名残留，不动 data（BIN 二进制本体）。
 */

const DB_NAME = "xyzw";
const STORE = "tokens";

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("by-created", "createdAt");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("打开 BIN 库失败"));
  });
}

function readAll(db) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

function writeAll(db, puts, deletes) {
  if (puts.length === 0 && deletes.length === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const record of puts) store.put(record);
    for (const key of deletes) store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * @param {Array<{id?: string, name?: string}>} tokens Token 列表（gameTokens）
 * @returns {Promise<{total:number, renamed:number, removed:number}>}
 */
export async function syncBinRecords(tokens = []) {
  if (typeof indexedDB === "undefined") return { total: 0, renamed: 0, removed: 0 };

  const nameById = new Map();
  for (const token of Array.isArray(tokens) ? tokens : []) {
    if (token?.id) nameById.set(String(token.id), String(token.name || ""));
  }

  const db = await openDb();
  try {
    const records = await readAll(db);
    const puts = [];
    const deletes = [];

    for (const record of records) {
      const key = record?.id == null ? "" : String(record.id);
      if (!key) continue;

      if (nameById.has(key)) {
        const name = nameById.get(key);
        if (name && record.name !== name) puts.push({ ...record, name });
        continue;
      }

      // 没有对应 Token：只有"本来就没名字"的才算残留
      if (!record.name) deletes.push(key);
    }

    await writeAll(db, puts, deletes);
    return { total: records.length, renamed: puts.length, removed: deletes.length };
  } finally {
    try {
      db.close();
    } catch {
      /* 忽略 */
    }
  }
}

export default syncBinRecords;
