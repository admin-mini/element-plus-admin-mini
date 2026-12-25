import baseRequest from '../base-request.js'

export const getSessionPage = (data) => baseRequest('/ai/chat/session/page', data)
export const getMessageList = (sessionId) => baseRequest('/ai/chat/message/list', { sessionId })
export const deleteSession = (sessionId) => baseRequest('/ai/chat/session/delete', { sessionId }, 'post')
export const renameSession = (sessionId, title) =>
  baseRequest('/ai/chat/session/rename', { sessionId, title }, 'post')

/** 引用详情：片段原文 + 文档全文（点击引用标签时打开抽屉） */
export const getCitationDetail = (chunkId) =>
  baseRequest('/ai/chat/citation/detail', { chunkId })
