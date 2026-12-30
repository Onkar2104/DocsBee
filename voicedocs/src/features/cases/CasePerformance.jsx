import ValidatedControl from '../../components/forms/ValidatedControl'
import { ValidatedForm } from '../../components/forms/ValidatedForm'
import { useState } from 'react'
import './casePerformance.css'

const outcomeLabels = {
  pending: 'Pending', won: 'Won', lost: 'Lost', partial: 'Partially successful',
  settled: 'Settled', withdrawn: 'Withdrawn', dismissed: 'Dismissed',
}

export function OutcomeBadge({ outcome }) {
  const value = outcomeLabels[outcome] ? outcome : 'pending'
  return <span className="cp-badge" data-outcome={value}>{outcomeLabels[value]}</span>
}

export function CasePerformance({ stats = null }) {
  const decided = stats ? stats.won + stats.lost : 0
  const rate = decided > 0 ? (100 * stats.won / decided).toFixed(1).replace(/\.0$/, '') + '%' : '0%'
  return <section className="cp-panel" aria-label="Case performance">
    <header><h2>Case performance</h2><p>All time · Won and lost cases only contribute to the success rate.</p></header>
    <div className="cp-metrics">
      {[['Success rate', rate, 'won'], ['Cases won', stats?.won ?? 0, 'won'], ['Cases lost', stats?.lost ?? 0, 'lost'], ['Other / pending', stats?.other ?? 0, 'pending']].map(([label, value, tone]) =>
        <div className="cp-metric" key={label} data-tone={tone}><span>{label}</span><strong>{value}</strong></div>)}
    </div>
    {!stats && <p className="cp-note" role="status">Performance statistics are not available yet.</p>}
    {stats && !decided && <p className="cp-note">No won or lost cases recorded yet.</p>}
  </section>
}

export function CaseOutcome({ item, editable, onSave }) {
  const [outcome, setOutcome] = useState(item.outcome || 'pending')
  const [date, setDate] = useState(item.outcome_date || '')
  const [remarks, setRemarks] = useState(item.outcome_remarks || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const now = new Date()
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
  const futureDate = outcome !== 'pending' && date > today
  async function submit(event) {
    event.preventDefault()
    if (!editable || !onSave || busy || futureDate) return
    setBusy(true); setError('')
    try { await onSave({ outcome, outcome_date: outcome === 'pending' ? null : date, outcome_remarks: remarks.trim() || null }) }
    catch (e) { setError(e?.message || 'Unable to save case outcome.') }
    finally { setBusy(false) }
  }
  return <section className="v2-info-card cp-outcome">
    <header><h2>Case outcome</h2><OutcomeBadge outcome={item.outcome}/></header>
    <p>Record the result from your client's perspective, separately from case status.</p>
    {editable ? <ValidatedForm onSubmit={submit}>
      <label>Outcome<ValidatedControl><select value={outcome} onChange={e=>setOutcome(e.target.value)} disabled={busy}>{Object.entries(outcomeLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></ValidatedControl></label>
      <label>Decision date<ValidatedControl><input type="date" value={date} max={today} onChange={e=>{setDate(e.target.value);setError('')}} required={outcome!=='pending'} disabled={busy||outcome==='pending'}/></ValidatedControl></label>
      <label>Outcome remarks (optional)<ValidatedControl><textarea rows={3} maxLength={2000} value={remarks} onChange={e=>setRemarks(e.target.value)} disabled={busy}/></ValidatedControl></label>
      {!onSave && <p className="cp-note" role="status">Saving will be enabled when the outcome API is ready.</p>}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary-button" disabled={!onSave||busy}>{busy?'Saving…':'Save outcome'}</button>
    </ValidatedForm> : <dl><dt>Decision date</dt><dd>{item.outcome_date||'—'}</dd><dt>Remarks</dt><dd>{item.outcome_remarks||'—'}</dd></dl>}
  </section>
}
