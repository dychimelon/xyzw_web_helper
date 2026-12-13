<template>
  <div class="webgame-page">
    <div class="toolbar">
      <button class="back-btn" @click="goBack">← 返回</button>
      <span class="title">在线游戏（网页版）</span>
      <span class="hint"
        >新框架客户端，自带 BIN 账号面板（本机缓存，可重命名 / 切换账号）；加载卡住点「重新加载」</span
      >
      <button class="tool-btn" @click="reload">重新加载</button>
      <a class="open-new" :href="src" target="_blank" rel="noopener"
        >新窗口打开 ↗</a
      >
    </div>
    <iframe
      ref="frameRef"
      :src="src"
      class="game-frame"
      title="在线游戏（网页版）"
      allow="autoplay; fullscreen; clipboard-read; clipboard-write"
      referrerpolicy="no-referrer"
    />
  </div>
</template>

<script setup>
import { ref } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const frameRef = ref(null);
const src = `${import.meta.env.BASE_URL}webgame/index.html`;

function goBack() {
  router.push("/admin/Link-Games");
}

function reload() {
  if (!frameRef.value) return;
  frameRef.value.src = src;
}
</script>

<style scoped>
.webgame-page {
  position: fixed;
  inset: 64px 0 0;
  display: flex;
  flex-direction: column;
  background: #000;
  z-index: 20;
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
.back-btn,
.tool-btn {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  border: none;
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
}
.back-btn:hover,
.tool-btn:hover {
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
@media (max-width: 768px) {
  .webgame-page {
    top: 56px;
  }
  .hint {
    display: none;
  }
}
</style>
