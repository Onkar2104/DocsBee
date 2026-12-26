import StorageConfirm from '../../components/StorageConfirm'
import '../../pages/storageRedesign.css'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LayoutGrid, List, RefreshCw, Search, SlidersHorizontal } from 'lucide-react'
import { Loading, Pager } from '../clients/ClientControls'
import { getApiErrorMessage } from '../../lib/api'
import { archiveTemplate, fetchTemplates } from './templatesApi'
import TemplateCard from './TemplateCard'
import TemplateFilters from './TemplateFilters'
import { emptyFilters } from './templateFiltersState'

export default function TemplateList({ admin }) {
  const [params,setParams]=useSearchParams()
  const [layout,setLayout]=useState(()=>{try{return localStorage.getItem('voicedocs_template_view')==='list'?'list':'grid'}catch{return 'grid'}})
  const scope=['system','custom'].includes(params.get('scope'))?params.get('scope'):''
  const page=Math.max(1,Math.min(100000,Number.parseInt(params.get('page'),10)||1))
  const showFilters=params.get('filters')==='1'
  const filterKey=JSON.stringify(Object.fromEntries(Object.keys(emptyFilters).map(k=>[k,(params.get(k)||'').slice(0,k==='language_code'?35:255)])))
  const filters=useMemo(()=>JSON.parse(filterKey),[filterKey])
  function update(values){setParams(old=>{const next=new URLSearchParams(old);for(const [key,value] of Object.entries(values)){if(value===''||value===null||value===false)next.delete(key);else next.set(key,String(value))}return next},{replace:true})}
  function setPage(value){update({page:value})}
  function setScope(value){update({scope:value,page:1});setActionError('')}
  function changeLayout(value){setLayout(value);try{localStorage.setItem('voicedocs_template_view',value)}catch{/* storage unavailable */}}
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [deleteTarget,setDeleteTarget]=useState(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const key = JSON.stringify([scope, page, revision, admin, filters])
  const languageValid = !filters.language_code.trim() || /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(filters.language_code.trim())
  const filtered = Object.values(filters).some(v => v.trim())
  function changeFilters(next) { update({...next,page:1}); setActionError('') }
  useEffect(() => {
    const controller = new AbortController()
    if (!languageValid) return () => controller.abort()
    const timer = setTimeout(() => fetchTemplates({ page_size:10, ...filters, search: filters.search.trim(), language_code: filters.language_code.trim().toLowerCase(), page, template_scope: scope || undefined, include_managed: admin && scope !== 'system', signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult({ key, data }) })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error: getApiErrorMessage(error) }) })
    , 300)
    return () => { clearTimeout(timer); controller.abort() }
  }, [scope, page, revision, admin, key, filters, languageValid])
  const current = result?.key === key ? result : null
  async function archive(template) {
    if (!admin || template.template_scope!=='custom' || template.status==='archived' || busy) return
    setBusy(true)
    setActionError('')
    try {
      await archiveTemplate(template.id)
      if(current?.data?.items.length===1&&page>1)setPage(page-1)
      setRevision(v => v + 1)
    } catch (error) { setActionError(getApiErrorMessage(error)) }
    finally { setBusy(false) }
  }
  return <section className="vt-library">
    <header className="vt-panel-head"><h2>Template library {current?.data&&<span className="vt-count">{current.data.pagination.total_records}</span>}</h2><div className="vt-tools"><div className="vt-view-toggle" role="group" aria-label="Template view"><button type="button" aria-pressed={layout==='grid'} onClick={()=>changeLayout('grid')}><LayoutGrid size={16}/> Grid</button><button type="button" aria-pressed={layout==='list'} onClick={()=>changeLayout('list')}><List size={16}/> List</button></div><button className="vt-icon-button" type="button" aria-label="Refresh templates" title="Refresh templates" disabled={busy} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={17}/></button></div></header>
    <div className="cm-tabs legal-library-tabs" role="group" aria-label="Template scope">
      {['', 'system', 'custom'].map(value => <button key={value} type="button"
        aria-pressed={scope === value} className={scope === value ? 'active' : ''}
        disabled={busy} onClick={() => setScope(value)}>
        {value === '' ? 'All templates' : value === 'system' ? 'System' : 'Organization'}
      </button>)}
    </div>
    <div className="vt-filterbar"><label className="vt-search"><Search size={17}/><input type="search" aria-label="Search templates" maxLength={255} placeholder="Search templates…" value={filters.search} onChange={e=>changeFilters({...filters,search:e.target.value})}/></label><button type="button" className="vt-filter-toggle" aria-expanded={showFilters} onClick={()=>update({filters:showFilters?false:'1'})}><SlidersHorizontal size={16}/> Filters{filtered?' · Active':''}</button></div>
    {showFilters && <TemplateFilters filters={filters} change={changeFilters} disabled={busy} hideSearch />}
    {actionError && <p role="alert">{actionError}</p>}
    {!languageValid ? <p role="alert">Enter a valid language code, such as en, mr or hi.</p> : !current ? <Loading /> : current.error ? <div role="alert"><p>{current.error}</p>
      <button type="button" onClick={() => setRevision(v => v + 1)}>Retry</button></div> : <>
      {current.data.items.length ? <div className={'cm-grid legal-library-grid vt-records vt-'+layout}>
        {current.data.items.map(template => <TemplateCard key={template.id} template={template}
          admin={admin} busy={busy} onArchive={setDeleteTarget} languageFilter={filters.language_code.trim().toLowerCase()}
          librarySearch={params.toString()?'?'+params.toString():''} />)}
      </div> : <div className="cm-panel template-empty"><h2>No templates available</h2>
        <p>{filtered ? 'No templates match your filters. Try clearing or changing them.' : scope === 'system' ? 'Published system templates will appear here after legal review.' :
          scope === 'custom' ? (admin ? 'Create a custom template to get started.' : 'No published custom templates are available.') : 'No templates are available for this account yet.'}</p>
        {filtered ? <button type="button" onClick={()=>changeFilters({...emptyFilters})}>Clear filters</button> : scope && <button type="button" onClick={()=>{setScope('')}}>View all templates</button>}</div>}
      <Pager profileLayout recordCount={current.data.items.length} disabled={busy} page={page} pagination={current.data.pagination} change={setPage} />
    </>}
    {deleteTarget&&<StorageConfirm title="Move template to Trash?" message={'Move “'+deleteTarget.name+'” to Trash? Existing case documents will be preserved.'} confirmLabel="Move to Trash" danger onCancel={()=>setDeleteTarget(null)} onConfirm={()=>{const target=deleteTarget;setDeleteTarget(null);void archive(target)}}/>}
  </section>
}
