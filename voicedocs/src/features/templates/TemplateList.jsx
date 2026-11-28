import { useEffect, useState } from 'react'
import { Loading, Pager } from '../clients/ClientControls'
import { getApiErrorMessage } from '../../lib/api'
import { archiveTemplate, fetchTemplates } from './templatesApi'
import TemplateCard from './TemplateCard'
import TemplateFilters from './TemplateFilters'
import { emptyFilters } from './templateFiltersState'

export default function TemplateList({ admin }) {
  const [scope, setScope] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const key = JSON.stringify([scope, page, revision, admin, filters])
  const languageValid = !filters.language_code.trim() || /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(filters.language_code.trim())
  const filtered = Object.values(filters).some(v => v.trim())
  function changeFilters(next) { setFilters(next); setPage(1); setActionError('') }
  useEffect(() => {
    const controller = new AbortController()
    if (!languageValid) return () => controller.abort()
    const timer = setTimeout(() => fetchTemplates({ ...filters, search: filters.search.trim(), language_code: filters.language_code.trim().toLowerCase(), page, template_scope: scope || undefined, include_managed: admin && scope !== 'system', signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult({ key, data }) })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error: getApiErrorMessage(error) }) })
    , 300)
    return () => { clearTimeout(timer); controller.abort() }
  }, [scope, page, revision, admin, key, filters, languageValid])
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
    <label className="legal-library-search">Search templates<input type="search" maxLength={255} placeholder="Search templates..." value={filters.search} onChange={e=>changeFilters({...filters,search:e.target.value})}/></label>
    <div className="cm-tabs legal-library-tabs" role="group" aria-label="Template scope">
      {['', 'system', 'custom'].map(value => <button key={value} type="button"
        aria-pressed={scope === value} className={scope === value ? 'active' : ''}
        disabled={busy} onClick={() => { setScope(value); setPage(1); setActionError('') }}>
        {value === '' ? 'All templates' : value === 'system' ? 'System' : 'Organization'}
      </button>)}
      <button type="button" className="legal-filter-toggle" aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)}>Filters{filtered?' · Active':''}</button>
    </div>
    {showFilters && <TemplateFilters filters={filters} change={changeFilters} disabled={busy} hideSearch />}
    {actionError && <p role="alert">{actionError}</p>}
    {!languageValid ? <p role="alert">Enter a valid language code, such as en, mr or hi.</p> : !current ? <Loading /> : current.error ? <div role="alert"><p>{current.error}</p>
      <button type="button" onClick={() => setRevision(v => v + 1)}>Retry</button></div> : <>
      {current.data.items.length ? <div className="cm-grid legal-library-grid">
        {current.data.items.map(template => <TemplateCard key={template.id} template={template}
          admin={admin} busy={busy} onArchive={archive} />)}
      </div> : <div className="cm-panel template-empty"><h2>No templates available</h2>
        <p>{filtered ? 'No templates match your filters. Try clearing or changing them.' : scope === 'system' ? 'Published system templates will appear here after legal review.' :
          scope === 'custom' ? (admin ? 'Create a custom template to get started.' : 'No published custom templates are available.') : 'No templates are available for this account yet.'}</p>
        {filtered ? <button type="button" onClick={()=>changeFilters({...emptyFilters})}>Clear filters</button> : scope && <button type="button" onClick={()=>{setScope('');setPage(1);setActionError('')}}>View all templates</button>}</div>}
      <p role="status">{current.data.pagination.total_records} matching templates</p>
      <Pager page={page} pagination={current.data.pagination} change={setPage} />
    </>}
  </>
}
