import { api, readJson } from '../../lib/api'

export async function fetchUserPreferences({fresh=false}={}) {
  return readJson('/preferences/',undefined,{ttl:fresh?0:60000})
}

export async function updateUserPreferences(payload) {
  const response = await api.put('/preferences/', payload)
  window.dispatchEvent(new CustomEvent('voicedocs:preferences-updated'))
  return response.data
}

export async function fetchAiProcessingPreference({fresh=false}={}) {
  return readJson('/preferences/ai-processing',undefined,{ttl:fresh?0:30000})
}

export async function updateAiProcessingPreference(external_processing_enabled) {
  const response = await api.put('/preferences/ai-processing', { external_processing_enabled })
  window.dispatchEvent(new CustomEvent('voicedocs:ai-processing-updated'))
  return response.data
}
