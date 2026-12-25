<template>
  <div class="admin-view chat-page">
    <el-row :gutter="12" class="full-height">
      <el-col :span="6">
        <div class="session-side">
          <div class="side-head">
            <span>会话</span>
            <el-button link type="primary" icon="plus" @click="newChat">新对话</el-button>
          </div>
          <el-scrollbar height="calc(100vh - 260px)">
            <div
              v-for="s in sessions"
              :key="s.id"
              class="session-item"
              :class="{ active: s.id === activeSession }"
              @click="openSession(s)"
            >
              <div class="title-row">
                <el-input
                  v-if="editingId === s.id"
                  ref="renameInput"
                  v-model="editingTitle"
                  size="small"
                  maxlength="200"
                  @click.stop
                  @keyup.enter="confirmRename(s)"
                  @keyup.esc="cancelRename"
                  @blur="confirmRename(s)"
                />
                <span v-else class="title">{{ s.title || '未命名会话' }}</span>
              </div>
              <div class="meta-row">
                <span class="time">{{ shortTime(s.lastActiveAt) }}</span>
                <el-dropdown
                  v-if="editingId !== s.id"
                  trigger="click"
                  @command="(c) => handleSessionCommand(c, s)"
                  @click.stop
                >
                  <el-icon class="more" @click.stop><MoreFilled /></el-icon>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item command="rename">重命名</el-dropdown-item>
                      <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
            </div>
          </el-scrollbar>
        </div>
      </el-col>

      <el-col :span="18">
        <div v-if="!assistantCode" class="no-assistant">
          <el-empty description="还没有已发布的助手，请先到「助手管理」发布一个" />
        </div>
        <chat-panel
          v-else
          :key="panelKey"
          ref="panelRef"
          :assistant-code="assistantCode"
          :session-id="activeSession"
          :height="panelHeight"
          :assistants="assistants"
          :suggestions="suggestions"
          @update:session-id="onSessionCreated"
          @update:assistant-code="onAssistantChange"
          @cite-click="handleCite"
        />
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import ChatPanel from '@/components/ai-chat/chat-panel.vue'
import * as chatApi from '@/api/ai/chat-api'
import * as assistantApi from '@/api/ai/assistant-api'
import message from '@/utils/message'

const route = useRoute()
const sessions = ref([])
const activeSession = ref('')
const assistantCode = ref('')
const assistants = ref([])
const panelKey = ref(0)
const panelRef = ref()

// 会话重命名
const editingId = ref('')
const editingTitle = ref('')
const renameInput = ref()

const panelHeight = 'calc(100vh - 190px)'

const suggestions = ['你可以做什么']

onMounted(async () => {
  await loadAssistants()
  await loadSessions()
})

/**
 * 加载已发布助手列表。
 * 只有一个时自动选中且不显示选择器（不打扰用户）；
 * 多个时保留上次选择（localStorage），没有则选第一个。
 */
async function loadAssistants() {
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
  // 多个：优先 URL 参数 → 本地记忆 → 第一个
  const fromQuery = route.query.assistant
  const remembered = localStorage.getItem('ai_last_assistant')
  const hit = assistants.value.find(
    (a) => a.code === fromQuery || a.code === remembered
  )
  assistantCode.value = hit ? hit.code : assistants.value[0].code
}

async function loadSessions() {
  try {
    const res = await chatApi.getSessionPage({ current: 1, size: 50 })
    sessions.value = res.data?.records || []
  } catch (e) {
    sessions.value = []
  }
}

function newChat() {
  activeSession.value = ''
  panelKey.value++
}

function openSession(s) {
  if (editingId.value) return
  activeSession.value = s.id
  // 切换会话要重新挂载，让 panel 用新的 sessionId 拉历史
  panelKey.value++
}

async function handleSessionCommand(command, s) {
  if (command === 'rename') {
    startRename(s)
  } else if (command === 'delete') {
    try {
      await message.syncConfirm(`确定删除会话「${s.title || '未命名会话'}」及其全部消息？`, () =>
        chatApi.deleteSession(s.id)
      )
      message.success('已删除')
      if (activeSession.value === s.id) {
        activeSession.value = ''
        panelKey.value++
      }
      await loadSessions()
    } catch (e) {
      /* 用户取消 */
    }
  }
}

function startRename(s) {
  editingId.value = s.id
  editingTitle.value = s.title || ''
  nextTick(() => renameInput.value?.[0]?.focus?.())
}

function cancelRename() {
  editingId.value = ''
  editingTitle.value = ''
}

async function confirmRename(s) {
  if (editingId.value !== s.id) return
  const title = (editingTitle.value || '').trim()
  const old = (s.title || '').trim()
  // 没改或清空：直接退出，不发请求（空标题会被后端拒绝）
  if (!title || title === old) {
    cancelRename()
    return
  }
  try {
    await chatApi.renameSession(s.id, title)
    s.title = title
    message.success('已重命名')
  } finally {
    cancelRename()
  }
}

function onAssistantChange(code) {
  assistantCode.value = code
  localStorage.setItem('ai_last_assistant', code)
  activeSession.value = ''
  panelKey.value++
  loadSessions()
}

function onSessionCreated(id) {
  if (id && !sessions.value.find((x) => x.id === id)) {
    sessions.value.unshift({ id, title: '新对话', lastActiveAt: new Date().toISOString() })
  }
}

function shortTime(t) {
  if (!t) return ''
  return String(t).slice(5, 16)
}

function handleCite(c) {
  console.log('[cite]', c)
}
</script>

<style lang="scss" scoped>
.chat-page {
  .full-height {
    height: calc(100vh - 150px);
  }
}

.session-side {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  height: calc(100vh - 190px);
  overflow: hidden;

  .side-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    font-weight: 600;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .session-item {
    padding: 10px 12px;
    cursor: pointer;
    border-bottom: 1px solid var(--el-border-color-extra-light);
    display: flex;
    flex-direction: column;
    gap: 2px;

    &:hover {
      background: var(--el-fill-color-light);
    }

    .title-row {
      min-width: 0;
    }

    .meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .more {
      font-size: 14px;
      color: var(--el-text-color-placeholder);
      cursor: pointer;
      opacity: 0;
      transition: opacity 0.15s;

      &:hover {
        color: var(--el-color-primary);
      }
    }

    &:hover .more {
      opacity: 1;
    }
    &.active {
      background: var(--el-color-primary-light-9);
    }

    .title {
      font-size: 13px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .time {
      font-size: 11px;
      color: var(--el-text-color-secondary);
    }
  }
}

.no-assistant {
  padding-top: 100px;
}
</style>
