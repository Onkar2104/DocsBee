import { Ellipsis } from 'lucide-react'
import { Link } from 'react-router-dom'

const label = value => (value || '').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

export default function TemplateCard({ template, admin, busy, onArchive }) {
  const manageable = admin && template.template_scope === 'custom' && template.status !== 'archived'
  const path = '/templates/' + encodeURIComponent(template.id)
  return <article className="cm-card template-card">
    <div className="legal-template-thumbnail" aria-hidden="true"><span className="legal-mini-paper"><i/><i/>{Array.from({length:7},(_,i)=><b key={i}/>)}</span></div>
    <div className="template-card-heading">
      <div><h3>{template.name}</h3><p>{label(template.legal_category)}</p></div>
    </div>
    <p>{label(template.document_type)} · {label(template.template_kind)} template</p>
    <p className="legal-template-scope">{template.template_scope==='custom'?'Organization':'System'}{template.language_code?' · '+template.language_code.toUpperCase():''}</p>
    <div className="cm-row template-card-actions">
      <span className={template.status==='published'?'legal-auto-label':'legal-template-scope'}>{label(template.status)}</span>
      <Link className="legal-card-open" to={path}>Open</Link>
      {manageable && <details className="legal-card-menu"><summary aria-label="Template actions"><Ellipsis size={20}/></summary><div><Link to={path+'/edit'}>Edit</Link><button type="button" disabled={busy} onClick={()=>onArchive(template)}>Archive</button></div></details>}
    </div>
  </article>
}
