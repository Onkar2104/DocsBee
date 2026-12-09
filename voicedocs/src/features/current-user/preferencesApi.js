import { api, readJson } from '../../lib/api'

export async function fetchUserPreferences() {
  return readJson('/preferences/')
}

export async function updateUserPreferences(payload) {
  const response = await api.put('/preferences/', payload)
  window.dispatchEvent(new CustomEvent('voicedocs:preferences-updated'))
  return response.data
}
