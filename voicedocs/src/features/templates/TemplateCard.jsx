import { FileText } from 'lucide-react'
import { Link } from 'react-router-dom'

const label = value => (value || '').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

export default function TemplateCard({ template, admin, busy, onArchive }) {
  const manageable = admin && template.template_scope === 'custom' && template.status !== 'archived'
  const path = '/templates/' + encodeURIComponent(template.id)
  return <article className="cm-card template-card">
    <div className="legal-template-thumbnail" aria-hidden="true"><span><FileText size={32}/></span></div>
    <div className="template-card-heading">
      <FileText size={24} aria-hidden="true" />
      <div><h3>{template.name}</h3><p>{label(template.legal_category)}</p></div>
    </div>
    <p>{label(template.document_type)} · {label(template.template_kind)} template</p>
    <p className="cm-status">{label(template.status)}</p>
    <div className="cm-row template-card-actions">
      <Link className="client-outline-action" to={path}>View template</Link>
      {manageable && <><Link className="client-outline-action" to={path + '/edit'}>Edit</Link>
        <button type="button" disabled={busy} onClick={() => onArchive(template)}>Archive</button></>}
    </div>
  </article>
}
