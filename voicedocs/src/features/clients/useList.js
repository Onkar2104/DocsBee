import { useEffect, useState } from 'react'
import { get } from './clientsApi'
import { getApiErrorMessage } from '../../lib/api'

export function useList(path, page, search = '', archived = 'active', revision = 0, status = '') {
  const [result, setResult] = useState({ items: [], pagination: {} })
  const [loadedKey, setLoadedKey] = useState(null)
  const requestKey = JSON.stringify([path, page, search, archived, revision, status])
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    if (!path) return
    get(path, { page, page_size: 10, search: search || undefined, archived, status: status || undefined })
      .then(data => { if (active) { setResult(data); setError('') } })
      .catch(e => { if (active) { setResult({ items: [], pagination: {} }); setError(getApiErrorMessage(e)) } })
      .finally(() => { if (active) setLoadedKey(requestKey) })
    return () => { active = false }
  }, [path, page, search, archived, revision, status, requestKey])
  return { ...result, loading: Boolean(path) && loadedKey !== requestKey, error }
}
