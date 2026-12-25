import SETTING from '@/utils/setting'
import { useSystemStore } from '@/stores/index'

/**
 * SSE 流式对话解析器。
 *
 * 为什么不用 EventSource：它只支持 GET，带不了请求体和 Token 头。
 * 为什么不用现有 EventSourcePolyfill：那是站内信的 GET + clientId 握手，模型不同。
 *
 * 注意三点：
 * 1. decoder.decode(value, { stream: true }) 不能省，否则中文会在缓冲区边界乱码
 * 2. 按 \n\n 切帧（Solon 的 SseEvent 每个字段以 \n 结尾，send 再补一个 \n）
 * 3. 心跳是 ": ping"，以冒号开头，直接忽略
 */
export async function streamChat(body, handlers = {}, opts = {}) {
  const systemStore = useSystemStore()
  const base = (SETTING.apiUrl || '/api/').replace(/\/$/, '')
  const controller = new AbortController()

  // 试聊走 /ai/assistant/preview：读草稿，不落库不计费
  const path = opts.preview ? '/ai/assistant/preview' : '/ai/chat/stream'
  const resp = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json;charset=UTF-8',
      Token: systemStore.state.token,
      'Tenant-Id': systemStore.state.tenantId
    },
    body: JSON.stringify(body),
    signal: controller.signal
  })

  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buf = ''
  let doneReceived = false

  const dispatch = (frame) => {
    let event = 'message'
    const dataLines = []
    for (const line of frame.split('\n')) {
      if (line.startsWith(':')) continue // 心跳
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
    }
    if (!dataLines.length) return
    let data
    try {
      data = JSON.parse(dataLines.join('\n'))
    } catch (e) {
      console.warn('[sse] 解析失败', dataLines)
      return
    }
    switch (event) {
      case 'meta':
        handlers.onMeta?.(data)
        break
      case 'citation':
        handlers.onCitation?.(data)
        break
      case 'delta':
        handlers.onDelta?.(data.t ?? '')
        break
      case 'done':
        doneReceived = true
        handlers.onDone?.(data)
        break
      case 'error':
        doneReceived = true
        handlers.onError?.(data.code, data.message)
        break
      default:
        break
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buf += decoder.decode(value, { stream: true })
      let idx
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const frame = buf.slice(0, idx)
        buf = buf.slice(idx + 2)
        if (frame.trim()) dispatch(frame)
      }
    }
    // 连接关闭但没收到 done/error → 视为中断
    if (!doneReceived) {
      handlers.onInterrupted?.()
    }
  } finally {
    try {
      reader.releaseLock()
    } catch (e) {
      /* ignore */
    }
  }

  return { abort: () => controller.abort(), controller }
}
