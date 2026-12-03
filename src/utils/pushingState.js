import { reactive, ref, watch } from "vue";

/**
 * 推图运行态（模块级单例）。
 *
 * 放在模块级而不是页面组件里：站内切到其它页签时 PushingLevels 组件会被卸载，
 * 已经开始的推图循环和日志需要继续存在，切回来才能接着看、接着推。
 * 这些 ref/reactive 在应用生命周期内是单例。
 *
 * 注意：因为状态是单例，切页后推图不会自己停，会与批量任务同时占连接，
 * 容易撞服务器的限流（400340）。需要"切页就停"的话，勾上界面的
 * 「切页暂停推图」开关（pauseOnLeave），设置会记在 localStorage。
 */
export const logs = ref([]);
export const runningStates = reactive({});

export const selectedTokenIds = ref([]);
export const selectedGroupIds = ref([]);

export const autoContinue = ref(true);
export const maxRetries = ref(999999);

export const torchRunning = ref(false);
export const torchItemId = ref(1008);
export const torchQuantity = ref(150);

/**
 * 日志自增 id（和 logs 一起放模块级）。
 * 用索引做 v-for key 在倒序渲染时会复用错节点，必须用稳定 id；
 * 放在这里才能保证"卸载再回来"也不会重号。
 */
let logSeq = 0;
export const nextLogId = () => ++logSeq;

/** 切页暂停推图：默认关闭（= 切页后继续推） */
const PAUSE_ON_LEAVE_KEY = "xyzw:pausePushOnLeave";

const readPauseOnLeave = () => {
  try {
    return localStorage.getItem(PAUSE_ON_LEAVE_KEY) === "1";
  } catch {
    return false;
  }
};

export const pauseOnLeave = ref(readPauseOnLeave());

watch(pauseOnLeave, (value) => {
  try {
    localStorage.setItem(PAUSE_ON_LEAVE_KEY, value ? "1" : "0");
  } catch {
    /* 隐私模式下写不进去，忽略 */
  }
});
