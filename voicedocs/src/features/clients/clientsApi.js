import { api, readJson } from '../../lib/api'
import { logsbeeApi } from '../../lib/logsbeeApi'
export const get = (path, params, options) => readJson(path, params, options)
export const post = async (path, data) => (await api.post(path, data)).data
export const patch = async (path, data) => (await api.patch(path, data)).data
export const remove = async (path) => (await api.delete(path)).data
export const put = async (path, data) => (await api.put(path, data)).data
export const members = async (page, search) => (await logsbeeApi.get('/users/assignment-members', { params: { page, page_size: 10, search } })).data
export const member = async (id) => (await logsbeeApi.get('/users/membership/' + id)).data
export function can(user, permission) {
  return Boolean(user?.account_id && user?.account?.id === user.account_id && user?.account?.is_active && !user?.account?.is_deleted &&
    ((user.role?.is_system_role === true && user.role?.name?.trim().toLowerCase() === 'admin') || user.permission_codes?.includes(permission)))
}
export function notify(type, title, message = '', category = 'general') {
  window.dispatchEvent(new CustomEvent('voicedocs:notification', { detail: { type, title, message, category } }))
}
