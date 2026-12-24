import naive from "naive-ui";
import { createPinia } from "pinia";
import { createApp } from "vue";

import { ensureGameStorageHealthy } from "@/utils/gameStorageCleanup";
import App from "./App.vue";
import router from "./router";
import "@arco-design/web-vue/dist/arco.css";
import "virtual:uno.css";
import "./assets/styles/global.scss";

// 启动时先回收旧版多窗口游戏留下的 localStorage（可能已占满 5MB，导致
// 批量日常的依赖检查报 localStorage 不可用）；只清游戏缓存，不动 Token。
const storageCleanup = ensureGameStorageHealthy();
if (storageCleanup.removedScopes || storageCleanup.removedLegacyKeys) {
  console.warn("[storage] 已回收本地游戏缓存", storageCleanup);
}

// 创建应用实例
const app = createApp(App);

// 使用插件
app.use(createPinia());
app.use(router);
app.use(naive);

// 全局主题应用：从 localStorage 读取并设置 data-theme 属性
const applyTheme = () => {
  const saved = localStorage.getItem("theme") || "auto";
  if (saved === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else if (saved === "light") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (prefersDark)
      document.documentElement.setAttribute("data-theme", "dark");
    else document.documentElement.removeAttribute("data-theme");

    // 跟随系统变更
    if (window.matchMedia) {
      window
        .matchMedia("(prefers-color-scheme: dark)")
        .addEventListener("change", (e) => {
          const t = localStorage.getItem("theme") || "auto";
          if (t === "auto") {
            if (e.matches)
              document.documentElement.setAttribute("data-theme", "dark");
            else document.documentElement.removeAttribute("data-theme");
          }
        });
    }
  }
};

applyTheme();

// 挂载应用
app.mount("#app");
