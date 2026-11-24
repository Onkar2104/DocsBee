import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { getApiErrorMessage } from '../../lib/api'
import { get, notify } from './clientsApi'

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
  }, [path, page, search, archived, revision, status])
  return { ...result, loading: Boolean(path) && loadedKey !== requestKey, error }
}
export function Loading() { return <p role="status" className="cm-loading"><LoaderCircle size={18} /> Loading…</p> }
export function Pager({ page, pagination, change }) {
  return <div className="cm-pager"><button type="button" disabled={page <= 1} onClick={() => change(page - 1)}>Previous</button><span>Page {page} of {Math.max(1, pagination.total_pages || 1)}</span><button type="button" disabled={!pagination.has_next} onClick={() => change(page + 1)}>Next</button></div>
}
export function Filters({ search, setSearch, archived, setArchived }) {
  return <div className="cm-row"><input aria-label="Search" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} /><select aria-label="Archive filter" value={archived} onChange={e => setArchived(e.target.value)}><option value="active">Not archived</option><option value="archived">Archived</option><option value="all">All</option></select></div>
}
export function RecordForm({ fields, initial, submit, close }) {
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('')
    try { await submit(Object.fromEntries(fields.map(([key]) => [key, values[key] || null]))); close() }
    catch (err) { setError(getApiErrorMessage(err)); notify('error', 'Unable to save', getApiErrorMessage(err)) }
    finally { setBusy(false) }
  }
  return <div className="cm-modal"><section role="dialog" aria-modal="true" aria-label="Edit record"><form onSubmit={save}><h2>{initial.id ? 'Edit record' : 'Add record'}</h2>{fields.map(([key, label, type, required]) => <label key={key}>{label}{required && ' *'}{type === 'status' ? <select value={values[key] || 'pending'} onChange={e => setValues({...values, [key]: e.target.value})}>{['pending','active','on_hold','closed'].map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}</select> : type === 'textarea' ? <textarea value={values[key] || ''} onChange={e => setValues({...values, [key]: e.target.value})}/> : <input type={type || 'text'} required={required} value={values[key] || ''} onChange={e => setValues({...values, [key]: e.target.value})}/>}</label>)}{error && <p role="alert">{error}</p>}<div className="cm-row"><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button><button type="button" disabled={busy} onClick={close}>Cancel</button></div></form></section></div>
}
