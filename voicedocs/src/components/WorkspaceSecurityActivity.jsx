import { useEffect, useState } from 'react'
import { ShieldCheck, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'

const labels = {
  document_format: 'Document formatting', template_format: 'Template formatting',
  template_analysis: 'Template analysis', case_template_analysis: 'Case template analysis',
  system_translation: 'System template translation', policy_update: 'AI policy change',
  pdf: 'PDF export', docx: 'Word export', permission_update: 'Export permission change',
}
const outcomes = { allowed: 'Allowed', denied: 'Denied', enabled: 'Enabled', disabled: 'Disabled',
  submitted: 'Submitted', response: 'Provider response', failed: 'Failed',
  authorized: 'Authorized', granted: 'Granted', revoked: 'Revoked' }

export default function WorkspaceSecurityActivity() {
  const [page, setPage] = useState(1)
  const [category, setCategory] = useState('')
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const requestKey = JSON.stringify([page, category, revision])
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    api.get('/organization/security/activity', {
      params: { page, ...(category ? { category } : {}) },
      signal: controller.signal,
    }).then(({ data }) => {
      if (active) setResult({ key: requestKey, data })
    }).catch(error => {
      if (!active) return
      const status = error.response?.status
      setResult({ key: requestKey, error: status === 403
        ? 'Organization administrator access is required.'
        : status === 503 ? 'Workspace security monitoring is not enabled.'
          : 'Could not load workspace activity. Please retry.' })
    })
    return () => { active = false; controller.abort() }
  }, [page, category, revision, requestKey])
  const current = result?.key === requestKey ? result : null
  const data = current?.data
  return <article className="as-card">
    <div className="as-row">
      <h2 className="as-grow">Workspace security activity</h2>
      <button type="button" className="secondary-button" onClick={() => setRevision(v => v + 1)}><RefreshCw size={15}/> Refresh</button>
    </div>
    <p>Organization security events. Export authorization does not confirm that a file was downloaded.</p>
    <label>Event category <select value={category} onChange={e => { setCategory(e.target.value); setPage(1) }}>
      <option value="">All events</option><option value="ai_security">AI processing</option>
      <option value="document_export">Document export</option>
    </select></label>
    {!current && <p role="status">Loading workspace activity…</p>}
    {current?.error && <p role="alert">{current.error}</p>}
    {data && <>
      <p className="as-note">Activity retained for {data.retention_days} days.</p>
      {data.items.map(row => {
        const metadata = row.metadata || {}
        const outcome = metadata.status || metadata.outcome
        return <div className="as-item as-row" key={row.id}>
          <span className="mg-symbol"><ShieldCheck size={18}/></span>
          <div className="as-grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <strong>{labels[metadata.operation] || 'Security event'}</strong>
            <small>{new Date(row.created_at).toLocaleString()}</small>
            {metadata.actor_id && <small>Actor: {metadata.actor_id}</small>}
            {metadata.document_id && <small>Document: {metadata.document_id}</small>}
            {metadata.target_id && <small>Recipient: {metadata.target_id}</small>}
          </div>
          <span className={'as-outcome ' + (['failed', 'denied'].includes(outcome) ? 'failed' : '')}>{outcomes[outcome] || 'Recorded'}</span>
        </div>
      })}
      {!data.items.length && <p>No matching security events.</p>}
      <div className="as-row as-pagination">
        <button type="button" className="secondary-button" disabled={!data.pagination.has_previous} onClick={() => setPage(p => p - 1)}>Previous</button>
        <span>Page {data.pagination.page} · {data.pagination.total_records} records</span>
        <button type="button" className="secondary-button" disabled={!data.pagination.has_next} onClick={() => setPage(p => p + 1)}>Next</button>
      </div>
    </>}
  </article>
}
