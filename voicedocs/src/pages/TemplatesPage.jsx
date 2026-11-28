import { Link, useParams } from 'react-router-dom'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import { useAuth } from '../context/useAuth'
import { can } from '../features/clients/clientsApi'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import TemplateCreateForm from '../features/templates/TemplateCreateForm'
import TemplateEditor from '../features/templates/TemplateEditor'
import TemplateList from '../features/templates/TemplateList'
import './clients.css'
import './templates.css'
import '../components/legal-workspace.css'

export default function TemplatesPage({ mode = 'list' }) {
  const { user } = useAuth()
  const { templateId } = useParams()
  const allowed = can(user, 'cases.view') &&
    (mode !== 'create' && mode !== 'edit' || isOrganizationAdmin(user))
  const heading = { list: 'Templates', create: 'Create template', view: 'View template', edit: 'Edit template' }[mode]
  return (
    <main className="workspace-with-sidebar">
      <WorkspaceSidebar />
      <section className="workspace-page cm legal-template-workspace">
        <header className="workspace-page-heading legal-library-header"><div>
          <h1>{heading}</h1>
          <p>Browse and manage legal document templates.</p></div>
          {allowed && mode === 'list' && isOrganizationAdmin(user) && <Link className="primary-button" to="/templates/new">+ Create template</Link>}
        </header>
        {!allowed ? <p role="alert">You do not have permission to access this template workspace.</p> : <>
          {mode !== 'list' && <Link to="/templates">Back to templates</Link>}
          {mode === 'list' ? <TemplateList admin={isOrganizationAdmin(user)} /> :
            mode === 'create' ? <TemplateCreateForm /> : <TemplateEditor key={templateId} templateId={templateId} admin={isOrganizationAdmin(user)} editMode={mode === 'edit'} />}
        </>}
      </section>
    </main>
  )
}
