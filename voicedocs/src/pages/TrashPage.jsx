import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, AudioLines, Clock3, FileText, RefreshCw, RotateCcw, Trash2, Layers3, Search } from 'lucide-react'
import ClientsWorkspace from '../features/clients/ClientsWorkspace'
import { Pager, Loading } from '../features/clients/ClientControls'
import StorageConfirm from '../components/StorageConfirm'
import { getApiErrorMessage } from '../lib/api'
import {
  fetchDocumentTrash, permanentlyDeleteDocument, restoreDocument,
  fetchAllDeletedDocumentVersions, restoreDocumentVersion, permanentlyDeleteDocumentVersion,
} from '../features/documents/documentsApi'
import { fetchAudioTrash, restoreRecording, permanentlyDeleteRecording } from '../features/recordings/recordingsApi'
import { useAuth } from '../context/useAuth'
import { can } from '../features/clients/clientsApi'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import { fetchTemplateTrash, restoreTemplate, restoreTemplateVersion, permanentlyDeleteTemplate, permanentlyDeleteTemplateVersion } from '../features/templates/templatesApi'
import { availableTrashPage, templateTrashState, trashActionNotice } from '../features/templates/templateTrashState'
import './storageRedesign.css'

const SECTIONS=[
  {id:'documents',label:'Documents',icon:FileText},
  {id:'audio',label:'Audio',icon:AudioLines},
  {id:'versions',label:'Version Trash',icon:Layers3},
  {id:'templates',label:'Templates',icon:FileText},
]
const PAGE_SIZE=10
const typeFor=section=>section==='templates'?'template item':section==='audio'?'audio recording':section==='versions'?'formatted version':'document'
const nameFor=(item,section)=>section==='templates'?item.name+(item.kind==='version'?' · v'+item.version_number+' · '+item.language_code:''):section==='documents'?item.title:section==='audio'?item.file_name:'Formatted version '+item.version_number
function formatDate(value){
  if(!value)return 'Recently deleted'
  const date=new Date(value)
  return Number.isNaN(date.getTime())?'Date unavailable':new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(date)
}
function remaining(item){
  if(item.days_remaining!=null&&Number.isFinite(Number(item.days_remaining)))return Math.max(0,Number(item.days_remaining))
  if(item.expires_at&&Number.isFinite(Date.parse(item.expires_at)))return Math.max(0,Math.ceil((Date.parse(item.expires_at)-Date.now())/86400000))
  return null
}
function versionPage(result,page){
  const all=result.items||[],total=all.length,pages=Math.ceil(total/PAGE_SIZE)
  return {items:all.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE),pagination:{page,page_size:PAGE_SIZE,total_records:total,total_pages:pages,has_next:page<pages,has_previous:page>1}}
}

export default function TrashPage(){
  const {user}=useAuth()
  const templateAdmin=isOrganizationAdmin(user)&&can(user,'cases.view')
  const [section,setSection]=useState('documents'),[page,setPage]=useState(1),[query,setQuery]=useState('')
  const [data,setData]=useState(null),[counts,setCounts]=useState({}),[loading,setLoading]=useState(true)
  const [busyId,setBusyId]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(null),[confirm,setConfirm]=useState(null)
  const live=useRef(false),request=useRef(0),actionLock=useRef(false)
  // Invalidate the latest request, not just the request active at effect setup.
  const invalidateRequests=useCallback(()=>{request.current++},[])
  useEffect(()=>{
    live.current=true
    return()=>{live.current=false;invalidateRequests()}
  },[invalidateRequests])
  const loadTrash=useCallback(async()=>{
    const id=++request.current
    setLoading(true);setError('')
    try{
      const results=await Promise.allSettled([
        fetchDocumentTrash(section==='documents'?page:1,PAGE_SIZE),
        fetchAudioTrash(section==='audio'?page:1,PAGE_SIZE),
        fetchAllDeletedDocumentVersions(),
        ...(templateAdmin?[fetchTemplateTrash({page:section==='templates'?page:1,page_size:PAGE_SIZE})]:[]),
      ])
      if(!live.current||request.current!==id)return
      const nextCounts={}
      for(let i=0;i<results.length;i++){
        const r=results[i],key=SECTIONS[i].id
        if(r.status==='fulfilled')nextCounts[key]=key==='versions'?(r.value.items||[]).length:r.value.pagination?.total_records
      }
      setCounts(nextCounts)
      const active=results[SECTIONS.findIndex(s=>s.id===section)]
      if(!active)throw new Error('Trash category is unavailable.')
      if(active.status==='rejected')throw active.reason
      const next=section==='versions'?versionPage(active.value,page):active.value
      const availablePage=availableTrashPage(page,next.pagination.total_pages)
      if(page!==availablePage){setPage(availablePage);return}
      setData({section,page,items:next.items||[],pagination:next.pagination})
      if(results.some(r=>r.status==='rejected'))setError('Some other Trash categories could not be loaded. Refresh to retry.')
    }catch(err){if(live.current&&request.current===id){setData(null);setError(getApiErrorMessage(err)||'Could not load Trash.')}}
    finally{if(live.current&&request.current===id)setLoading(false)}
  },[section,page,templateAdmin])
  useEffect(()=>{
    let cancelled=false
    Promise.resolve().then(()=>{if(!cancelled)return loadTrash()})
    return()=>{cancelled=true;invalidateRequests()}
  },[loadTrash,invalidateRequests])

  async function runAction(item,category,permanent){
    if(actionLock.current)return
    actionLock.current=true
    setBusyId(item.id);setError('');setNotice(null)
    const label=nameFor(item,category)
    try{
      let status
      if(category==='documents')await (permanent?permanentlyDeleteDocument(item.id):restoreDocument(item.id))
      else if(category==='audio')await (permanent?permanentlyDeleteRecording(item.id):restoreRecording(item.id))
      else if(category==='templates'){
        const result=await (item.kind==='version'?(permanent?permanentlyDeleteTemplateVersion:restoreTemplateVersion)(item.template_id,item.id):(permanent?permanentlyDeleteTemplate:restoreTemplate)(item.template_id))
        status=result?.status
      }
      else await (permanent?permanentlyDeleteDocumentVersion(item.document_id,item.id):restoreDocumentVersion(item.document_id,item.id))
      if(live.current){setNotice(trashActionNotice(label,permanent,status));await loadTrash()}
    }catch(err){if(live.current)setError(getApiErrorMessage(err)||'The requested Trash action failed.')}
    finally{actionLock.current=false;if(live.current)setBusyId(null)}
  }
  function changeSection(value){if(value===section)return;setSection(value);setPage(1);setQuery('');setNotice(null)}
  function changePage(value){setPage(value);setQuery('')}
  const current=data?.section===section&&data?.page===page?data:null
  const items=current?.items||[]
  const visible=items.filter(item=>[nameFor(item,section),item.document_title,item.document_id].some(v=>String(v||'').toLowerCase().includes(query.trim().toLowerCase())))
  const pending=loading||!current&&!error
  const disabled=Boolean(busyId)||pending
  const Icon=SECTIONS.find(s=>s.id===section).icon
  return <ClientsWorkspace title="Trash" contentClassName="fs-workspace">
    <header className="fs-heading"><div><h1>Trash</h1><p>Restore deleted items or permanently remove them.</p></div><button className="fs-icon" type="button" onClick={()=>{setNotice(null);void loadTrash()}} disabled={loading||Boolean(busyId)} aria-label="Refresh Trash"><RefreshCw size={17}/></button></header>
    <div className="fs-note fs-warning-note"><AlertTriangle size={19}/><div><strong>Trash retention: 30 days</strong><p>When scheduled cleanup is enabled, eligible items are removed after 30 days, including verified private Google Drive backups. Templates used by cases or documents are retained. Unbacked template content can expire after 15 days.</p></div></div>
    {error&&<p className="alert alert-error" role="alert">{error}</p>}
    {notice&&<p className={notice.queued?'fs-note':'alert alert-success'} role="status">{notice.text}</p>}
    <section className="fs-panel">
      <nav className="fs-tabs" role="tablist" aria-label="Trash categories">{SECTIONS.filter(s=>s.id!=='templates'||templateAdmin).map(({id,label,icon:TabIcon})=><button key={id} type="button" role="tab" aria-selected={section===id} disabled={Boolean(busyId)} onClick={()=>changeSection(id)}><TabIcon size={16}/>{label}<span className="fs-count">{counts[id]??'—'}</span></button>)}</nav>
      <div className="fs-filters"><label className="fs-search"><Search size={17}/><input type="search" aria-label="Search deleted items on this page" placeholder="Search deleted items…" value={query} onChange={e=>setQuery(e.target.value)}/></label></div><p className="fs-filter-note">Search applies to the current page.{section==='versions'&&' Version Trash shows up to the latest 500 records returned by the existing API.'}</p>
      {pending?<Loading/>:!current?<div className="fs-empty"><button className="fs-secondary" type="button" onClick={()=>void loadTrash()}>Retry</button></div>:<><div className="fs-trash-list">{visible.map(item=>{
        const label=nameFor(item,section),days=remaining(item)
        const templateState=section==='templates'?templateTrashState(item):null
        const retry=templateState?.action==='retry'
        const retention=templateState
          ? (templateState.blockers.length?'Retained in Trash':'30-day retention for eligible items')
          : days===null?'Auto-delete after 30 days':days+' day'+(days===1?'':'s')+' remaining'
        return <article className="fs-trash-row" key={item.id}>
          <span className="fs-symbol"><Icon size={19}/></span>
          <div className="fs-trash-copy">
            <h3>{label}</h3>
            {section==='versions'&&<p>{item.document_title||'Document'} · {item.document_id}</p>}
            <p>Deleted {formatDate(item.deleted_at)}</p>
            <span className={'fs-status '+(days!==null&&days<=3?'fs-danger-status':'fs-warning')}>
              <Clock3 size={13}/>{retention}
            </span>
            {templateState?.blockers.map(message=><p className="fs-cleanup" key={message}>{message}</p>)}
            {templateState?.cleanupMessage&&<p className="fs-cleanup">{templateState.cleanupMessage}</p>}
            {templateState&&item.content_expired&&<p className="fs-cleanup">Expired template content cannot be recovered.</p>}
            {!templateState&&item.drive_cleanup_pending&&<p className="fs-cleanup">Google Drive cleanup pending. Retry permanent deletion after reconnecting Drive.</p>}
          </div>
          <div className="fs-tools">
            <button className="fs-secondary" type="button" disabled={disabled||templateState?.canRestore===false} onClick={()=>setConfirm({item,category:section,permanent:false})}><RotateCcw size={15}/> Restore</button>
            {(!templateState||templateState.action)&&<button className="fs-danger" type="button" disabled={disabled} onClick={()=>setConfirm({item,category:section,permanent:true,retry})}><Trash2 size={15}/> {retry?'Retry cleanup':'Delete permanently'}</button>}
            {busyId===item.id&&<span role="status">Working…</span>}
          </div>
        </article>
      })}{!visible.length&&<div className="fs-empty"><span className="fs-symbol"><Trash2 size={24}/></span><h3>{items.length?'No matching items on this page':'No deleted items'}</h3><p>{items.length?'Change your search or navigate to another page.':'Deleted '+(section==='templates'?'templates and template versions':section==='versions'?'formatted versions':section==='audio'?'audio recordings':'documents')+' will appear here.'}</p></div>}</div>
      <Pager profileLayout page={page} pagination={current.pagination} recordCount={items.length} disabled={disabled} change={changePage}/></>}
    </section>
    {confirm&&<StorageConfirm
      title={confirm.retry?'Retry Google Drive cleanup?':confirm.permanent?'Permanently delete item?':'Restore item?'}
      message={confirm.permanent
        ? 'Permanently delete '+typeFor(confirm.category)+' “'+nameFor(confirm.item,confirm.category)+'”? '+(confirm.category==='templates'
          ? 'Any private backup verified by DocsBee will also be deleted. Once cleanup starts, the deletion cannot be undone.'
          : 'All DocsBee data and associated Google Drive files will be erased. This cannot be undone.')
        : 'Restore “'+nameFor(confirm.item,confirm.category)+'” to its original library?'+(confirm.item.cleanup?' This cancels the pending cleanup.':'')}
      confirmLabel={confirm.retry?'Retry cleanup':confirm.permanent?'Delete permanently':'Restore'}
      danger={confirm.permanent} onCancel={()=>setConfirm(null)}
      onConfirm={()=>{const {item,category,permanent}=confirm;setConfirm(null);void runAction(item,category,permanent)}}/>}
  </ClientsWorkspace>
}
