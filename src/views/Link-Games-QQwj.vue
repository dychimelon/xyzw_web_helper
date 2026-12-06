<template>
  <div class="friend-game">
    <div class="toolbar">
      <button class="back-btn" @click="goBack">← 返回</button>
      <span class="title">在线游戏（群友版）</span>
      <span class="hint">内置上号器 + 雪花脚本管理器；增强脚本默认关闭，开关后需重新进入游戏</span>
      <a class="open-new" :href="launcherSrc" target="_blank" rel="noopener"
        >新窗口打开 ↗</a
      >
    </div>
    <iframe
      :src="launcherSrc"
      class="game-frame"
      allow="autoplay; fullscreen; clipboard-read; clipboard-write"
      referrerpolicy="no-referrer"
    />
  </div>
</template>

<script setup>
import { useRouter } from "vue-router";

const router = useRouter();
// 指向自带的「上号器」页面：里面选账号后会跳到同目录的 index.html?bin_id=...
const launcherSrc = `${import.meta.env.BASE_URL}game-qqwj/m.html`;

function goBack() {
  router.push("/admin/Link-Games");
}
</script>

<style scoped>
.friend-game {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: #000;
  z-index: 1;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 10px;
  background: rgba(20, 20, 20, 0.92);
  color: #fff;
  font-size: 13px;
  flex: 0 0 auto;
}
.back-btn {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  border: none;
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
}
.back-btn:hover {
  background: rgba(255, 255, 255, 0.22);
}
.title {
  font-weight: 600;
}
.hint {
  color: #a9a9a9;
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.open-new {
  margin-left: auto;
  color: #7fb3ff;
  text-decoration: none;
  font-size: 12px;
}
.open-new:hover {
  text-decoration: underline;
}
.game-frame {
  flex: 1 1 auto;
  width: 100%;
  border: none;
  display: block;
  background: #000;
}
</style>
