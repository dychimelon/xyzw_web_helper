import { ref } from "vue";

/**
 * 批量日常任务日志（模块级单例）。
 *
 * 站内切换顶部导航（例如去 Token 管理再回来）会卸载 BatchDailyTasks 组件，
 * 组件里的 ref 会随之丢失。把日志放到模块级以后，在当前页面会话内切走再
 * 切回来，之前的日志仍然在；整页刷新后才会重新开始（和推图日志 pushingState
 * 的做法一致）。日志上限仍由 batchSettings.maxLogEntries 控制。
 */
export const batchTaskLogs = ref([]);
