import { CasePerformance, CaseOutcome, OutcomeBadge } from '../features/cases/CasePerformance'
import CaseDocumentCreator from '../features/cases/CaseDocumentCreator'
import CaseCreationForm from '../features/cases/CaseCreationForm'
import PaymentPanel from '../features/payments/PaymentPanel'
import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import ClientsWorkspace from '../features/clients/ClientsWorkspace'
import { BriefcaseBusiness, FileText, CircleCheck, Clock3, Plus, ArrowUpRight, LayoutGrid, List, RefreshCw, Search, Pencil, Trash2, X, Wallet, Users, FolderOpen, LayoutDashboard } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { can, get, patch, put, remove, members, member, notify } from '../features/clients/clientsApi'
import { Loading, Pager, RecordForm } from '../features/clients/ClientControls'
import { useList } from '../features/clients/useList'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
import './cases.css'
import LegalClassification from '../components/LegalClassification'
import SupportingFiles from '../features/clients/SupportingFiles'
import '../features/clients/profileV2.css'
import './casesRedesign.css'
import './caseWorkspaceV2.css'
import ProfileActions from '../features/clients/ProfileActions'

const statuses={active:'Active',pending:'Pending',on_hold:'On hold',closed:'Closed'}
const fields=[['case_title','Case title','text',true],['case_type','Case type','text',true],['case_number','Case number'],['court_name','Court name'],['description','Description','textarea'],['status','Status','status',true],['filing_date','Filing date','date'],['next_hearing_date','Next hearing date','date']]

function Name({id,client=false,avatar=false}){
 const [name,setName]=useState('')
 useEffect(()=>{let active=true;(client?get('/clients/'+id):member(id)).then(u=>{if(active)setName([u.first_name,u.last_name].filter(Boolean).join(' ')||u.email||id)}).catch(()=>{});return()=>{active=false}},[id,client])
 return avatar?<><span className="case-avatar" aria-hidden="true">{name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'?'}</span><div className="case-lawyer-name"><strong>{name||'—'}</strong><small>Assigned lawyer</small></div></>:<span>{name||'—'}</span>
}
function LawyerPicker({selected,onChange,disabled}){
 const [search,setSearch]=useState(''),[page,setPage]=useState(1),[result,setResult]=useState({key:'',items:[],page:0,pagination:{},error:''}),[retry,setRetry]=useState(0)
 const key=JSON.stringify([search,retry])
 useEffect(()=>{let active=true;members(page,search).then(data=>{if(active)setResult({key,page,items:data.items,pagination:data.pagination,error:''})}).catch(e=>{if(active)setResult({key,page,items:[],pagination:{},error:getApiErrorMessage(e)})});return()=>{active=false}},[page,search,key])
 const loading=result.key!==key||result.page!==page,rows=loading?[]:result.items
 return <fieldset className="case-lawyer-picker" disabled={disabled}><legend>Select lawyers</legend><input className="case-lawyer-search" aria-label="Search lawyers" placeholder="Search by name or email" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><div className="case-lawyer-options">{rows.map(u=>{const eligible=u.can_view_clients&&u.can_view_cases;return <label className="case-lawyer-choice" key={u.id}><input type="checkbox" disabled={!eligible} checked={selected.some(x=>x.id===u.id)} onChange={e=>onChange(e.target.checked?[...selected,u]:selected.filter(x=>x.id!==u.id))}/><span className="case-choice-avatar">{(u.first_name||'?')[0]}{(u.last_name||'')[0]}</span><span className="case-choice-details"><strong>{u.first_name} {u.last_name}</strong><small>{u.role_name||'User'}</small>{!eligible&&<small className="case-choice-warning">Requires client and case viewing permissions</small>}</span></label>})}{loading&&<Loading/>}{!loading&&!rows.length&&!result.error&&<p>No matching lawyers.</p>}{!loading&&result.error&&<p role="alert">{result.error} <button type="button" onClick={()=>setRetry(v=>v+1)}>Retry</button></p>}</div>{!loading&&!result.error&&<div className="case-lawyer-pages"><Pager page={page} pagination={result.pagination} change={setPage}/></div>}<div className="case-selection-summary">{selected.length} selected{selected.length>0&&<span> · {selected.map(u=>u.first_name+' '+u.last_name).join(', ')}</span>}</div></fieldset>
}
function Assignments({item}){
 const [revision,refresh]=useState(0),[selected,setSelected]=useState([]),[adding,setAdding]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(1)
 const path='/cases/'+item.id+'/assignments',data=useList(path,page,'','active',revision)
 async function action(fn){setBusy(true);setError('');try{await fn()}catch(e){setError(getApiErrorMessage(e))}finally{refresh(v=>v+1);setBusy(false)}}
 return <section className="cm-panel case-content v2-team"><div className="case-heading"><div><h2>Case team</h2><p>Manage the team working on this case.</p></div>{!item.is_archived&&<button className="primary-button" onClick={()=>setAdding(v=>!v)}>{adding?'Close':'+ Assign lawyers'}</button>}</div><p className="vp-note"><Users size={17}/>{!data.loading&&!data.error?(data.pagination.total_records??0)+' assigned lawyers · ':''}Only eligible account members can be assigned.</p>{data.loading?<Loading/>:data.error?<p role="alert">{data.error} <button type="button" onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<div className="vp-records">{data.items.map(a=><div className="case-lawyer-row" key={a.user_id}><Name id={a.user_id} avatar/>{!item.is_archived&&<button className="v2-remove-lawyer" disabled={busy} onClick={()=>{if(window.confirm('Remove this case assignment?'))action(async()=>{await remove(path+'/'+a.user_id);if(data.items.length===1&&page>1)setPage(p=>p-1)})}}>Remove</button>}</div>)}{!data.items.length&&<p className="case-empty">No lawyers assigned yet.</p>}</div>}{!data.loading&&!data.error&&<Pager profileLayout page={page} pagination={data.pagination} recordCount={data.items.length} disabled={busy} change={setPage}/>}{!item.is_archived&&adding&&<div className="cm-modal case-assignment-modal"><section role="dialog" aria-modal="true" aria-label="Assign lawyers"><header className="case-heading"><h2>Assign lawyers</h2><button type="button" aria-label="Close" disabled={busy} onClick={()=>setAdding(false)}><X size={18}/></button></header><LawyerPicker selected={selected} onChange={setSelected} disabled={busy}/><button className="primary-button case-assign-submit" disabled={busy||!selected.length} onClick={()=>action(async()=>{for(const u of selected)await put(path+'/'+u.id);setSelected([]);setPage(1);setAdding(false)})}>Assign selected lawyers</button>{error&&<p role="alert">{error}</p>}</section></div>}{error&&<p role="alert">{error}</p>}</section>
}
function CaseDocuments({item,user,setCreating,revision,refresh}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(1),[query,setQuery]=useState('')
 const [layout,setLayout]=useState(()=>{try{return localStorage.getItem('voicedocs_case_documents_view')==='grid'?'grid':'list'}catch{return 'list'}})
 const docs=useList('/cases/'+item.id+'/documents',page,'','active',revision)
 function changeLayout(v){setLayout(v);try{localStorage.setItem('voicedocs_case_documents_view',v)}catch{/* storage unavailable */}}
 const primary=useList('/cases/'+item.id+'/documents',1,'','active',revision)
 const filtered=docs.items.filter(d=>[d.title,d.document_type,d.legal_category,d.document_language].some(v=>String(v||'').toLowerCase().includes(query.toLowerCase())))
 async function trash(d){
  if(busy||!d.can_delete||d.is_primary_case_document||!window.confirm('Move this document to Trash?'))return
  setBusy(true);setError('')
  try{await remove('/documents/'+d.id);if(docs.items.length===1&&page>1)setPage(p=>p-1);refresh(v=>v+1)}catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 return <section className="cm-panel case-content v2-documents"><div className="case-heading"><div><h2>Case documents</h2><p>Primary, supporting and other documents for this case.</p></div>{!item.is_archived&&can(user,'cases.update')&&can(user,'clients.view')&&<button className="primary-button" onClick={()=>setCreating(true)}>+ New document</button>}</div><PrimaryDocument data={primary}/><div className="v2-section-tools"><h3>All case documents</h3><ViewToggle layout={layout} change={changeLayout}/></div><CaseSearch value={query} change={setQuery} placeholder="Search documents on this page…"/><p className="v2-filter-note">Search applies to the current page only.</p>
 {error&&<p role="alert">{error}</p>}
 {docs.loading?<Loading/>:docs.error?<p role="alert">{docs.error} <button type="button" onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<div className={'vp-records v2-doc-records v2-doc-'+layout}>{filtered.map(d=><div className="case-doc-row" key={d.id}><Link className="case-doc-link" to={'/documents/'+d.id}><span className="case-doc-icon" aria-hidden="true"><FileText size={20}/></span><span className="case-doc-info"><strong>{d.title}</strong><span className="case-doc-meta">{d.is_primary_case_document?'Primary document · Protected':d.source_type==='template'?'Supporting document':d.source_type==='blank_case'?'Blank document':'Other document'}{d.document_language?' · '+d.document_language.toUpperCase():''}</span><LegalClassification category={d.legal_category} type={d.document_type}/><span className="case-doc-meta case-backup-status" data-backup={d.backup_status}>{d.backup_status==='backed_up'?'Backed up':d.backup_status==='not_backed_up'?'Not backed up':(d.backup_status||'Unknown backup status').replaceAll('_',' ')} · Updated {d.updated_at?new Date(d.updated_at).toLocaleDateString():'—'}</span></span></Link><div className="v2-doc-actions"><Link to={'/documents/'+d.id} aria-label={'Open '+d.title}>Open <ArrowUpRight size={14}/></Link><ProfileActions label={'Actions for '+d.title}><Link to={'/documents/'+d.id}>Open document</Link>{d.can_delete&&!d.is_primary_case_document&&<button type="button" disabled={busy} onClick={()=>trash(d)}><Trash2 size={15}/> Move to Trash</button>}</ProfileActions></div></div>)}{!filtered.length&&<p className="case-empty">{docs.items.length?'No matching documents on this page.':'No documents yet. Create a draft to get started.'}</p>}</div>}{!docs.loading&&!docs.error&&<Pager profileLayout page={page} pagination={docs.pagination} recordCount={docs.items.length} disabled={busy} change={v=>{setPage(v);setQuery('')}}/>}</section>
}
function PrimaryDocument({data}){
 const primary=data.items.find(d=>d.is_primary_case_document)
 return <section className="v2-primary-card"><div><small>PRIMARY DOCUMENT</small>{data.loading?<Loading/>:data.error?<p>Primary document unavailable.</p>:primary?<><h3>{primary.title}</h3><p>Protected from deletion · {primary.backup_status==='backed_up'?'Backed up':primary.backup_status==='not_backed_up'?'Not backed up':(primary.backup_status||'Unknown backup status').replaceAll('_',' ')}</p></>:<p>No accessible primary document.</p>}</div>{!data.loading&&!data.error&&primary&&<Link className="primary-button" to={'/documents/'+primary.id}>Open document <ArrowUpRight size={16}/></Link>}</section>
}
function CaseOverview({item,user,revision,setTab}){
 const docs=useList(can(user,'clients.view')?'/cases/'+item.id+'/documents':null,1,'','active',revision)
 const team=useList(can(user,'clients.assign')?'/cases/'+item.id+'/assignments':null,1,'','active',revision)
 return <section className="case-content v2-overview"><header className="vp-heading"><div><h2>Case overview</h2><p>Everything important about this case in one place.</p></div></header><div className="v2-overview-grid"><div><section className="v2-info-card"><h2>Case information</h2><dl className="case-info-grid">{[['Client',can(user,'clients.view')?<Link to={'/clients/'+item.client_id}><Name id={item.client_id} client/></Link>:'Restricted'],['Legal category',<LegalClassification category={item.legal_category}/>],['Case type',item.case_type],['Filing date',item.filing_date],['Court',item.court_name],['Next hearing',item.next_hearing_date]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'—'}</dd></div>)}</dl></section><section className="v2-info-card"><h2>Case description</h2><p>{item.description||'No description added.'}</p></section><CaseOutcome key={item.id+":"+String(item.outcome_updated_at||"")} item={item} editable={!item.is_archived&&can(user,'cases.update')}/></div><div>{can(user,'clients.view')&&<PrimaryDocument data={docs}/>} {can(user,'clients.assign')&&<section className="v2-info-card"><h2>Case team</h2>{team.loading?<Loading/>:team.error?<p>Team unavailable. Open Assigned lawyers to retry.</p>:<>{team.items.slice(0,3).map(a=><div className="v2-team-preview" key={a.user_id}><Name id={a.user_id} avatar/></div>)}{!team.items.length&&<p>No lawyers assigned yet.</p>}</>}<button className="v2-text-action" type="button" onClick={()=>setTab('lawyers')}>View assigned lawyers <ArrowUpRight size={15}/></button></section>}</div></div></section>
}
function CaseDetail({id,user}){
 const [tabParams,setTabParams]=useSearchParams()
 const tab=tabParams.get('tab')||'overview'
 function setTab(key){setTabParams(previous=>{const next=new URLSearchParams(previous);if(key==='overview')next.delete('tab');else next.set('tab',key);return next},{replace:true})}
 const [item,setItem]=useState(null),[error,setError]=useState(''),[edit,setEdit]=useState(false),[revision,refresh]=useState(0),[creating,setCreating]=useState(false),[documentRevision,refreshDocuments]=useState(0)
 useEffect(()=>{let active=true;get('/cases/'+id).then(c=>{if(active){setItem(c);setError('')}}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[id,revision])
 if(error)return <p role="alert">{error} <button type="button" onClick={()=>refresh(v=>v+1)}>Retry</button></p>
 if(!item)return <Loading/>
 const createDocument=!item.is_archived&&can(user,'cases.update')&&can(user,'clients.view')
 const tabs=[['overview','Overview',LayoutDashboard],...(can(user,'payments.view')?[['payments','Payments',Wallet]]:[]),...(can(user,'clients.assign')?[['lawyers','Assigned lawyers',Users]]:[]),['documents','Case documents',FileText],...(can(user,'client_files.view')||can(user,'client_files.upload')?[['files','Client documents',FolderOpen]]:[])]
 const activeTab=tabs.some(([key])=>key===tab)?tab:'overview'
 return <div className="case-workspace-v2"><div className="v2-breadcrumb"><Link to="/cases">Cases</Link> / <span>{item.case_title}</span></div><header className="v2-case-hero"><div className="v2-hero-top"><span className="vc-case-hero-icon"><BriefcaseBusiness size={26}/></span><div className="vc-case-hero-copy"><span className="case-eyebrow"><LegalClassification category={item.legal_category} type={item.case_type}/> · {item.case_number||'No case number'}</span><h1>{item.case_title}</h1><div className="v2-case-identity"><span className={'case-status case-status-'+(item.is_archived?'archived':item.status)}>{item.is_archived?'Archived':statuses[item.status]}</span><OutcomeBadge outcome={item.outcome}/>{can(user,'clients.view')&&<Link to={'/clients/'+item.client_id}><Name id={item.client_id} client/></Link>}</div></div><div className="vc-case-hero-actions">{can(user,'cases.update')&&!item.is_archived&&<button className="case-secondary" type="button" onClick={()=>setEdit(true)}><Pencil size={15}/> Edit case</button>}{createDocument&&<button className="primary-button" type="button" onClick={()=>setCreating(true)}><Plus size={17}/> New document</button>}</div></div><dl className="v2-hero-meta">{[['Court',item.court_name],['Next hearing',item.next_hearing_date],['Case number',item.case_number]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'Not assigned'}</dd></div>)}</dl></header>
 <section className="vc-detail-panel vp-profile"><nav className="case-tabs case-detail-tabs" aria-label="Case details">{tabs.map(([key,label,Icon])=><button key={key} type="button" aria-pressed={activeTab===key} onClick={()=>setTab(key)}><Icon size={16}/> {label}</button>)}</nav><div className="vc-detail-body">
 {activeTab==='overview'&&<CaseOverview item={item} user={user} revision={revision+documentRevision} setTab={setTab}/>}
 {activeTab==='payments'&&can(user,'payments.view')&&<PaymentPanel profileLayout key={item.id} clientId={item.client_id} caseId={item.id} user={user} archived={item.is_archived}/>}
 {activeTab==='lawyers'&&can(user,'clients.assign')&&<Assignments item={item}/>}
 {activeTab==='documents'&&<CaseDocuments item={item} user={user} revision={documentRevision} refresh={refreshDocuments} setCreating={setCreating}/>}
 {activeTab==='files'&&(can(user,'client_files.view')||can(user,'client_files.upload'))&&<SupportingFiles client={{id:item.client_id,is_archived:item.is_archived}} user={user} compact profileLayout caseWorkspace/>}
 </div></section>{creating&&createDocument&&<div className="cm-modal v2-document-create-modal"><div role="dialog" aria-modal="true" aria-label="New case document"><CaseDocumentCreator item={item} close={()=>{setCreating(false);refreshDocuments(v=>v+1)}}/></div></div>}
 {edit&&can(user,'cases.update')&&!item.is_archived&&<RecordForm title="Edit case" fields={fields} initial={item} close={()=>setEdit(false)} submit={async payload=>{await patch('/cases/'+id,payload);refresh(v=>v+1)}}/>}</div>
}
function CaseSearch({value,change,placeholder}) {
 return <label className="vc-search"><Search size={17}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>change(e.target.value)}/>{value&&<button type="button" aria-label="Clear search" onClick={()=>change('')}><X size={16}/></button>}</label>
}
function ViewToggle({layout,change}) {
 return <div className="vd-view-toggle" role="group" aria-label="Record view"><button type="button" aria-pressed={layout==='grid'} onClick={()=>change('grid')}><LayoutGrid size={16}/> Grid</button><button type="button" aria-pressed={layout==='list'} onClick={()=>change('list')}><List size={16}/> List</button></div>
}
function CaseStat({label,icon:Icon,data,tone,selected,choose}) {
 return <button type="button" className="vc-stat" aria-pressed={selected} onClick={choose}><span className="vc-stat-top"><span className={'vc-stat-icon '+tone}><Icon size={20}/></span><ArrowUpRight size={17}/></span><strong>{data.loading?'…':data.error?'—':data.pagination?.total_records??'—'}</strong><b>{label}</b><small>{data.error?'Count unavailable':'View matching cases'}</small></button>
}
function UnassociatedDocuments({layout,changeLayout}){
 const [page,setPage]=useState(1),[search,setSearch]=useState(''),[revision,refresh]=useState(0)
 const data=useList('/documents/unassociated',page,search,'active',revision)
 return <section className="vc-case-directory vc-directory"><header className="vc-panel-head"><h2>Documents without a case {!data.loading&&!data.error&&<span className="vc-count">{data.pagination?.total_records??0}</span>}</h2><div className="vc-tools"><ViewToggle layout={layout} change={changeLayout}/><button className="vc-icon-button" type="button" aria-label="Refresh documents" onClick={()=>refresh(v=>v+1)}><RefreshCw size={17}/></button></div></header><div className="vc-filterbar"><CaseSearch value={search} change={v=>{setSearch(v);setPage(1)}} placeholder="Search documents…"/><Link className="vc-case-link" to="/documents">Full documents workspace</Link></div>
 {data.loading?<Loading/>:data.error?<p role="alert" className="vc-state">{data.error}<button onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<><div className={'vc-other-records vc-other-'+layout}>{data.items.map(d=><article key={d.id} className="vc-other-record"><span className="vc-case-icon"><FileText size={20}/></span><div><Link className="vc-name" to={'/documents/'+d.id}>{d.title}</Link><small>Updated {d.updated_at?new Date(d.updated_at).toLocaleDateString('en-IN'):'—'}</small></div><Link className="vc-case-link" to={'/documents/'+d.id}>Open <ArrowUpRight size={15}/></Link></article>)}{!data.items.length&&<p className="vc-state">No documents without a case.</p>}</div><Pager profileLayout page={page} pagination={data.pagination} recordCount={data.items.length} change={setPage}/></>}
 </section>
}
function CaseList({user}){
 const [page,setPage]=useState(1),[search,setSearch]=useState(''),[status,setStatus]=useState(''),[revision,refresh]=useState(0),[tab,setTab]=useState(can(user,'cases.view')||can(user,'cases.create')?'cases':'documents')
 const [layout,setLayout]=useState(()=>{try{return localStorage.getItem('voicedocs_case_view')==='grid'?'grid':'list'}catch{return 'list'}})
 const path=can(user,'cases.view')?'/cases':null
 const data=useList(path,page,search,'active',revision,status)
 const all=useList(path,1,'','active',revision), active=useList(path,1,'','active',revision,'active'), pending=useList(path,1,'','active',revision,'pending'), closed=useList(path,1,'','active',revision,'closed')
 function changeLayout(v){setLayout(v);try{localStorage.setItem('voicedocs_case_view',v)}catch{/* storage unavailable */}}
 function choose(v){setTab('cases');setStatus(v);setSearch('');setPage(1)}
 return <><header className="vc-heading"><div><h1>Cases</h1><p>Organize and manage your legal cases.</p></div>{tab==='cases'&&can(user,'cases.create')?<Link className="primary-button" to="/cases/new"><Plus size={17}/> New case</Link>:tab==='documents'?<Link className="primary-button" to="/documents/new"><Plus size={17}/> New document</Link>:null}</header>
 {path&&<div className="vc-stats vc-case-stats">{[['Total cases',BriefcaseBusiness,all,'blue',''],['Active cases',CircleCheck,active,'green','active'],['Pending cases',Clock3,pending,'gold','pending'],['Closed cases',CircleCheck,closed,'gray','closed']].map(([label,icon,count,tone,value])=><CaseStat key={label} label={label} icon={icon} data={count} tone={tone} selected={tab==='cases'&&status===value} choose={()=>choose(value)}/>)}</div>}
 {path&&tab==='cases'&&<CasePerformance/>}
 <nav className="vc-tabs vc-case-workspace-tabs" aria-label="Case workspace"><button type="button" aria-pressed={tab==='cases'} onClick={()=>setTab('cases')}>Cases</button><button type="button" aria-pressed={tab==='documents'} onClick={()=>setTab('documents')}>Other documents</button></nav>
 {tab==='documents'?<UnassociatedDocuments layout={layout} changeLayout={changeLayout}/>:<section className="vc-case-directory vc-directory"><header className="vc-panel-head"><h2>Case directory {path&&!data.loading&&!data.error&&<span className="vc-count">{data.pagination?.total_records??0}</span>}</h2><div className="vc-tools"><ViewToggle layout={layout} change={changeLayout}/><button className="vc-icon-button" type="button" aria-label="Refresh cases" onClick={()=>refresh(v=>v+1)}><RefreshCw size={17}/></button></div></header>
 <div className="vc-filterbar vc-case-filters"><CaseSearch value={search} change={v=>{setSearch(v);setPage(1)}} placeholder="Search cases…"/><select aria-label="Case status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All statuses</option>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
 {!path?<p className="vc-state">Case viewing permission required.</p>:data.loading?<Loading/>:data.error?<p role="alert" className="vc-state">{data.error} <button type="button" onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<>
 {layout==='list'&&data.items.length>0&&<div className="vc-case-list-head"><span>Case name / type</span><span>Client</span><span>Status</span><span>Next hearing</span><span/></div>}
 <div className={'vc-case-records vc-case-'+layout}>{data.items.map(c=><article className="vc-case-record" key={c.id}>
 <div className="vc-case-identity"><span className="vc-case-icon"><BriefcaseBusiness size={20}/></span><div><Link className="vc-name" to={'/cases/'+c.id}>{c.case_title}</Link><small>{c.case_number||'No case number'}</small><LegalClassification category={c.legal_category} type={c.case_type}/><OutcomeBadge outcome={c.outcome}/></div></div>
 <div className="vc-case-client"><small>Client</small><Name id={c.client_id} client/></div><span className={'case-status case-status-'+c.status}>{statuses[c.status]}</span><div className="vc-case-hearing"><small>Next hearing</small>{c.next_hearing_date||'Not scheduled'}</div><div className="vc-case-open"><small>{c.court_name||'Court not specified'}</small><Link className="vc-case-link" aria-label={'Open '+c.case_title} to={'/cases/'+c.id}><span>Open case</span><ArrowUpRight size={17}/></Link></div></article>)}{!data.items.length&&<div className="vc-state"><BriefcaseBusiness size={28}/><strong>No cases found</strong><p>Try changing the search or status filter.</p></div>}</div>
 <Pager profileLayout page={page} pagination={data.pagination} recordCount={data.items.length} change={setPage}/>
 </>}</section>}
 </>
}
function CreateCasePage({user,clientId,fromHome}){
 const navigate=useNavigate(),[result,setResult]=useState(null)
 const allowed=can(user,'cases.create')
 useEffect(()=>{if(!clientId||!allowed||!can(user,'clients.view'))return;let active=true;get('/clients/'+encodeURIComponent(clientId)).then(client=>{if(active)setResult({clientId,client})}).catch(e=>{if(active)setResult({clientId,error:getApiErrorMessage(e)})});return()=>{active=false}},[clientId,allowed,user])
 const back=clientId&&can(user,'clients.view')?'/clients/'+encodeURIComponent(clientId):fromHome?'/':'/cases'
 if(!allowed)return <p>Case creation permission required. <Link to="/cases">Back to cases</Link></p>
 if(clientId&&!can(user,'clients.view'))return <p>Client viewing permission required. <Link to="/cases/new">Create without preselection</Link></p>
 if(clientId&&result?.clientId!==clientId)return <Loading/>
 if(clientId&&(result?.error||result?.client?.is_archived))return <p role="alert">{result.error||'Cannot create a case for an archived client.'} <Link to={back}>Go back</Link></p>
 return <CaseCreationForm fullPage user={user} initialClient={clientId?result.client:null} close={()=>navigate(back)} saved={item=>{notify('success','Case saved',item.case_title);navigate(can(user,'cases.view')?'/cases/'+item.id:back,{replace:true})}}/>
}
export default function CasesPage({mode}){
 const {user}=useAuth(),{caseId}=useParams()
 const [params]=useSearchParams(),location=useLocation(),clientId=params.get('client_id')
 const key=JSON.stringify([user?.id,user?.account_id,mode,caseId||'directory',clientId])
 return <ClientsWorkspace title="Cases" contentClassName="cases-workspace vc-cases-workspace">{mode==='create'?<CreateCasePage key={key} user={user} clientId={clientId} fromHome={location.state?.fromHome===true}/>:caseId?<CaseDetail key={key} id={caseId} user={user}/>:<CaseList key={key} user={user}/>}</ClientsWorkspace>
}
