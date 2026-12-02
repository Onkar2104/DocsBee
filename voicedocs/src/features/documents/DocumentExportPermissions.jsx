import { useEffect, useState } from 'react'
import { fetchDocumentShares, updateShareExport } from './documentsApi'

export default function DocumentExportPermissions({ documentId }) {
  const [shares, setShares] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true
    fetchDocumentShares(documentId).then(value => {
      if (active) setShares(value)
    }).catch(() => {
      if (active) setError('Could not load sharing permissions.')
    })
    return () => { active = false }
  }, [documentId, revision])

  async function change(share) {
    const enabled = !share.can_export
    if (busy || !window.confirm(enabled ? 'Allow this shared user to download PDF and Word copies?' : 'Revoke export permission for this shared user? Previously downloaded copies cannot be recalled.')) return
    setBusy(true)
    setError('')
    try {
      const updated = await updateShareExport(documentId, share.shared_with_user_id, enabled)
      setShares(items => items.map(item => item.id === updated.id ? updated : item))
    } catch {
      setShares(null)
      setError('Could not confirm the permission update. Reload sharing permissions.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="de-storage">
    <strong>Shared user export permissions</strong>
    <p>View and edit access do not automatically grant export access.</p>
    {error && <p role="alert">{error} <button type="button" onClick={() => { setError(''); setRevision(value => value + 1) }}>Retry</button></p>}
    {!shares && !error && <p role="status">Loading sharing permissions…</p>}
    {shares?.length === 0 && <p>This document has no shared users.</p>}
    {shares?.map(share => <div key={share.id} className="speech-backup-option">
      <div><strong>{share.shared_with_name || share.shared_with_user_id}</strong><span>{share.can_export ? 'Export allowed' : 'Export blocked'}</span></div>
      <label className="setting-toggle-label"><input type="checkbox" role="switch" aria-label={`Export permission for ${share.shared_with_user_id}`} checked={share.can_export === true} disabled={busy} onChange={() => change(share)}/><span>{share.can_export ? 'On' : 'Off'}</span></label>
    </div>)}
  </section>
}
