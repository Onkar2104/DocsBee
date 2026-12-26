import { useState } from 'react'
import { CheckCircle, ChevronRight, Circle } from 'lucide-react'
import { formatTemplateValue, summarizeRepeater } from '../features/cases/templateFieldValues'
import './legal-workspace.css'

export function WorkspaceSteps({ basicReady, templateReady, previewReady }) {
  const current = !basicReady ? 0 : !templateReady ? 1 : 2
  const steps = ['Case details', 'Template', 'Complete information']
  return <nav className="legal-steps" aria-label="Document preparation progress">
    {steps.map((label, index) => <div key={label} className={index < current ? 'legal-step-done' : index === current ? 'legal-step-current' : ''} aria-current={index === current ? 'step' : undefined}>
      {index > 0 && <ChevronRight size={14} className="legal-step-separator" aria-hidden="true"/>}
      {index < current || (index === 2 && previewReady) ? <CheckCircle size={17} aria-hidden="true"/> : <Circle size={17} aria-hidden="true"/>}
      <span>{label}</span>
    </div>)}
  </nav>
}

export function PopulatedFields({ data }) {
  const groups = [
    ['client.', 'Client information'], ['case.', 'Case information'], ['details.', 'Document details']
  ]
  return <div className="legal-populated-groups">
    {groups.map(([prefix, title]) => {
      const fields = data.available_fields.filter(f => !f.sensitive && f.key.startsWith(prefix))
      if (!fields.length) return null
      return <section className="legal-field-card" key={prefix}>
        <h4>{title}<CheckCircle size={17} aria-hidden="true"/></h4>
        <dl>{fields.map(f => {
          const value = data.values[f.key]
          const rows = f.field_type === 'repeater' ? summarizeRepeater(f, value) : null
          return <div key={f.key}><dt>{f.label}</dt>
            <dd>{rows?.length ? <ol>{rows.map((row, index) => <li key={index}>{row || 'No details provided'}</li>)}</ol>
              : formatTemplateValue(f, value)}</dd>
          </div>
        })}</dl>
        <small className="legal-auto-label">{prefix === 'client.' ? 'Filled from client profile' : prefix === 'case.' ? 'Filled from case information' : 'Information provided'}</small>
      </section>
    })}
  </div>
}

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

export function LanguageSelector({ value, onChange, disabled = false, id }) {
  const known = ['en', 'mr', 'hi']
  const [custom, setCustom] = useState(false)
  const isCustom = custom || !known.includes(value)
  return <div className="legal-language-control">
    <select id={id} value={isCustom ? 'other' : value} disabled={disabled} onChange={e => {
      if (e.target.value === 'other') { setCustom(true); onChange('') }
      else { setCustom(false); onChange(e.target.value) }
    }}><option value="en">English</option><option value="mr">Marathi</option><option value="hi">Hindi</option><option value="other">Other language</option></select>
    {isCustom && <input aria-label="Other language code" value={value} maxLength={35} required pattern="[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*" placeholder="Language code" disabled={disabled} onChange={e=>onChange(e.target.value)}/>}
  </div>
}

export function LanguageSuggestions({ id }) {
  return <datalist id={id}><option value="en">English</option><option value="mr">Marathi</option><option value="hi">Hindi</option></datalist>
}
