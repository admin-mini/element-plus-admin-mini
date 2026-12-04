import { getCurrentInstance, onBeforeUnmount, readonly, ref } from 'vue'
import { getWebSocket } from './index'

/**
 * 解析连接实例：支持传实例名、实例对象，或不传（默认单例）
 * @param {string|object} [target]
 * @returns {import('./client').WebSocketClient}
 */
function resolveClient(target) {
  if (!target) return getWebSocket('default')
  if (typeof target === 'string') return getWebSocket(target)
  return target
}

/**
 * WebSocket hook：在任意页面拿到连接状态与统一发送方法
 * 只解绑当前组件监听，不会关闭全局连接
 * @param {string|object} [target] 连接实例名或实例，省略时使用默认单例
 */
export function useWebSocket(target) {
  const client = resolveClient(target)
  const status = ref(client.status)
  const isConnected = ref(client.isConnected)

  const off = client.onStatus((s) => {
    status.value = s
    isConnected.value = client.isConnected
  })

  if (getCurrentInstance()) {
    onBeforeUnmount(off)
  }

  return {
    status: readonly(status),
    isConnected: readonly(isConnected),
    connect: (token) => client.connect(token),
    reconnect: () => client.reconnect(),
    disconnect: () => client.disconnect(),
    send: (type, action, content) => client.send(type, action, content),
    request: (type, action, content, timeout) => client.request(type, action, content, timeout)
  }
}

/**
 * 订阅指定 type 的消息，组件销毁时自动取消订阅
 * @param {string|string[]} type 消息类型，'*' 表示全部
 * @param {(msg: object) => void} handler
 * @param {string|object} [target] 连接实例名或实例，省略时使用默认单例
 * @returns {() => void} 取消订阅
 */
export function useWebSocketMessage(type, handler, target) {
  const off = resolveClient(target).subscribe(type, handler)
  if (getCurrentInstance()) {
    onBeforeUnmount(off)
  }
  return off
}

export default useWebSocket
