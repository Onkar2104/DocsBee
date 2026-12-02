import { useEffect, useState } from 'react'
import { ShieldCheck, Save } from 'lucide-react'
import { fetchOrganizationAiPolicy, updateOrganizationAiPolicy } from '../features/current-user/aiPolicyApi'

export default function AiPrivacySettings() {
  const [policy, setPolicy] = useState(null)
  const [pending, setPending] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    fetchOrganizationAiPolicy()
      .then(value => { if (active) { setPolicy(value); setPending(null) } })
      .catch(() => { if (active) { setPolicy(null); setError('Could not verify organization AI policy. Please retry.') } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  const enabled = pending ?? policy?.external_ai_enabled === true
  const canManage = policy?.can_manage === true

  async function save(event) {
    event.preventDefault()
    if (!canManage || loading || saving || pending === null) return
    if (!window.confirm(enabled ? 'Enable external AI processing for your organization? Relevant document content may be sent to external AI providers.' : 'Disable external AI processing for your entire organization?')) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await updateOrganizationAiPolicy(enabled)
      setPolicy(updated)
      setPending(null)
      setNotice('Organization AI policy saved.')
    } catch {
      setPolicy(null)
      setPending(null)
      setError('Could not confirm the saved AI policy. Please reload the setting.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="settings-card profile-language-settings" onSubmit={save}>
      <div className="speech-settings-intro">
        <span className="speech-settings-icon"><ShieldCheck size={21}/></span>
        <div><h3>AI Privacy &amp; Confidentiality</h3><p>Manage organization-level external AI processing.</p></div>
      </div>
      <div className="speech-backup-option">
        <div><strong>External AI processing</strong><span>Allow AI formatting, drafting, template analysis and translation using external AI providers.</span></div>
        <label className="setting-toggle-label">
          <input type="checkbox" role="switch" aria-label="External AI processing" checked={enabled} disabled={!canManage || loading || saving} onChange={event => setPending(event.target.checked)}/>
          <span>{loading ? 'Loading…' : !policy ? 'Unavailable' : enabled ? 'On' : 'Off'}</span>
        </label>
      </div>
      {policy && <p className="speech-settings-note">{policy.policy_source === 'default_enabled' ? 'Enabled by default.' : policy.external_ai_enabled ? 'Enabled by your organization administrator.' : 'Disabled by your organization administrator.'} Relevant document content may be sent to external AI providers when AI features are used. Manual editing and saving remain available.</p>}
      {policy && !canManage && <p>Only organization administrators can change this setting.</p>}
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {notice && <p className="alert alert-success" role="status">{notice}</p>}
      <div className="settings-actions">
        {!policy && !loading && <button type="button" className="primary-button" onClick={() => { setLoading(true); setError(''); setReload(value => value + 1) }}>Retry</button>}
        {canManage && <button type="submit" className="primary-button save-button" disabled={loading || saving || pending === null || pending === policy.external_ai_enabled}><Save size={16}/>{saving ? 'Saving…' : 'Save AI policy'}</button>}
      </div>
    </form>
  )
}
