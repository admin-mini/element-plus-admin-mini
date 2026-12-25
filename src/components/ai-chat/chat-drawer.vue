<template>
  <teleport to="body">
    <transition name="fade">
      <div v-if="open" class="ai-drawer-mask" @click.self="close" />
    </transition>

    <transition name="slide-right">
      <aside v-if="open" class="ai-drawer" :style="{ width: drawerWidth + 'px' }">
        <header class="drawer-head">
          <div class="head-left">
            <el-button text circle size="small" @click="toggleHistory">
              <el-icon><Expand v-if="!historyOpen" /><Fold v-else /></el-icon>
            </el-button>
            <span class="head-title">{{ historyOpen ? '历史会话' : 'AI 助手' }}</span>
          </div>
          <el-button text circle size="small" @click="close">
            <el-icon><Close /></el-icon>
          </el-button>
        </header>

        <!-- 历史会话浮层：不压缩聊天区宽度 -->
        <transition name="fade">
          <div v-if="historyOpen" class="history-panel">
            <div class="history-actions">
              <el-button link type="primary" icon="Plus" @click="newChat">新对话</el-button>
            </div>
            <el-scrollbar class="history-scroll">
              <div
                v-for="s in sessions"
                :key="s.id"
                class="history-item"
                :class="{ active: s.id === activeSession }"
                @click="openSession(s)"
              >
                <span class="h-title">{{ s.title || '未命名会话' }}</span>
                <span class="h-time">{{ shortTime(s.lastActiveAt) }}</span>
              </div>
              <el-empty v-if="!sessions.length" description="还没有会话" :image-size="60" />
            </el-scrollbar>
          </div>
        </transition>

        <div class="drawer-body">
          <chat-panel
            v-if="assistantCode"
            :key="panelKey"
            :assistant-code="assistantCode"
            :session-id="activeSession"
            height="100%"
            mode="compact"
            :show-header="false"
            :assistants="assistants"
            :suggestions="['你可以做什么']"
            @update:session-id="onSessionCreated"
            @update:assistant-code="onAssistantChange"
            @cite-click="$emit('cite-click', $event)"
          />
          <el-empty v-else description="还没有已发布的助手" :image-size="70" />
        </div>
      </aside>
    </transition>
  </teleport>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import ChatPanel from './chat-panel.vue'
import * as chatApi from '@/api/ai/chat-api'
import * as assistantApi from '@/api/ai/assistant-api'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** 基础宽度 */
  baseWidth: { type: Number, default: 600 }
})
const emit = defineEmits(['update:open', 'cite-click'])

const historyOpen = ref(false)
const sessions = ref([])
const activeSession = ref('')
const assistantCode = ref('')
const assistants = ref([])
const panelKey = ref(0)

/** 历史展开时加宽，但不压缩聊天区：历史是浮层覆盖 */
const drawerWidth = computed(() => props.baseWidth)

/** localStorage 键：记住每个助手最后一次打开的会话 */
const SESSION_KEY = 'ai_last_session'

watch(
  () => props.open,
  async (v) => {
    if (v) {
      await loadAssistants()
      await loadSessions()
      await restoreRecentSession()
      // 换会话后必须重建面板，否则 chat-panel 仍持有旧 sessionId
      panelKey.value++
    }
  },
  { immediate: true }
)

async function loadAssistants() {
  try {
    const res = await assistantApi.getAssistantPage({ current: 1, size: 100, status: 'published' })
    assistants.value = res.data?.records || []
    if (!assistants.value.length) {
      assistantCode.value = ''
      return
    }
    if (assistants.value.length === 1) {
      assistantCode.value = assistants.value[0].code
      return
    }
    // 多个：优先上次使用，失效则第一个
    const remembered = localStorage.getItem('ai_last_assistant')
    const hit = assistants.value.find((a) => a.code === remembered)
    assistantCode.value = hit ? hit.code : assistants.value[0].code
  } catch (e) {
    assistants.value = []
  }
}

async function loadSessions() {
  try {
    const res = await chatApi.getSessionPage({ current: 1, size: 50 })
    sessions.value = res.data?.records || []
  } catch (e) {
    sessions.value = []
  }
}

/**
 * 打开抽屉时自动续上最近一次对话。
 * <p>
 * 为什么按"当前助手"而不是全局最近：会话属于某个助手，切到别的助手却恢复
 * 它的历史会话，用户会看到"上下文对不上"。
 * 优先用 localStorage 记住的上次会话（同一助手内），失效则取该助手最近一条。
 */
async function restoreRecentSession() {
  if (!assistantCode.value) return
  const remembered = localStorage.getItem(SESSION_KEY)
  // 记住的会话必须在当前助手名下，否则丢弃
  const hit = remembered
    ? sessions.value.find((s) => s.id === remembered && s.assistantId === assistantIdOf(assistantCode.value))
    : null
  if (hit) {
    activeSession.value = hit.id
    return
  }
  const sameAssistant = sessions.value.filter(
    (s) => !s.assistantId || s.assistantId === assistantIdOf(assistantCode.value)
  )
  // 列表按 lastActiveAt 倒序，第一条就是最近
  if (sameAssistant.length) {
    activeSession.value = sameAssistant[0].id
    localStorage.setItem(SESSION_KEY, sameAssistant[0].id)
  }
}

/** assistantCode → id；找不到时返回 null（此时按"不限助手"匹配） */
function assistantIdOf(code) {
  const a = assistants.value.find((x) => x.code === code)
  return a ? a.id : null
}

function toggleHistory() {
  historyOpen.value = !historyOpen.value
}

function close() {
  emit('update:open', false)
}

function newChat() {
  activeSession.value = ''
  localStorage.removeItem(SESSION_KEY)
  panelKey.value++
  historyOpen.value = false
}

function openSession(s) {
  activeSession.value = s.id
  localStorage.setItem(SESSION_KEY, s.id)
  panelKey.value++
  historyOpen.value = false
}

function onSessionCreated(id) {
  if (!id) return
  localStorage.setItem(SESSION_KEY, id)
  if (!sessions.value.find((x) => x.id === id)) {
    sessions.value.unshift({ id, title: '新对话', lastActiveAt: new Date().toISOString() })
  }
}

function onAssistantChange(code) {
  assistantCode.value = code
  localStorage.setItem('ai_last_assistant', code)
  // 换助手 = 换上下文
  activeSession.value = ''
  localStorage.removeItem(SESSION_KEY)
  panelKey.value++
}

function shortTime(t) {
  if (!t) return ''
  return String(t).slice(5, 16)
}
</script>

<style lang="scss" scoped>
.ai-drawer-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.28);
  z-index: 2000;
}

.ai-drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 2001;
  display: flex;
  flex-direction: column;
  background: var(--el-bg-color);
  box-shadow: -4px 0 16px rgba(0, 0, 0, 0.12);
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;

  .head-left {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .head-title {
    font-weight: 600;
    font-size: 14px;
  }
}

.history-panel {
  position: absolute;
  top: 48px;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--el-bg-color);
  z-index: 10;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--el-border-color-lighter);
  padding: 8px 0;

  .history-actions {
    padding: 0 12px 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .history-scroll {
    flex: 1;
  }

  .history-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 14px;
    cursor: pointer;
    border-bottom: 1px solid var(--el-border-color-extra-light);

    &:hover {
      background: var(--el-fill-color-light);
    }

    &.active {
      background: var(--el-color-primary-light-9);
    }

    .h-title {
      font-size: 13px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .h-time {
      font-size: 11px;
      color: var(--el-text-color-secondary);
    }
  }
}

.drawer-body {
  flex: 1;
  min-height: 0;
  position: relative;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-right-enter-active,
.slide-right-leave-active {
  transition: transform 0.25s ease;
}
.slide-right-enter-from,
.slide-right-leave-to {
  transform: translateX(100%);
}
</style>
