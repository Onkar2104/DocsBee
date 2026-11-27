import { useEffect, useState } from 'react'
import { Loading, Pager } from '../clients/ClientControls'
import { getApiErrorMessage } from '../../lib/api'
import { archiveTemplate, fetchTemplates } from './templatesApi'
import TemplateCard from './TemplateCard'

export default function TemplateList({ admin }) {
  const [scope, setScope] = useState('system')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const key = [scope, page, revision, admin].join(':')
  useEffect(() => {
    const controller = new AbortController()
    fetchTemplates({ page, template_scope: scope, include_managed: admin && scope === 'custom', signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult({ key, data }) })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error: getApiErrorMessage(error) }) })
    return () => controller.abort()
  }, [scope, page, revision, admin, key])
  const current = result?.key === key ? result : null
  async function archive(template) {
    if (busy || !window.confirm('Archive this custom template? Existing case documents will be preserved.')) return
    setBusy(true)
    setActionError('')
    try {
      await archiveTemplate(template.id)
      setRevision(v => v + 1)
    } catch (error) { setActionError(getApiErrorMessage(error)) }
    finally { setBusy(false) }
  }
  return <>
    <div className="cm-tabs" role="group" aria-label="Template scope">
      {['system', 'custom'].map(value => <button key={value} type="button"
        aria-pressed={scope === value} className={scope === value ? 'active' : ''}
        disabled={busy} onClick={() => { setScope(value); setPage(1); setActionError('') }}>
        {value === 'system' ? 'System Templates' : 'Custom Templates'}
      </button>)}
    </div>
    {actionError && <p role="alert">{actionError}</p>}
    {!current ? <Loading /> : current.error ? <div role="alert"><p>{current.error}</p>
      <button type="button" onClick={() => setRevision(v => v + 1)}>Retry</button></div> : <>
      {current.data.items.length ? <div className="cm-grid">
        {current.data.items.map(template => <TemplateCard key={template.id} template={template}
          admin={admin} busy={busy} onArchive={archive} />)}
      </div> : <div className="cm-panel template-empty"><h2>No templates available</h2>
        <p>{scope === 'system' ? 'Published system templates will appear here after legal review.' :
          admin ? 'Create a custom template to get started.' : 'No published custom templates are available.'}</p></div>}
      <Pager page={page} pagination={current.data.pagination} change={setPage} />
    </>}
  </>
}
