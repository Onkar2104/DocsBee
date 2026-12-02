import { ArrowUpRight, Ellipsis } from 'lucide-react'
import { Link } from 'react-router-dom'

const label = value => (value || '').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

export default function TemplateCard({ template, admin, busy, onArchive, librarySearch }) {
  const manageable = admin && template.template_scope === 'custom' && template.status !== 'archived'
  const path = '/templates/' + encodeURIComponent(template.id)
  const scope = template.template_scope==='custom'?'Organization':'System'
  const state = {librarySearch}
  return <article className="cm-card template-card">
    <div className="legal-template-thumbnail" aria-hidden="true"><span className="vt-scope" data-scope={template.template_scope}>{scope}</span><span className="legal-mini-paper"><i/><i/>{Array.from({length:7},(_,i)=><b key={i}/>)}</span></div>
    <div className="vt-card-info">
      <div className="template-card-heading"><div><h3><Link to={path} state={state}>{template.name}</Link></h3><p>{label(template.legal_category)} · {label(template.template_kind)} template</p></div></div>
      <p>{label(template.document_type)}</p>
      <p className="legal-template-scope">{scope}{template.language_code?' · '+template.language_code.toUpperCase():''}</p>
    </div>
    <div className="cm-row template-card-actions">
      <span className="vt-status" data-status={template.status}>{label(template.status)}</span>
      <Link className="legal-card-open" to={path} state={state}>Open <ArrowUpRight size={15}/></Link>
      {manageable && <details className="legal-card-menu"><summary aria-label="Template actions"><Ellipsis size={20}/></summary><div><Link to={path+'/edit'} state={state}>Edit</Link><button type="button" disabled={busy} onClick={e=>{e.currentTarget.closest('details').open=false;onArchive(template)}}>Archive</button></div></details>}
    </div>
  </article>
}
