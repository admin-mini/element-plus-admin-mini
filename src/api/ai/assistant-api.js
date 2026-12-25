import baseRequest from '../base-request.js'

const request = (url, data, method) => baseRequest('/ai/assistant/' + url, data, method)

export const getAssistantPage = (data) => request('page', data)
export const getAssistantDraft = (assistantId) => request('draft', { assistantId })
export const addAssistant = (data) => request('add', data, 'post')
export const saveAssistantDraft = (data) => request('draft/save', data, 'post')
export const deleteAssistant = (ids) => request('delete', { ids }, 'post')

export const compileAssistant = (assistantId) => request('compile', { assistantId }, 'post')
export const publishAssistant = (data) => request('publish', data, 'post')
export const rollbackAssistant = (data) => request('rollback', data, 'post')
export const getVersions = (assistantId) => request('versions', { assistantId })
