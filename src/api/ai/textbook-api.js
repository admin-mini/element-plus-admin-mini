import baseRequest from '../base-request.js'

const request = (url, data, method) => baseRequest('/ai/textbook/' + url, data, method)

export const getTextbookPage = (data) => request('page', data)
export const getTextbookDetail = (id) => request('detail', { id })
export const addTextbook = (data) => request('add', data, 'post')
export const editTextbook = (data) => request('edit', data, 'post')
export const toggleTextbook = (data) => request('toggle', data, 'post')
export const deleteTextbook = (ids) => request('delete', { ids }, 'post')
