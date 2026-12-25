import baseRequest from '../base-request.js'

export const getKbList = () => baseRequest('/ai/kb/list')
export const addKb = (data) => baseRequest('/ai/kb/add', data, 'post')
export const editKb = (data) => baseRequest('/ai/kb/edit', data, 'post')
export const deleteKb = (ids) => baseRequest('/ai/kb/delete', ids, 'post')

export const getDocPage = (data) => baseRequest('/ai/doc/page', data)
export const getDocStatus = (docId) => baseRequest('/ai/doc/status', { docId })
export const deleteDoc = (ids) => baseRequest('/ai/doc/delete', ids, 'post')
export const probeDoc = (docId) => baseRequest('/ai/doc/probe', { docId })
export const pasteDoc = (data) => baseRequest('/ai/doc/paste', data, 'post')

/** 取文档原文（编辑回显） */
export const getDocContent = (docId) => baseRequest('/ai/doc/content', { docId })

/** 编辑文档并重新解析（文件类与粘贴类都支持） */
export const editDoc = (data) => baseRequest('/ai/doc/edit', data, 'post')

/** 上传文件（multipart）。表单字段：kbId + file */
export const uploadDoc = (kbId, file) => {
  const fd = new FormData()
  fd.append('kbId', kbId)
  fd.append('file', file)
  return baseRequest('/ai/doc/upload', fd, 'post')
}
