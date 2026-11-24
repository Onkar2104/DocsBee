import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import { useAuth } from '../context/useAuth'
import { can, get, post, patch, remove, members, member, notify } from '../features/clients/clientsApi'
import { Filters, Loading, Pager, RecordForm, useList } from '../features/clients/ClientControls'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
const caseFields = [['case_title','Case title','text',true],['case_type','Case type','text',true],['case_number','Case number'],['court_name','Court name'],['description','Description','textarea'],['status','Status','status',true],['filing_date','Filing date','date'],['next_hearing_date','Next hearing date','date']]
function AssignmentName({ id }) {
  const [name,setName] = useState('')
  useEffect(()=>{let active=true;member(id).then(u=>{if(active)setName([u.first_name,u.last_name].filter(Boolean).join(' ')||u.email)}).catch(()=>{});return()=>{active=false}},[id])
  return <span>{name || id}</span>
}
function Panel({ client, tab, user, initialCase }) {
  const [page,setPage]=useState(1),[search,setSearch]=useState(''),[archived,setArchived]=useState('active'),[status,setStatus]=useState(''),[revision,refresh]=useState(0),[edit,setEdit]=useState(null),[target,setTarget]=useState(''),[options,setOptions]=useState([]),[busy,setBusy]=useState(false),[caseId,setCaseId]=useState(initialCase || '')
  const base='/clients/'+client.id
  const path=tab==='cases'?base+'/cases':tab==='users'?base+'/assignments':caseId?'/cases/'+caseId+'/documents':base+'/documents'
  const data=useList(path,page,search,archived,revision,status)
  useEffect(()=>{let active=true;if(tab==='users')members().then(rows=>{if(active)setOptions(Array.isArray(rows)?rows:[])}).catch(()=>{});return()=>{active=false}},[tab])
  async function action(fn,title) {setBusy(true);try{await fn();refresh(v=>v+1);notify('success',title)}catch(e){notify('error','Action failed',getApiErrorMessage(e))}finally{setBusy(false)}}
  return <section className="cm-panel">{tab==='cases'&&<><div className="cm-row">{can(user,'cases.create')&&!client.is_archived&&<button className="primary-button" onClick={()=>setEdit({status:'pending'})}>+ Add case</button>}<select aria-label="Case status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All statuses</option>{['pending','active','on_hold','closed'].map(s=><option key={s}>{s}</option>)}</select></div><Filters search={search} setSearch={v=>{setSearch(v);setPage(1)}} archived={archived} setArchived={v=>{setArchived(v);setPage(1)}}/></>}
  {tab==='users'&&!client.is_archived&&<form className="cm-row" onSubmit={e=>{e.preventDefault();action(()=>post(path,{user_id:target}),'User assigned')}}>{options.length?<select aria-label="Organization member" required value={target} onChange={e=>setTarget(e.target.value)}><option value="">Select member</option>{options.map(u=><option key={u.id} value={u.id}>{u.first_name} {u.last_name} ({u.email})</option>)}</select>:<input aria-label="Organization user ID" placeholder="Organization user UUID" required value={target} onChange={e=>setTarget(e.target.value)}/>}<button disabled={busy}>Assign</button></form>}
  {tab==='documents'&&<div className="cm-row">{!client.is_archived&&<Link to={'/documents/new?client_id='+client.id}>+ New document</Link>}{caseId&&<button onClick={()=>{setCaseId('');setPage(1)}}>All client documents</button>}</div>}
  {data.loading?<Loading/>:data.error?<p role="alert">{data.error}</p>:<div className="cm-grid">{data.items.map(item=><article className="cm-card" key={item.id}>{tab==='cases'?<><h3>{item.case_title}</h3><p>{item.case_type} · {item.case_number||'No case number'}</p><p>{item.court_name}</p><p>{item.description}</p><p>Filed: {item.filing_date||'—'} · Hearing: {item.next_hearing_date||'—'}</p><span className="cm-status">{item.is_archived?'Archived':item.status.replace('_',' ')}</span><div className="cm-row">{!client.is_archived&&!item.is_archived&&can(user,'cases.update')&&<button onClick={()=>setEdit(item)}>Edit</button>}{!client.is_archived&&can(user,'cases.archive')&&<button disabled={busy} onClick={()=>action(()=>post('/cases/'+item.id+'/'+(item.is_archived?'restore':'archive')),'Case updated')}>{item.is_archived?'Restore':'Archive'}</button>}{!client.is_archived&&!item.is_archived&&<Link to={'/documents/new?client_id='+client.id+'&case_id='+item.id}>New document</Link>}<Link to={'/clients/'+client.id+'?case='+item.id}>Documents</Link></div></>:tab==='users'?<><AssignmentName id={item.user_id}/><button disabled={busy} onClick={()=>{if(window.confirm('Remove this user’s client access?'))action(()=>remove(path+'/'+item.user_id),'Assignment removed')}}>Remove</button></>:<Link to={'/documents/'+item.id}>{item.title}</Link>}</article>)}{!data.items.length&&<p>No records found.</p>}</div>}<Pager page={page} pagination={data.pagination} change={setPage}/>{edit&&<RecordForm fields={caseFields} initial={edit} close={()=>setEdit(null)} submit={async payload=>{if(edit.id)await patch('/cases/'+edit.id,payload);else await post(base+'/cases',payload);refresh(v=>v+1);notify('success','Case saved')}}/>}</section>
}
export default function ClientDetailPage(){
 const {clientId}=useParams(),{user}=useAuth()
 const [params,setParams]=useSearchParams()
 const selectedCase=params.get('case')
 const [client,setClient]=useState(null),[error,setError]=useState(''),[tab,setTab]=useState(selectedCase?'documents':'overview')
 useEffect(()=>{let active=true;get('/clients/'+clientId).then(c=>{if(active)setClient(c)}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[clientId])
 const currentTab=selectedCase?'documents':tab
 const tabs=['overview',...(can(user,'cases.view')?['cases']:[]),...(can(user,'clients.view')?['documents']:[]),...(can(user,'clients.assign')?['users']:[])]
 return <main className="workspace-with-sidebar"><WorkspaceSidebar/><section className="workspace-page cm"><Link to="/clients">← Clients</Link>{error?<p role="alert">{error}</p>:!client?<Loading/>:<><header className="workspace-page-heading"><h1>{client.first_name} {client.last_name}</h1><p>{client.phone_number} · {client.is_archived?'Archived':'Active'}</p></header><div className="cm-tabs">{tabs.map(t=><button key={t} className={currentTab===t?'active':''} onClick={()=>{setTab(t); if(selectedCase) setParams({})}}>{t}</button>)}</div>{currentTab==='overview'?<article className="cm-card"><h3>Contact information</h3><p>{client.phone_number}</p><p>{client.email||'No email provided'}</p></article>:<Panel key={client.id+currentTab+selectedCase} client={client} tab={currentTab} user={user} initialCase={selectedCase}/>}</>}</section></main>
}
