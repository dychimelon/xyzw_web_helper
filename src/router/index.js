import { createRouter, createWebHistory } from "vue-router";
import * as autoRoutes from "vue-router/auto-routes";
import { useTokenStore } from "@/stores/tokenStore";
import { isNowInLegionWarTime } from "@/utils/clubBattleUtils";

// 在线游戏页面由下面的手写路由提供，这里过滤掉文件路由自动生成的那条，
// 否则同一个 /admin/Link-Games 会注册两次
const generatedRoutes = (autoRoutes.routes ?? []).filter(
  (route) =>
    !["/link-games", "/link-games-qqwj", "/link-games-web"].includes(
      route.path.toLowerCase(),
    ),
);

const my_routes = [
  {
    path: "/",
    name: "Home",
    component: () => import("@/views/Home.vue"),
    meta: {
      title: "首页",
      requiresToken: false,
    },
  },
  {
    path: "/tokens",
    name: "TokenImport",
    component: () => import("@/views/TokenImport/TokenImport.vue"),
    meta: {
      title: "Token管理",
      requiresToken: false,
    },
    props: (route) => ({
      token: route.query.token,
      name: route.query.name,
      server: route.query.server,
      wsUrl: route.query.wsUrl,
      api: route.query.api,
      auto: route.query.auto === "true",
    }),
  },
  {
    path: "/game",
    name: "GamePlayer",
    component: () => import("@/views/GamePlayer.vue"),
    meta: {
      title: "游戏",
      requiresToken: true,
    },
    props: (route) => ({
      bin_id: route.query.bin_id,
    }),
  },
  {
    path: "/multi-game",
    name: "GameMultiPlayer",
    component: () => import("@/views/GameMultiPlayer.vue"),
    meta: {
      title: "批量游戏",
      requiresToken: true,
    },
  },
  {
    name: "DefaultLayout",
    path: "/admin",
    component: () => import("@/layout/DefaultLayout.vue"),
    children: [
      {
        path: "dashboard",
        name: "Dashboard",
        component: () => import("@/views/Dashboard.vue"),
        meta: {
          title: "控制台",
          requiresToken: true,
        },
      },
      {
        path: "game-features",
        name: "GameFeatures",
        component: () => import("@/views/GameFeatures.vue"),
        meta: {
          title: "游戏功能",
          requiresToken: true,
        },
      },
      {
        path: "message-test",
        name: "MessageTest",
        component: () => import("@/components/Test/MessageTester.vue"),
        meta: {
          title: "消息测试",
          requiresToken: true,
        },
      },
      {
        path: "legion-war",
        name: "LegionWar",
        component: () => import("@/views/LegionWar.vue"),
        meta: {
          title: "实时盐场",
          requiresToken: true,
        },
      },
      {
        path: "profile",
        name: "Profile",
        component: () => import("@/views/Profile.vue"),
        meta: {
          title: "个人设置",
          requiresToken: true,
        },
      },
      // Full backup / restore page (export or import all accounts + config).
      {
        path: "backup",
        name: "BackupRestore",
        component: () => import("@/views/BackupRestore.vue"),
        meta: {
          title: "备份恢复",
          requiresToken: true,
        },
      },
      {
        path: "daily-tasks",
        name: "DailyTasks",
        component: () => import("@/views/DailyTasks.vue"),
        meta: {
          title: "日常任务",
          requiresToken: true,
        },
      },
      {
        path: "batch-daily-tasks",
        name: "BatchDailyTasks",
        component: () => import("@/views/BatchDailyTasks.vue"),
        meta: {
          title: "批量日常",
          requiresToken: true,
        },
      },
      {
        path: "merit-book",
        name: "MeritBook",
        component: () => import("@/views/MeritBook.vue"),
        meta: {
          title: "功德簿",
          requiresToken: true,
        },
      },
      {
        path: "PushingLevels",
        name: "PushingLevels",
        component: () => import("@/views/PushingLevels.vue"),
        meta: {
          title: "主线推关",
          requiresToken: true,
        },
      },
      {
        path: "Link-Games",
        name: "LinkGames",
        component: () => import("@/views/Link-Games.vue"),
        meta: {
          title: "在线游戏",
          requiresToken: false,
          linkGames: true,
        },
      },
      {
        // 群友版：自带上号器 + 雪花脚本管理器的整套游戏页，独立于上面的多窗口
        path: "Link-Games-QQwj",
        name: "LinkGamesQQwj",
        component: () => import("@/views/Link-Games-QQwj.vue"),
        meta: {
          title: "在线游戏（群友版）",
          requiresToken: false,
        },
      },
      {
        // 网页版：PR 455 的新框架客户端，自带 BIN 账号面板，独立于群友版
        path: "Link-Games-Web",
        name: "LinkGamesWeb",
        component: () => import("@/views/Link-Games-Web.vue"),
        meta: {
          title: "在线游戏（网页版）",
          requiresToken: false,
        },
      },
      // 增加自动路由引用
      ...generatedRoutes,
    ],
  },
  {
    path: "/websocket-test",
    name: "WebSocketTest",
    component: () => import("@/components/Test/WebSocketTester.vue"),
    meta: {
      title: "WebSocket测试",
      requiresToken: true,
    },
  },
  // 兼容旧路由，重定向到新的token管理页面
  {
    path: "/login",
    redirect: "/tokens",
  },
  {
    path: "/register",
    redirect: "/tokens",
  },
  {
    path: "/game-roles",
    redirect: "/tokens",
  },
  // 增加自动路由引用
  ...generatedRoutes,
  {
    path: "/:pathMatch(.*)*",
    name: "NotFound",
    component: () => import("@/views/NotFound.vue"),
    meta: {
      title: "页面不存在",
    },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes: my_routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    } else {
      return { top: 0 };
    }
  },
});

// 热更新路由
autoRoutes.handleHotUpdate?.(router);

// 导航守卫
router.beforeEach((to, from, next) => {
  const tokenStore = useTokenStore();

  // 设置页面标题
  document.title = to.meta.title
    ? `${to.meta.title} - XYZW 游戏管理系统`
    : "XYZW 游戏管理系统";
  if (to.name === "LegionWar" && !isNowInLegionWarTime()) {
    next("/admin/dashboard");
    return;
  }
  // 检查是否需要Token
  if (to.meta.requiresToken && !tokenStore.hasTokens) {
    next("/tokens");
  } else if (to.path === "/" && tokenStore.hasTokens) {
    // 首页重定向逻辑
    if (tokenStore.selectedToken) {
      next("/admin/dashboard");
    } else {
      next("/tokens");
    }
  } else {
    next();
  }
});

export default router;
