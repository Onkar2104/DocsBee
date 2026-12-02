import { api } from '../../lib/api'

export async function fetchOrganizationAiPolicy() {
  const response = await api.get('/organization/ai-policy/')
  return response.data
}

export async function updateOrganizationAiPolicy(enabled) {
  if (typeof enabled !== 'boolean') throw new TypeError('AI policy must be a boolean')
  const response = await api.put('/organization/ai-policy/', { external_ai_enabled: enabled })
  window.dispatchEvent(new CustomEvent('voicedocs:ai-policy-updated'))
  return response.data
}
