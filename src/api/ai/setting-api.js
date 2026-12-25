import baseRequest from '../base-request.js'

export const getTenantConfig = () => baseRequest('/ai/tenantcfg/detail')
export const saveFloating = (data) => baseRequest('/ai/tenantcfg/floating/save', data, 'post')
export const initTenant = () => baseRequest('/ai/tenantcfg/init', {}, 'post')

export const getQuotaUsage = () => baseRequest('/ai/quota/usage')
export const getQuotaUserPage = (data) => baseRequest('/ai/quota/user/page', data)
export const saveQuotaUser = (data) => baseRequest('/ai/quota/user/save', data, 'post')
export const deleteQuotaUser = (ids) => baseRequest('/ai/quota/user/delete', ids, 'post')
