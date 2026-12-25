<template>
  <div class="ai-chat-panel" :class="[`mode-${mode}`]" :style="{ height }">
    <div v-if="showHeader" class="panel-header">
      <slot name="header">
        <span class="title">{{ assistantName }}</span>
        <span v-if="preview" class="preview-tag">预览版，未发布</span>
      </slot>
    </div>

    <div class="panel-body" ref="bodyRef">
      <div v-if="!messages.length" class="empty">
        <slot name="empty">
          <el-empty :description="emptyText" :image-size="70" />
          <div v-if="suggestions.length" class="suggestions">
            <el-button v-for="s in suggestions" :key="s" size="small" round @click="handleSend(s)">
              {{ s }}
            </el-button>
          </div>
        </slot>
      </div>

      <div v-for="(m, i) in messages" :key="i" class="msg" :class="m.role">
        <ai-avatar
          v-if="m.role === 'assistant'"
          :src="assistantAvatar"
          :name="assistantName"
          :size="28"
          class="msg-avatar"
        />
        <div class="bubble">
          <div v-if="m.role === 'assistant'" class="md" v-html="renderMarkdown(m.content)" @click="handleMdClick" />
          <div v-else class="plain">{{ m.content }}</div>

          <div v-if="m.status === 'rejected'" class="status-warn reject">
            <el-icon class="warn-icon"><WarningFilled /></el-icon>
            {{ rejectHint(m.rejectReason) }}
          </div>
          <div v-if="m.status === 'failed'" class="status-err">
            {{ m.errorMessage || '回答失败，请重试' }}
          </div>
          <div v-if="m.status === 'interrupted'" class="status-warn">
            回答中断
            <el-link type="primary" :underline="false" @click="regenerate">重新生成</el-link>
          </div>
          <div v-if="m.truncated" class="status-warn">
            <el-icon class="warn-icon"><WarningFilled /></el-icon>
            回答较长已截断
            <el-link v-if="!streaming" type="primary" :underline="false" @click="handleContinue">
              继续输出
            </el-link>
          </div>

          <div v-if="m.citations && m.citations.length" class="cites">
            <el-tag
              v-for="c in m.citations"
              :key="c.n"
              size="small"
              class="cite"
              @click="openCitation(c)"
            >
              [{{ c.n }}] {{ citeLabel(c) }}
            </el-tag>
          </div>
        </div>
      </div>

      <div v-if="streaming && !lastHasContent" class="typing"><span /><span /><span /></div>
    </div>

    <citation-drawer v-model="citeDrawerOpen" :citation="activeCitation" />

    <div class="panel-footer">
      <slot name="footer-before" />

      <div class="composer" :class="{ focused }">
        <el-input
          ref="inputRef"
          v-model="input"
          type="textarea"
          :autosize="{ minRows: 1, maxRows: 6 }"
          resize="none"
          maxlength="4000"
          :placeholder="placeholder"
          :disabled="disabled"
          class="composer-input"
          @focus="focused = true"
          @blur="focused = false"
          @keydown.enter.exact.prevent="handleSend()"
        />

        <div class="composer-bar">
          <div class="bar-left">
            <el-popover
              v-if="assistants.length > 1"
              placement="top-start"
              :width="220"
              trigger="click"
            >
              <template #reference>
                <div class="assistant-pick">
                  <ai-avatar :src="assistantAvatar" :name="assistantName" :size="20" />
                  <span class="pick-name">{{ assistantName }}</span>
                  <el-icon class="pick-arrow"><ArrowUp /></el-icon>
                </div>
              </template>
              <div class="pick-list">
                <div
                  v-for="a in assistants"
                  :key="a.code"
                  class="pick-item"
                  :class="{ active: a.code === assistantCode }"
                  @click="switchAssistant(a)"
                >
                  <ai-avatar :src="a.avatarUrl" :name="a.name" :size="22" />
                  <span>{{ a.name }}</span>
                </div>
              </div>
            </el-popover>
            <div v-else class="assistant-static">
              <ai-avatar :src="assistantAvatar" :name="assistantName" :size="20" />
              <span class="pick-name">{{ assistantName }}</span>
            </div>
          </div>

          <div class="bar-right">
            <span class="counter">{{ input.length }} / 4000</span>
            <el-button v-if="streaming" class="send-btn stop" circle @click="stop">
              <el-icon><VideoPause /></el-icon>
            </el-button>
            <el-button
              v-else
              class="send-btn"
              type="primary"
              circle
              :disabled="disabled || !input.trim()"
              @click="handleSend()"
            >
              <el-icon><Promotion /></el-icon>
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, watch, onMounted } from 'vue'
import { useAiChat } from '@/utils/ai/use-ai-chat'
import * as chatApi from '@/api/ai/chat-api'
import AiAvatar from './ai-avatar.vue'
import CitationDrawer from './citation-drawer.vue'
import { renderMarkdown } from '@/utils/ai/markdown'
import message from '@/utils/message'

const props = defineProps({
  assistantCode: { type: String, required: true },
  sessionId: { type: String, default: '' },
  height: { type: String, default: '100%' },
  mode: { type: String, default: 'normal' },
  title: { type: String, default: 'AI 助手' },
  preview: { type: Boolean, default: false },
  assistantId: { type: [String, Number], default: null },
  showHeader: { type: Boolean, default: true },
  disabled: { type: Boolean, default: false },
  emptyText: { type: String, default: '有什么可以帮你的？' },
  placeholder: { type: String, default: '输入问题，Enter 发送，Shift+Enter 换行' },
  suggestions: { type: Array, default: () => [] },
  assistants: { type: Array, default: () => [] }
})

const emit = defineEmits([
  'update:sessionId',
  'update:assistantCode',
  'done',
  'error',
  'cite-click'
])

const input = ref('')
const focused = ref(false)
/** 引用抽屉：点击引用标签时打开，展示片段原文与文档全文 */
const citeDrawerOpen = ref(false)
const activeCitation = ref(null)
const bodyRef = ref()
const inputRef = ref()

const { messages, sessionId, streaming, error, send, stop, regenerate, loadHistory } =
  useAiChat({
    assistantCode: props.assistantCode,
    sessionId: props.sessionId,
    preview: props.preview,
    assistantId: props.assistantId
  })

const current = computed(
  () => props.assistants.find((a) => a.code === props.assistantCode) || null
)
const assistantName = computed(() => current.value?.name || props.title || 'AI 助手')
const assistantAvatar = computed(() => current.value?.avatarUrl || '')
const lastHasContent = computed(() => {
  const last = messages.value[messages.value.length - 1]
  return !!(last && last.content)
})

/**
 * 拒答提示文案：后端只给原因码，文案在前端，
 * 这样同一段话术可以按容器（浮窗/页面）调整，不用改后端配置。
 */
const REJECT_HINTS = {
  sensitive: '问题涉及敏感内容，已拒绝回答',
  out_of_scope: '这个问题超出了知识范围，只能回答与现有资料相关的问题',
  no_retrieval: '未在知识库中检索到相关依据'
}
function rejectHint(reason) {
  return REJECT_HINTS[reason] || '未检索到相关依据'
}

watch(() => error.value, (e) => e && emit('error', e))
watch(() => messages.value.length, () => nextTick(scrollToBottom))
watch(() => messages.value[messages.value.length - 1]?.content, () => nextTick(scrollToBottom))

onMounted(async () => {
  if (props.sessionId) {
    try {
      const res = await chatApi.getMessageList(props.sessionId)
      loadHistory(res.data || [])
      nextTick(scrollToBottom)
    } catch (e) {
      console.warn('[ai-chat] 加载历史失败', e)
    }
  }
})

function scrollToBottom() {
  const el = bodyRef.value
  if (el) el.scrollTop = el.scrollHeight
}

async function handleSend(text) {
  const content = (text ?? input.value).trim()
  if (!content) return
  input.value = ''
  await send(content)
  emit('update:sessionId', sessionId.value)
  const last = messages.value[messages.value.length - 1]
  if (last && last.status !== 'streaming') emit('done', last)
}

async function handleContinue() {
  const last = messages.value[messages.value.length - 1]
  if (last) last.truncated = false
  await handleSend('请从断点处继续输出剩余内容，不要重复已输出的部分。')
}

function switchAssistant(a) {
  if (a.code === props.assistantCode) return
  emit('update:assistantCode', a.code)
}

/**
 * 引用标签文案。
 * 同一文档常被切成多段，一次回答会命中同文档的多个切片，
 * 只显示文档名会出现「[1] 手册 / [2] 手册 / [3] 手册」，无法区分。
 * 这里补上段号：「手册 · 段 3」。
 */
function citeLabel(c) {
  const title = c.title || '文档'
  return c.seq > 0 ? `${title} · 段 ${c.seq}` : title
}

/**
 * 消息区点击代理：处理代码复制与引用角标跳转。
 * v-html 渲染的内容无法绑定 Vue 事件，只能在容器上做事件委托。
 */
function handleMdClick(e) {
  const copyBtn = e.target.closest('[data-copy]')
  if (copyBtn) {
    const block = copyBtn.closest('.code-block')
    const codeEl = block?.querySelector('code')
    if (codeEl) copyText(codeEl.textContent)
    return
  }
  // 角标 [n]：找到当前消息里对应的引用，向上抛出
  const refEl = e.target.closest('.ref')
  if (refEl) {
    const n = Number(refEl.dataset.ref)
    const msgEl = (refEl.closest('.msg') || refEl.closest('.bubble'))
    // 通过消息内容反查（v-html 无 DOM 绑定），用当前消息列表里最后一条 assistant
    const target = [...messages.value].reverse().find((m) => m.citations?.some((c) => c.n === n))
    const citation = target?.citations?.find((c) => c.n === n)
    if (citation) openCitation(citation)
    else if (msgEl) openCitation({ n })
  }
}

/**
 * 打开引用详情抽屉。
 * 同时对外抛 cite-click，保留宿主页面自定义处理的能力（例如跳转到知识库）。
 */
function openCitation(c) {
  if (!c) return
  activeCitation.value = c
  // 没有 chunkId 时打开只会显示"不存在"，直接忽略
  if (c.chunkId) citeDrawerOpen.value = true
  emit('cite-click', c)
}

/** 复制文本：优先 Clipboard API，非 HTTPS 环境回退 execCommand。 */
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    message.success('已复制')
  } catch (err) {
    message.warning('复制失败，请手动选择')
  }
}
</script>

<style lang="scss" scoped>
.ai-chat-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--el-bg-color);
  overflow: hidden;

  &.mode-compact {
    border-radius: 0;
  }
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-weight: 600;
  flex-shrink: 0;

  .preview-tag {
    font-size: 12px;
    font-weight: normal;
    color: var(--el-color-warning);
  }
}

.panel-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  min-height: 0;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 40px;

  .suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
  }
}

.msg {
  display: flex;
  gap: 8px;
  margin-bottom: 14px;

  &.user {
    justify-content: flex-end;

    .bubble {
      background: var(--el-color-primary-light-9);
      border-top-right-radius: 2px;
    }
  }

  .msg-avatar {
    margin-top: 2px;
  }

  .bubble {
    max-width: 82%;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--el-fill-color-light);
    word-break: break-word;
    line-height: 1.65;
    font-size: 14px;
  }

  .md :deep(.ref) {
    color: var(--el-color-primary);
    font-weight: 600;
    cursor: pointer;
  }

  .md :deep(code.inline) {
    background: var(--el-fill-color);
    padding: 1px 4px;
    border-radius: 3px;
    font-size: 13px;
  }

  /* 代码块：语言标签条 + 可横向滚动的 pre，保留缩进 */
  .md :deep(.code-block) {
    margin: 8px 0;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    overflow: hidden;
    background: var(--el-fill-color-blank);
  }

  .md :deep(.code-head) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 10px;
    background: var(--el-fill-color-light);
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .md :deep(.code-copy) {
    padding: 1px 8px;
    border: 1px solid var(--el-border-color);
    border-radius: 4px;
    background: transparent;
    color: var(--el-text-color-regular);
    font-size: 12px;
    cursor: pointer;

    &:hover {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary);
    }
  }

  .md :deep(pre) {
    margin: 0;
    padding: 10px 12px;
    overflow-x: auto;

    code {
      background: transparent;
      padding: 0;
      font-family: var(--el-font-family-mono, monospace);
      font-size: 13px;
      line-height: 1.6;
      white-space: pre;
    }
  }

  .md :deep(p) {
    margin: 0 0 6px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  .md :deep(ul),
  .md :deep(ol) {
    margin: 4px 0 8px;
    padding-left: 20px;
  }

  .md :deep(h3),
  .md :deep(h4) {
    margin: 10px 0 6px;
    font-size: 15px;
  }
}

.status-warn {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-color-warning);
  display: flex;
  align-items: center;
  gap: 4px;

  .warn-icon {
    font-size: 13px;
  }

  &.reject {
    color: var(--el-text-color-secondary);
  }
}

.status-err {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-color-danger);
}

.cites {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;

  .cite {
    cursor: pointer;
  }
}

.typing {
  display: flex;
  gap: 4px;
  padding: 6px 12px;

  span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--el-text-color-placeholder);
    animation: blink 1.2s infinite;

    &:nth-child(2) { animation-delay: 0.2s; }
    &:nth-child(3) { animation-delay: 0.4s; }
  }
}

@keyframes blink {
  0%, 80%, 100% { opacity: 0.3; }
  40% { opacity: 1; }
}

.panel-footer {
  padding: 10px 14px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;
}

.composer {
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  background: var(--el-bg-color);
  transition: border-color 0.2s;
  padding: 6px 6px 6px 10px;

  &.focused {
    border-color: var(--el-color-primary);
  }

  :deep(.composer-input .el-textarea__inner) {
    border: 0;
    box-shadow: none;
    padding: 2px 0 6px;
    background: transparent;
    font-size: 14px;
    line-height: 1.6;
  }
}

.composer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.bar-left {
  min-width: 0;
}

.assistant-pick,
.assistant-static {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px 2px 4px;
  border-radius: 14px;
  max-width: 200px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.assistant-pick {
  cursor: pointer;

  &:hover {
    background: var(--el-fill-color-light);
  }
}

.pick-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pick-arrow {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.pick-list {
  max-height: 260px;
  overflow-y: auto;

  .pick-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 8px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;

    &:hover {
      background: var(--el-fill-color-light);
    }

    &.active {
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
    }
  }
}

.bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;

  .counter {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
    font-variant-numeric: tabular-nums;
  }
}

.send-btn {
  width: 30px;
  height: 30px;

  &.stop {
    background: var(--el-color-danger);
    border-color: var(--el-color-danger);
    color: #fff;
  }
}
</style>
