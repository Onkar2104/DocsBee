import { useState } from 'react'
import './legal-workspace.css'

export function SplitWorkspace({ children, preview, showPreview = true }) {
  const [view, setView] = useState('details')
  return <div className={`legal-split ${showPreview ? `legal-view-${view}` : 'legal-split-single'}`}>
    {showPreview && <div className="legal-mobile-tabs" role="group" aria-label="Workspace view"><button type="button" aria-pressed={view==='details'} onClick={()=>setView('details')}>Information</button><button type="button" aria-pressed={view==='preview'} onClick={()=>setView('preview')}>Preview</button></div>}
    <div className="legal-details-column" aria-label="Document information">{children}</div>
    {showPreview && <div className="legal-preview-column" aria-label="Document preview">{preview}</div>}
  </div>
}

export function CompletionProgress({ data }) {
  const total = data.total_fields || 0
  const filled = Math.max(0, Math.min(total, data.available_count ?? total - (data.missing_required_fields?.length || 0) - (data.missing_optional_fields?.length || 0)))
  const missing = data.missing_required_count ?? data.missing_required_fields?.length ?? 0
  return <div className="legal-progress">
    <div><strong>{filled} of {total} fields populated</strong><span>{total ? Math.round(filled / total * 100) : 100}%</span></div>
    <progress value={total ? filled : 1} max={total || 1} aria-label="Fields populated"/>
    <small className={missing ? 'legal-missing' : ''}>{missing ? `${missing} required fields remaining` : 'No required fields missing'}</small>
  </div>
}

export function LanguageSuggestions({ id }) {
  return <datalist id={id}><option value="en">English</option><option value="mr">Marathi</option><option value="hi">Hindi</option></datalist>
}
