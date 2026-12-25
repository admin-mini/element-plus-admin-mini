import baseRequest from '../base-request.js'

const request = (url, data, method) => baseRequest('/ai/skill/' + url, data, method)

export const getSkillPage = (data) => request('page', data)
export const getSkillDetail = (name) => request('detail', { name })
export const saveSkill = (data) => request('save', data, 'post')
/** 助手向导第 3 步用：只返回可勾选的、本期支持的技能 */
export const getSelectableSkills = () => request('selectable')
