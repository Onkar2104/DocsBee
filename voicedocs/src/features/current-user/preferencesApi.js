import { api, readJson } from '../../lib/api'

export async function fetchUserPreferences({fresh=false}={}) {
  return readJson('/preferences/',undefined,{ttl:fresh?0:60000})
}

export async function updateUserPreferences(payload) {
  const response = await api.put('/preferences/', payload)
  window.dispatchEvent(new CustomEvent('voicedocs:preferences-updated'))
  return response.data
}
