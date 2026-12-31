<template>
  <div class="default-layout">
    <!-- 顶部导航 -->
    <nav class="dashboard-nav">
      <div class="nav-container">
        <div class="nav-brand">
          <img src="/icons/xiaoyugan.png" alt="XYZW" class="brand-logo" />
          <div class="brand-toggle" @click="isMobileMenuOpen = true">
            <n-icon>
              <Menu />
            </n-icon>
            <span class="brand-text">XYZW 控制台</span>
          </div>
        </div>

        <div class="nav-menu">
          <router-link
            to="/admin/dashboard"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <Home />
            </n-icon>
            <span>首页</span>
          </router-link>
          <router-link
            to="/admin/game-features"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <Cube />
            </n-icon>
            <span>游戏功能</span>
          </router-link>
          <router-link to="/tokens" class="nav-item" active-class="active">
            <n-icon>
              <PersonCircle />
            </n-icon>
            <span>Token管理</span>
          </router-link>
          <router-link
            to="/admin/batch-daily-tasks"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <Layers />
            </n-icon>
            <span>批量日常</span>
          </router-link>
          <router-link
            to="/admin/merit-book"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <BookOutline />
            </n-icon>
            <span>功德簿</span>
          </router-link>
          <router-link
            to="/admin/PushingLevels"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <ArrowUpCircle />
            </n-icon>
            <span>主线推关</span>
          </router-link>
          <router-link
            to="/admin/Link-Games"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <GameController />
            </n-icon>
            <span>在线游戏</span>
          </router-link>
          <router-link
            to="/admin/Link-Games-QQwj"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <GameController />
            </n-icon>
            <span>在线游戏（群友版）</span>
          </router-link>
          <router-link
            to="/admin/Link-Games-Web"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <GameController />
            </n-icon>
            <span>在线游戏（网页版）</span>
          </router-link>
          <router-link
            to="/admin/message-test"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <ChatbubbleEllipsesSharp />
            </n-icon>
            <span>消息测试</span>
          </router-link>
          <!-- Full backup / restore entry -->
          <router-link
            to="/admin/backup"
            class="nav-item"
            active-class="active"
          >
            <n-icon>
              <Archive />
            </n-icon>
            <span>备份恢复</span>
          </router-link>
          <router-link
            to="/admin/legion-war"
            class="nav-item"
            active-class="active"
            v-if="isNowInLegionWarTime()"
          >
            <n-icon>
              <LockOpen />
            </n-icon>
            <span>实时盐场</span>
          </router-link>
        </div>

        <div class="nav-user">
          <!-- 主题切换按钮 -->
          <ThemeToggle />

          <n-dropdown :options="userMenuOptions" @select="handleUserAction">
            <div class="user-info">
              <n-avatar
                :src="selectedToken?.avatar || '/icons/xiaoyugan.png'"
                size="medium"
                fallback-src="/icons/xiaoyugan.png"
              />
              <span class="username">{{
                selectedToken?.name || "未选择Token"
              }}</span>
              <n-icon>
                <ChevronDown />
              </n-icon>
            </div>
          </n-dropdown>
        </div>
      </div>
    </nav>
    <n-drawer
      v-model:show="isMobileMenuOpen"
      placement="left"
      style="width: 260px"
    >
      <div class="drawer-menu">
        <router-link
          to="/admin/dashboard"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Home />
          </n-icon>
          <span>首页</span>
        </router-link>
        <router-link
          to="/admin/game-features"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Cube />
          </n-icon>
          <span>游戏功能</span>
        </router-link>
        <router-link
          to="/tokens"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <PersonCircle />
          </n-icon>
          <span>Token管理</span>
        </router-link>
        <router-link
          to="/admin/daily-tasks"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Settings />
          </n-icon>
          <span>任务管理</span>
        </router-link>
        <router-link
          to="/admin/batch-daily-tasks"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Layers />
          </n-icon>
          <span>批量日常</span>
        </router-link>
        <router-link
          to="/admin/merit-book"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <BookOutline />
          </n-icon>
          <span>功德簿</span>
        </router-link>
        <router-link
          to="/admin/PushingLevels"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <ArrowUpCircle />
          </n-icon>
          <span>主线推关</span>
        </router-link>
        <router-link
          to="/admin/Link-Games"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <GameController />
          </n-icon>
          <span>在线游戏</span>
        </router-link>
        <router-link
          to="/admin/Link-Games-QQwj"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <GameController />
          </n-icon>
          <span>在线游戏（群友版）</span>
        </router-link>
        <router-link
          to="/admin/Link-Games-Web"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <GameController />
          </n-icon>
          <span>在线游戏（网页版）</span>
        </router-link>
        <router-link
          to="/admin/message-test"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <ChatbubbleEllipsesSharp />
          </n-icon>
          <span>消息测试</span>
        </router-link>
        <router-link
          to="/admin/backup"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Archive />
          </n-icon>
          <span>备份恢复</span>
        </router-link>
        <router-link
          to="/admin/legion-war"
          class="nav-item"
          active-class="active"
          v-if="isNowInLegionWarTime()"
        >
          <n-icon>
            <LockOpen />
          </n-icon>
          <span>实时盐场</span>
        </router-link>
        <router-link
          to="/admin/profile"
          class="drawer-item"
          @click="isMobileMenuOpen = false"
        >
          <n-icon>
            <Settings />
          </n-icon>
          <span>个人设置</span>
        </router-link>
      </div>
    </n-drawer>
    <div class="main">
      <router-view />
    </div>
  </div>
</template>

<script setup>
import {
  Archive,
  ArrowUpCircle,
  BookOutline,
  ChatbubbleEllipsesSharp,
  ChevronDown,
  Cube,
  GameController,
  Home,
  Layers,
  LockOpen,
  Menu,
  PersonCircle,
  Settings,
} from "@vicons/ionicons5";
import { useMessage } from "naive-ui";
import { computed, ref } from "vue";

import { useRouter } from "vue-router";
import ThemeToggle from "@/components/Common/ThemeToggle.vue";
import {
  gameTokens,
  selectedToken,
  selectedTokenId,
  useTokenStore,
} from "@/stores/tokenStore";
import { isNowInLegionWarTime } from "@/utils/clubBattleUtils";

const tokenStore = useTokenStore();
const router = useRouter();
const message = useMessage();

const isMobileMenuOpen = ref(false);

// 切换账号后是否跳到控制台（true = 跳，false = 停在当前页）
const SWITCH_TO_DASHBOARD = true;

const userMenuOptions = computed(() => {
  const tokens = gameTokens.value || [];

  const tokenItems = tokens.map((t) => ({
    label: `${t.id === selectedTokenId.value ? "✓ " : ""}${t.name}`,
    key: `token:${t.id}`,
  }));

  if (tokenItems.length === 0) {
    return [{ label: "清除所有Token并退出", key: "logout" }];
  }

  return [
    { type: "divider", key: "divider-top" },
    ...tokenItems,
    { type: "divider", key: "divider-bottom" },
    { label: "清除所有Token并退出", key: "logout" },
  ];
});

// 方法
const handleUserAction = async (key) => {
  // 退出
  if (key === "logout") {
    await tokenStore.clearAllTokens();
    message.success("已清除所有Token");
    router.push("/tokens");
    return;
  }

  // 切换账号
  if (typeof key === "string" && key.startsWith("token:")) {
    const tokenId = key.slice("token:".length);

    if (tokenId === selectedTokenId.value) {
      return; // 点的是当前账号，什么都不做
    }

    const token = tokenStore.selectToken(tokenId);
    if (!token) {
      message.error("切换失败：找不到这个账号");
      return;
    }

    message.success(`已切换到：${token.name}`);

    if (
      SWITCH_TO_DASHBOARD &&
      !router.currentRoute.value.path.startsWith("/admin")
    ) {
      router.push("/admin/dashboard");
    }
  }
};
</script>

<style scoped lang="scss">
// 导航栏
.dashboard-nav {
  background: var(--bg-primary);
  border-bottom: 1px solid var(--border-light);
  padding: 0 var(--spacing-lg);
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
}

.nav-container {
  display: flex;
  align-items: center;
  height: 64px;
  /* 导航项变多（多了两个在线游戏），放宽上限，别让文字挤成两行 */
  max-width: 1720px;
  margin: 0 auto;
}

.nav-brand {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  margin-right: var(--spacing-md);
  flex: 0 0 auto;
}

.brand-logo {
  width: 40px;
  height: 40px;
  border-radius: var(--border-radius-small);
}

.brand-text {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  color: var(--text-primary);
}

.brand-toggle {
  display: none;
  align-items: center;
  gap: var(--spacing-xs);
  cursor: pointer;
  font-size: var(--font-size-lg);
}

.brand-toggle .n-icon {
  font-size: inherit;
}

.nav-menu {
  display: flex;
  gap: var(--spacing-md);
  flex: 1 1 auto;
  min-width: 0;
  /* 菜条在剩余空间里居中；窗口太窄时才靠左并允许横向滚动 */
  justify-content: center;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

@media (max-width: 1500px) {
  .nav-menu {
    justify-content: flex-start;
  }
}

.nav-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  padding: var(--spacing-sm) var(--spacing-sm);
  border-radius: var(--border-radius-medium);
  color: var(--text-secondary);
  text-decoration: none;
  white-space: nowrap;
  flex: 0 0 auto;
  transition: all var(--transition-fast);

  &:hover {
    background: var(--bg-tertiary);
    color: var(--text-primary);
  }

  &.active {
    background: var(--primary-color-light);
    color: var(--primary-color);
  }
}

.nav-user {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
}

.user-info {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-sm);
  border-radius: var(--border-radius-medium);
  cursor: pointer;
  transition: background var(--transition-fast);

  &:hover {
    background: var(--bg-tertiary);
  }
}

.username {
  font-weight: var(--font-weight-medium);
  color: var(--text-primary);
}

@media (max-width: 768px) {
  .nav-item span {
    display: none;
  }

  .nav-menu {
    display: none;
  }

  .nav-item {
    padding: var(--spacing-sm);
    flex: 0 0 auto;
  }

  .nav-container {
    height: 56px;
  }

  .brand-logo {
    display: none;
  }

  .brand-toggle {
    display: inline-flex;
  }
}

.drawer-menu {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
  padding: var(--spacing-md);
}

.drawer-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--border-radius-medium);
  color: var(--text-secondary);
  text-decoration: none;
}

.drawer-item.router-link-active {
  background: var(--primary-color-light);
  color: var(--primary-color);
}

/* 禁用样式：灰化、鼠标禁止、无hover效果 */
.nav-item.disabled {
  background: #cccccc;
  color: #999999;
  cursor: not-allowed; /* 鼠标样式：禁止 */
  pointer-events: none; /* 可选：直接禁用所有鼠标事件（比阻止click更彻底） */
}
</style>
