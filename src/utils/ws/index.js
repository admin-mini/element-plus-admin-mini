import { WebSocketClient, WS_STATUS } from './client'

/**
 * WebSocket 统一出口
 *
 * 默认创建名为 default 的全局单例连接（wsClient），业务方直接使用 wsClient。
 * 需要第二条连接（如通知通道）时用 registerWebSocket(name, options) 注册，
 * 注册后由 App.vue 的 connectAll/disconnectAll 统一管理登录态。
 */

/** 实例注册表：name -> WebSocketClient */
const registry = new Map()

/** 当前登录 token，用于后注册的连接自动补齐 */
let currentToken = ''

export const wsClient = new WebSocketClient({ name: 'default' })
registry.set('default', wsClient)

/**
 * 注册一条新的连接（同名已存在则直接返回）
 * @param {string} name 连接名，用于 getWebSocket(name) 与日志区分
 * @param {object} [options] 实例配置，键：enable/url/devPort/client/reconnect/reconnectDelay/reconnectMaxDelay/maxRetry/requestTimeout
 * @returns {WebSocketClient}
 */
export function registerWebSocket(name, options = {}) {
  if (registry.has(name)) return registry.get(name)
  const client = new WebSocketClient({ ...options, name })
  registry.set(name, client)
  if (currentToken) client.connect(currentToken)
  return client
}

/**
 * 取连接实例
 * @param {string} [name='default'] 未注册时回落到默认单例
 * @returns {WebSocketClient}
 */
export function getWebSocket(name = 'default') {
  return registry.get(name) || wsClient
}

/** 记录 token 并让所有已注册连接建连（登录成功 / 刷新恢复会话时调用） */
export function connectAll(token) {
  currentToken = token || ''
  if (!currentToken) return
  registry.forEach((client) => client.connect(currentToken))
}

/** 断开所有已注册连接（退出登录时调用） */
export function disconnectAll() {
  currentToken = ''
  registry.forEach((client) => client.disconnect())
}

export { WebSocketClient, WS_STATUS }

export default wsClient
