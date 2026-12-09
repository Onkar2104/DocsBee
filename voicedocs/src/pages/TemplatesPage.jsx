import { lazy, Suspense } from 'react'
import { Link, useParams, useLocation } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import ClientsWorkspace from '../features/clients/ClientsWorkspace'
import { useAuth } from '../context/useAuth'
import { can } from '../features/clients/clientsApi'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import TemplateCreateForm from '../features/templates/TemplateCreateForm'
import TemplateList from '../features/templates/TemplateList'
import './clients.css'
import './templates.css'
import '../components/legal-workspace.css'
import './templatesRedesign.css'

const TemplateEditor = lazy(() => import('../features/templates/TemplateEditor'))

export default function TemplatesPage({ mode = 'list' }) {
  const { user } = useAuth()
  const { templateId } = useParams()
  const location = useLocation()
  const admin = isOrganizationAdmin(user)
  const allowed = can(user, 'cases.view') &&
    (mode !== 'create' && mode !== 'edit' || admin)
  const backTo = typeof location.state?.librarySearch === 'string' && location.state.librarySearch.startsWith('?')
    ? '/templates' + location.state.librarySearch : '/templates'
  return <ClientsWorkspace title="Templates" contentClassName="legal-template-workspace vt-workspace">
    {mode !== 'list' && <Link className="vt-back" to={backTo}><ArrowLeft size={17}/> Back to templates</Link>}
    {mode === 'list' && <header className="vc-heading vt-heading"><div><h1>Templates</h1><p>Browse and manage reusable legal document templates.</p></div>
      {allowed && admin && <Link className="primary-button" to="/templates/new" state={{librarySearch:location.search}}><Plus size={17}/> Create template</Link>}
    </header>}
    {!allowed ? <p role="alert">You do not have permission to access this template workspace.</p> :
      mode === 'list' ? <TemplateList admin={admin}/> :
      mode === 'create' ? <TemplateCreateForm backTo={backTo}/> :
      <Suspense fallback={<p role="status" aria-live="polite">Loading template editor…</p>}><TemplateEditor key={templateId+':'+mode} templateId={templateId} admin={admin} editMode={mode === 'edit'} librarySearch={location.state?.librarySearch}/></Suspense>}
  </ClientsWorkspace>
}
