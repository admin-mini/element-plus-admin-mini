import { ref, onBeforeUnmount } from 'vue'
import { streamChat } from './sse-client'

/**
 * 对话状态机。四种容器（页面/浮窗/抽屉/内嵌）共用这一份逻辑，
 * 避免出现"浮窗能重试、页面不能"这类不一致。
 */
export function useAiChat(options = {}) {
  const messages = ref([])
  const sessionId = ref(options.sessionId || '')
  const streaming = ref(false)
  const error = ref(null)
  const citations = ref([])
  let aborter = null
  let retryCount = 0

  const reset = () => {
    messages.value = []
    sessionId.value = options.sessionId || ''
    citations.value = []
    error.value = null
  }

  /**
   * 发送一条问题。
   * 断线策略：未收到 delta 可重试 3 次；已收到 delta 后不自动重试（会重复半句）。
   */
  async function send(text) {
    const content = (text || '').trim()
    if (!content || streaming.value) return

    messages.value.push({ role: 'user', content, status: 'ok' })
    const assistant = {
      role: 'assistant',
      content: '',
      status: 'streaming',
      citations: [],
      rejectReason: '',
      errorMessage: ''
    }
    messages.value.push(assistant)
    streaming.value = true
    error.value = null
    retryCount = 0

    await runStream(content, assistant, false)
  }

  async function runStream(content, assistant, isRetry) {
    let gotDelta = false

    try {
      const handle = await streamChat(
        {
          assistantCode: options.assistantCode,
          assistantId: options.preview ? options.assistantId : undefined,
          sessionId: options.preview ? undefined : (sessionId.value || undefined),
          content
        },
        {
          onMeta: (m) => {
            if (m.sessionId) sessionId.value = m.sessionId
            assistant.messageId = m.messageId
          },
          onCitation: (list) => {
            citations.value = list || []
            assistant.citations = list || []
          },
          onDelta: (t) => {
            if (t) {
              gotDelta = true
              assistant.content += t
            }
          },
          onDone: (d) => {
            assistant.status = d && d.rejected ? 'rejected' : 'ok'
            if (d && d.rejected) {
              assistant.content = d.message || assistant.content
              // 拒答原因：sensitive / out_of_scope / no_retrieval，前端据此给不同提示
              assistant.rejectReason = d.rejectReason || ''
            }
            assistant.usage = d && d.usage
            // finishReason=max_tokens 表示被截断
            assistant.truncated = !!(d && d.finishReason === 'max_tokens')
            streaming.value = false
          },
          onError: (code, message) => {
            assistant.status = 'failed'
            // 保留后端文案：配额耗尽/超时/密钥失效的提示完全不同，
            // 统一显示"回答失败"会让用户反复重试，找不到真正原因。
            assistant.errorMessage = message || ''
            error.value = { code, message }
            streaming.value = false
          },
          onInterrupted: () => {
            if (!gotDelta && retryCount < 3) {
              retryCount++
              assistant.content = ''
              setTimeout(() => runStream(content, assistant, true), 1000 * retryCount)
              return
            }
            assistant.status = gotDelta ? 'interrupted' : 'failed'
            streaming.value = false
          }
        }
      , { preview: !!options.preview }
      )
      aborter = handle
    } catch (e) {
      assistant.status = 'failed'
      error.value = { code: 0, message: e.message || '请求失败' }
      streaming.value = false
    }
  }

  function stop() {
    aborter?.abort?.()
    streaming.value = false
    const last = messages.value[messages.value.length - 1]
    if (last && last.status === 'streaming') last.status = 'interrupted'
  }

  /** 删掉最后一条助手消息，重发上一条用户问题。 */
  function regenerate() {
    if (streaming.value) return
    const lastUser = [...messages.value].reverse().find((m) => m.role === 'user')
    if (!lastUser) return
    while (messages.value.length && messages.value[messages.value.length - 1].role !== 'user') {
      messages.value.pop()
    }
    const content = messages.value.pop()?.content
    if (content) send(content)
  }

  function loadHistory(list) {
    messages.value = (list || []).map((m) => ({
      role: m.role,
      content: m.content,
      status: m.status || 'ok',
      citations: m.citations || [],
      rejectReason: m.rejectReason || ''
    }))
    const last = messages.value[messages.value.length - 1]
    if (last?.citations?.length) citations.value = last.citations
  }

  onBeforeUnmount(() => aborter?.abort?.())

  return {
    messages,
    sessionId,
    streaming,
    error,
    citations,
    send,
    stop,
    regenerate,
    reset,
    loadHistory
  }
}
