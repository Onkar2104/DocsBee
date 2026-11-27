import CaseDocumentCreator from '../features/cases/CaseDocumentCreator'
import CaseCreationForm from '../features/cases/CaseCreationForm'
import PaymentPanel from '../features/payments/PaymentPanel'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import { useAuth } from '../context/useAuth'
import { can, get, patch, put, remove, members, member, notify } from '../features/clients/clientsApi'
import { Loading, Pager, RecordForm } from '../features/clients/ClientControls'
import { useList } from '../features/clients/useList'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
import './cases.css'
import LegalClassification from '../components/LegalClassification'
import SupportingFiles from '../features/clients/SupportingFiles'
import { useMore } from '../features/clients/useMore'
import { More } from '../features/clients/More'

const statuses={active:'Active',pending:'Pending',on_hold:'On hold',closed:'Closed'}
const fields=[['case_title','Case title','text',true],['case_type','Case type','text',true],['case_number','Case number'],['court_name','Court name'],['description','Description','textarea'],['status','Status','status',true],['filing_date','Filing date','date'],['next_hearing_date','Next hearing date','date']]

function Name({id,client=false}){
 const [name,setName]=useState('')
 useEffect(()=>{let active=true;(client?get('/clients/'+id):member(id)).then(u=>{if(active)setName([u.first_name,u.last_name].filter(Boolean).join(' ')||u.email||id)}).catch(()=>{});return()=>{active=false}},[id,client])
 return <span>{name||'—'}</span>
}
function LawyerPicker({selected,onChange,disabled}){
 const [search,setSearch]=useState(''),[page,setPage]=useState(1),[result,setResult]=useState({key:'',items:[],page:0,next:false,error:''})
 const key=search
 useEffect(()=>{let active=true;members(page,search).then(data=>{if(active)setResult(old=>({key,page,items:[...new Map([...(page>1&&old.key===key?old.items:[]),...data.items].map(u=>[u.id,u])).values()],next:data.pagination.has_next,error:''}))}).catch(e=>{if(active)setResult(old=>({key,page,items:old.key===key?old.items:[],next:false,error:getApiErrorMessage(e)}))});return()=>{active=false}},[page,search,key])
 const rows=result.key===key?result.items:[],loading=result.key!==key||result.page!==page
 return <fieldset className="case-lawyer-picker" disabled={disabled}><legend>Select lawyers</legend><input className="case-lawyer-search" aria-label="Search lawyers" placeholder="Search by name or email" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><div className="case-lawyer-options">{rows.map(u=>{const eligible=u.can_view_clients&&u.can_view_cases;return <label className="case-lawyer-choice" key={u.id}><input type="checkbox" disabled={!eligible} checked={selected.some(x=>x.id===u.id)} onChange={e=>onChange(e.target.checked?[...selected,u]:selected.filter(x=>x.id!==u.id))}/><span className="case-choice-avatar">{(u.first_name||'?')[0]}{(u.last_name||'')[0]}</span><span className="case-choice-details"><strong>{u.first_name} {u.last_name}</strong><small>{u.role_name||'User'}</small>{!eligible&&<small className="case-choice-warning">Requires client and case viewing permissions</small>}</span></label>})}{loading&&<Loading/>}{!loading&&!rows.length&&!result.error&&<p>No matching lawyers.</p>}{result.error&&<p role="alert">{result.error}</p>}</div>{!loading&&result.next&&<button type="button" className="case-secondary" onClick={()=>setPage(p=>p+1)}>Load more lawyers</button>}<div className="case-selection-summary">{selected.length} selected{selected.length>0&&<span> · {selected.map(u=>u.first_name+' '+u.last_name).join(', ')}</span>}</div></fieldset>
}
function Assignments({item}){
 const [revision,refresh]=useState(0),[selected,setSelected]=useState([]),[adding,setAdding]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const path='/cases/'+item.id+'/assignments',data=useMore(path,revision)
 async function action(fn){setBusy(true);setError('');try{await fn()}catch(e){setError(getApiErrorMessage(e))}finally{refresh(v=>v+1);setBusy(false)}}
 return <section className="cm-panel case-content"><div className="case-heading"><div><h2>Assigned lawyers</h2><p>Manage the team working on this case.</p></div>{!item.is_archived&&<button className="primary-button" onClick={()=>setAdding(v=>!v)}>{adding?'Close':'+ Assign lawyers'}</button>}</div>{data.loading&&!data.items.length?<Loading/>:data.items.map(a=><div className="case-lawyer-row" key={a.user_id}><span className="case-avatar">👤</span><div className="case-lawyer-name"><strong><Name id={a.user_id}/></strong><small>Assigned lawyer</small></div><button disabled={busy} onClick={()=>{if(window.confirm('Remove this case assignment?'))action(()=>remove(path+'/'+a.user_id))}}>Remove</button></div>)}{!data.loading&&!data.items.length&&!data.error&&<p className="case-empty">No lawyers assigned yet.</p>}<More data={data}/>{!item.is_archived&&adding&&<div className="case-picker-panel"><LawyerPicker selected={selected} onChange={setSelected} disabled={busy}/><button className="primary-button case-assign-submit" disabled={busy||!selected.length} onClick={()=>action(async()=>{for(const u of selected)await put(path+'/'+u.id);setSelected([]);setAdding(false)})}>Assign selected lawyers</button></div>}{error&&<p role="alert">{error}</p>}</section>
}
function CaseDocuments({item,user}){
 const [creating,setCreating]=useState(false),[revision,refresh]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const docs=useMore('/cases/'+item.id+'/documents',revision)
 async function trash(d){
  if(busy||!d.can_delete||!window.confirm('Move this document to Trash?'))return
  setBusy(true);setError('')
  try{await remove('/documents/'+d.id);refresh(v=>v+1)}catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 return <section className="cm-panel case-content"><div className="case-heading"><div><h2>Case documents</h2><p>Primary, supporting and other documents for this case.</p></div>{!item.is_archived&&can(user,'cases.update')&&can(user,'clients.view')&&<button className="primary-button" onClick={()=>setCreating(true)}>+ New document</button>}</div>{creating&&<CaseDocumentCreator item={item} close={()=>setCreating(false)}/>}
 {error&&<p role="alert">{error}</p>}
 {docs.loading&&!docs.items.length?<Loading/>:<>{docs.items.map(d=><div className="case-doc-row" key={d.id}><Link className="case-doc-link" to={'/documents/'+d.id}><span className="case-doc-icon" aria-hidden="true">▤</span><span className="case-doc-info"><strong>{d.title}</strong><span className="case-doc-meta">{d.is_primary_case_document?'Primary document · Protected':d.source_type==='template'?'Supporting document':d.source_type==='blank_case'?'Blank document':'Other document'}{d.document_language?' · '+d.document_language.toUpperCase():''}</span><LegalClassification category={d.legal_category} type={d.document_type}/><span className="case-doc-meta">{d.backup_status==='backed_up'?'Backed up':d.backup_status==='not_backed_up'?'Not backed up':(d.backup_status||'Unknown backup status').replaceAll('_',' ')} · Updated {d.updated_at?new Date(d.updated_at).toLocaleDateString():'—'}</span></span></Link>{d.can_delete&&!d.is_primary_case_document&&<button type="button" className="case-secondary" disabled={busy} onClick={()=>trash(d)} aria-label={'Move '+d.title+' to Trash'}>Trash</button>}<Link to={'/documents/'+d.id} aria-label={'Open '+d.title}>Open</Link></div>)}{!docs.items.length&&!docs.error&&<p className="case-empty">No documents yet. Create a draft to get started.</p>}</>}<More data={docs}/></section>
}
function CaseDetail({id,user}){
 const [item,setItem]=useState(null),[error,setError]=useState(''),[edit,setEdit]=useState(false),[tab,setTab]=useState('overview'),[revision,refresh]=useState(0)
 useEffect(()=>{let active=true;get('/cases/'+id).then(c=>{if(active)setItem(c)}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[id,revision])
 if(error)return <p role="alert">{error}</p>
 if(!item)return <Loading/>
 const tabs=[['overview','Overview'],...(can(user,'payments.view')?[['payments','Payments']]:[]),...(can(user,'clients.assign')?[['lawyers','Assigned lawyers']]:[]),['documents','Case documents'],...(can(user,'client_files.view')||can(user,'client_files.upload')?[['files','Client documents']]:[])]
 return <><Link className="case-back" to="/cases">← All cases</Link><header className="case-hero"><div><span className="case-eyebrow"><LegalClassification category={item.legal_category} type={item.case_type}/> · {item.case_number||'No case number'}</span><h1>{item.case_title}</h1><Link to={'/clients/'+item.client_id}><Name id={item.client_id} client/></Link></div><span className={'case-status case-status-'+item.status}>{statuses[item.status]}</span></header><nav className="case-tabs case-detail-tabs" aria-label="Case details">{tabs.map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)}>{label}</button>)}</nav>{tab==='overview'&&<section className="cm-panel case-content"><div className="case-heading"><h2>Case information</h2>{can(user,'cases.update')&&!item.is_archived&&<button className="case-secondary" onClick={()=>setEdit(true)}>Edit case</button>}</div><dl className="case-info-grid">{[['Client',<Link to={'/clients/'+item.client_id}><Name id={item.client_id} client/></Link>],['Court',item.court_name],['Filing date',item.filing_date],['Next hearing',item.next_hearing_date]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'—'}</dd></div>)}</dl><h3>Description</h3><p>{item.description||'No description added.'}</p></section>}{tab==='payments'&&can(user,'payments.view')&&<PaymentPanel key={item.id} clientId={item.client_id} caseId={item.id} user={user} archived={item.is_archived}/>}{tab==='lawyers'&&can(user,'clients.assign')&&<Assignments item={item}/>}{tab==='documents'&&<CaseDocuments item={item} user={user}/>}{tab==='files'&&(can(user,'client_files.view')||can(user,'client_files.upload'))&&<SupportingFiles client={{id:item.client_id,is_archived:item.is_archived}} user={user} compact/>}{edit&&<RecordForm fields={fields} initial={item} close={()=>setEdit(false)} submit={async payload=>{await patch('/cases/'+id,payload);refresh(v=>v+1)}}/>}</>
}
function UnassociatedDocuments(){
 const [page,setPage]=useState(1),[search,setSearch]=useState('')
 const data=useList('/documents/unassociated',page,search)
 return <section className="cm-panel"><div className="cm-row"><h2>Documents without a case</h2><Link to="/documents/new">+ New document</Link><Link to="/documents">Full documents workspace</Link></div><input aria-label="Search documents" placeholder="Search documents" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>{data.loading?<Loading/>:data.error?<p role="alert">{data.error}</p>:<div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Title</th><th>Updated</th></tr></thead><tbody>{data.items.map(d=><tr key={d.id}><td><Link to={'/documents/'+d.id}>{d.title}</Link></td><td>{d.updated_at?new Date(d.updated_at).toLocaleDateString():'—'}</td></tr>)}{!data.items.length&&<tr><td colSpan={2}>No documents without a case.</td></tr>}</tbody></table></div>}<Pager page={page} pagination={data.pagination} change={setPage}/></section>
}
function CaseList({user}){
 const [page,setPage]=useState(1),[search,setSearch]=useState(''),[status,setStatus]=useState(''),[revision,refresh]=useState(0),[create,setCreate]=useState(false),[tab,setTab]=useState(can(user,'cases.view')||can(user,'cases.create')?'cases':'documents')
 const data=useList(can(user,'cases.view')?'/cases':null,page,search,'active',revision,status)
 return <><header className="case-heading"><div><h1>Cases</h1><p>Find and manage your cases.</p></div>{tab==='cases'&&can(user,'cases.create')&&<button className="primary-button" onClick={()=>setCreate(true)}>+ New case</button>}</header><nav className="case-tabs" aria-label="Case workspace"><button type="button" onClick={()=>setTab('cases')} aria-pressed={tab==='cases'}>Cases</button><button type="button" onClick={()=>setTab('documents')} aria-pressed={tab==='documents'}>Other documents</button></nav>{tab==='documents'?<UnassociatedDocuments/>:<section className="cm-panel case-list"><div className="case-filters"><input aria-label="Search cases" placeholder="Search cases" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><select aria-label="Case status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All statuses</option>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>{!can(user,'cases.view')?<p>Case viewing permission required.</p>:data.loading?<Loading/>:data.error?<p role="alert">{data.error} <button onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Case</th><th>Client</th><th>Type</th><th>Status</th><th>Next hearing</th><th>Action</th></tr></thead><tbody>{data.items.map(c=><tr key={c.id}><td><Link className="case-title" to={'/cases/'+c.id}>{c.case_title}</Link><small>{c.case_number||''}</small></td><td><Name id={c.client_id} client/></td><td><LegalClassification category={c.legal_category} type={c.case_type}/></td><td><span className={'case-status case-status-'+c.status}>{statuses[c.status]}</span></td><td>{c.next_hearing_date||'—'}</td><td><Link to={'/cases/'+c.id}>Open</Link></td></tr>)}{!data.items.length&&<tr><td colSpan={6}>No cases found.</td></tr>}</tbody></table></div>}<Pager page={page} pagination={data.pagination} change={setPage}/></section>}{create&&<CaseCreationForm user={user} close={()=>setCreate(false)} saved={item=>{setCreate(false);refresh(v=>v+1);notify('success','Case saved',item.case_title)}}/>}</>
}
export default function CasesPage(){
 const {user}=useAuth(),{caseId}=useParams()
 return <main className="workspace-with-sidebar"><WorkspaceSidebar/><section className="workspace-page cm cases-workspace">{caseId?<CaseDetail key={caseId} id={caseId} user={user}/>:<CaseList user={user}/>}</section></main>
}
