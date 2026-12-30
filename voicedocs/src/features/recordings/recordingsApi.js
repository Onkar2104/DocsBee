import { api, readJson, getReadSessionKey } from '../../lib/api'

export async function connectGoogleDrive({ recovery = false } = {}) {
  const response = await api.get('/google-drive/connect', { params: { recovery } })
  return response.data
}

export async function fetchGoogleDriveStatus({ fresh = false, verify = false } = {}) {
  return readJson('/google-drive/status', verify ? { verify: true } : undefined, { ttl: fresh || verify ? 0 : 30000 })
}

export async function disconnectGoogleDrive() {
  const response = await api.delete('/google-drive/disconnect')
  return response.data
}

export async function fetchRecordings(page = 1, pageSize = 10) {
  return readJson('/recordings', { page, page_size: pageSize })
}

export async function backupRecording(recordingId) {
  const response = await api.post(`/recordings/${recordingId}/backup`, {}, { timeout: 120000 })
  window.dispatchEvent(new CustomEvent('voicedocs:backup-completed'))
  return response.data
}

export async function backupRecordingTranscript(recordingId) {
  const response = await api.post(`/recordings/${recordingId}/transcript/backup`, {}, { timeout: 120000 })
  window.dispatchEvent(new CustomEvent('voicedocs:backup-completed'))
  return response.data
}

export async function fetchRecordingTranscript(recordingId, signal) {
  const response = await api.get(`/recordings/${recordingId}/transcript`, {
    timeout: 120000, signal,
  })
  return response.data
}

export async function fetchRecordingContent(recordingId, signal) {
  try {
    const response = await api.get(`/recordings/${recordingId}/content`, {
      responseType: 'blob', timeout: 120000, signal,
    })
    return response.data
  } catch (error) {
    if (error.response?.data instanceof Blob) {
      try { error.response.data = JSON.parse(await error.response.data.text()) } catch { /* preserve original error */ }
    }
    throw error
  }
}

export async function deleteRecording(recordingId) {
  const response = await api.delete(`/recordings/${recordingId}`)
  return response.data
}

export async function uploadBrowserRecording(formData, options = {}) {
  const recording = formData.get('file')
  if (!recording?.size) throw new Error('Select a nonempty recording.')
  if (recording.size > 25 * 1024 * 1024) throw new Error('Recordings must be 25 MB or smaller.')
  const params = {}
  if (options.duration != null) params.duration = options.duration
  if (options.language) params.language = options.language
  if (options.documentId) formData.append('document_id', options.documentId)
  const response = await api.post('/recordings/upload', formData, {
    params,
    timeout: 0,
    // Let the browser add the multipart boundary; the shared API client defaults to JSON.
    headers: { 'Content-Type': undefined },
  })
  return response.data
}


let activeBackup = null
let queuedManual = null

export async function backupPendingFiles(manual = false) {
  // Serialize only within the current authenticated session. A queued manual
  // request must not run with credentials belonging to a different login.
  const token = getReadSessionKey()
  if (!token) throw new Error('Sign in before backing up files.')
  if (activeBackup?.token === token) {
    if (!manual || activeBackup.manual) return activeBackup.promise
    if (queuedManual?.token === token) return queuedManual.promise
    const queued = { token }
    queued.promise = activeBackup.promise.catch(() => null).then(() => {
      if (getReadSessionKey() !== token) {
        throw new Error('The login session changed. Retry the backup.')
      }
      return backupPendingFiles(true)
    }).finally(() => { if (queuedManual === queued) queuedManual = null })
    queuedManual = queued
    return queued.promise
  }
  const job = { token, manual }
  job.promise = api.post('/google-drive/backup-pending', {}, { timeout: 120000, params: { manual } })
    .then((response) => {
      if (getReadSessionKey() === token) {
        window.dispatchEvent(new CustomEvent('voicedocs:backup-result', { detail: response.data }))
        window.dispatchEvent(new CustomEvent('voicedocs:backup-completed', { detail: response.data }))
      }
      return response.data
    })
    .finally(() => { if (activeBackup === job) activeBackup = null })
  activeBackup = job
  return job.promise
}

export async function fetchAudioTrash(page = 1, pageSize = 10) {
  return readJson('/recordings/trash', { page, page_size: pageSize })
}

export async function restoreRecording(recordingId) {
  const response = await api.post(`/recordings/${recordingId}/restore`)
  return response.data
}

export async function permanentlyDeleteRecording(recordingId) {
  const response = await api.delete(`/recordings/${recordingId}/permanent`)
  return response.data
}
