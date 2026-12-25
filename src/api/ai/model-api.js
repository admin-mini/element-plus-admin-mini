import baseRequest from '../base-request.js'

const request = (url, data, method) => baseRequest('/ai/model/' + url, data, method)

export const getModelPage = (data) => request('page', data)
export const getModelList = (modelType) => request('list', { modelType })
export const getModelDetail = (id) => request('detail', { id })
export const saveModel = (data) => request('save', data, 'post')
export const deleteModel = (ids) => request('delete', { ids }, 'post')
export const probeModel = (data) => request('probe', data, 'post')

/** 知识库：触发整库向量化（异步） */
export const vectorizeKb = (kbId) => baseRequest('/ai/kb/vectorize', { kbId }, 'post')
