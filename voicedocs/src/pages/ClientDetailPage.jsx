import CaseCreationForm from '../features/cases/CaseCreationForm'
import ReminderConsent from '../features/payments/ReminderConsent'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import PaymentPanel from '../features/payments/PaymentPanel'
import { useEffect, useState } from 'react'
import { LayoutDashboard, BriefcaseBusiness, FolderOpen, Users, ArrowLeft, Plus, CalendarDays, Hash } from 'lucide-react'
import LegalClassification from '../components/LegalClassification'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import SupportingFiles from '../features/clients/SupportingFiles'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import { useAuth } from '../context/useAuth'
import { can, get, post, patch, remove, members, member, notify } from '../features/clients/clientsApi'
import { Filters, Loading, Pager, RecordForm } from '../features/clients/ClientControls'
import { useList } from '../features/clients/useList'
import { useMore } from '../features/clients/useMore'
import { More } from '../features/clients/More'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
const caseFields = [['case_title','Case title','text',true],['case_type','Case type','text',true],['case_number','Case number'],['court_name','Court name'],['description','Description','textarea'],['status','Status','status',true],['filing_date','Filing date','date'],['next_hearing_date','Next hearing date','date']]
function AssignmentName({ id }) {
  const [name,setName] = useState('')
  useEffect(()=>{let active=true;member(id).then(u=>{if(active)setName([u.first_name,u.last_name].filter(Boolean).join(' ')||u.email)}).catch(()=>{});return()=>{active=false}},[id])
  return <><span className="client-user-avatar" aria-hidden="true">{name?name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase():'U'}</span><div className="client-user-info"><strong>{name||id}</strong><small>Assigned lawyer</small></div></>
}
function CaseLawyers({client}){
 const data=useMore('/clients/'+client.id+'/case-lawyers')
 return <section className="cm-panel"><header className="client-panel-heading"><div><h2>Assigned lawyers</h2><p>Lawyers assigned to this client's cases. Manage assignments from the corresponding case.</p></div></header>
 {data.loading&&!data.items.length?<Loading/>:<div className="client-user-list">{data.items.map(item=><article className="cm-card client-user-card" key={item.id}><AssignmentName id={item.user_id}/><div className="client-user-info"><small>Case name</small><Link to={'/cases/'+item.case_id}>{item.case_title}</Link>{item.is_archived&&<small>Archived case</small>}</div></article>)}</div>}
 {!data.loading&&!data.error&&!data.items.length&&<p>No lawyers assigned to cases yet.</p>}<More data={data}/></section>
}
function ClientSummary({ clientId, revision }) {
 const [summary,setSummary]=useState(null),[error,setError]=useState('')
 useEffect(()=>{let active=true;get('/clients/'+clientId+'/summary').then(data=>{if(active)setSummary(data)}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[clientId,revision])
 if(error)return <p role="alert">{error}</p>
 if(!summary)return <Loading/>
 return <div className="cm-grid">{[['Total cases',summary.total_cases],['Active cases',summary.active_cases],['Accessible documents',summary.documents]].filter(([,value])=>value!==null).map(([label,value])=><article className="cm-card" key={label}><p>{label}</p><h2>{value}</h2></article>)}</div>
}
function MemberSelector({ target, setTarget, busy }) {
 const [page,setPage]=useState(1),[search,setSearch]=useState(''),[result,setResult]=useState(null),[error,setError]=useState('')
 const [loaded,setLoaded]=useState('')
 const key=JSON.stringify([page,search])
 useEffect(()=>{let active=true;members(page,search).then(data=>{if(active){setResult(old=>({...data,items:[...new Map([...(page>1?old?.items||[]:[]),...data.items].map(u=>[u.id,u])).values()]}));setError('')}}).catch(e=>{if(active){setError(getApiErrorMessage(e));setResult(null)}}).finally(()=>{if(active)setLoaded(key)});return()=>{active=false}},[page,search,key])
 const loading=loaded!==key
 const selectedMember=result?.items?.find(u=>u.id===target)
 return <div className="cm-member-picker"><input aria-label="Search organization members" placeholder="Search name or email" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);setTarget('')}}/>{loading?<Loading/>:error?<p role="alert">{error}</p>:<><select aria-label="Organization member" required disabled={busy} value={target} onChange={e=>setTarget(e.target.value)}><option value="">Select member</option>{(result?.items||[]).map(u=><option key={u.id} value={u.id}>{u.first_name} {u.last_name} ({u.email}) — {u.role_name||'Role unknown'}</option>)}</select>{!result?.items?.length&&<p>No matching members.</p>}{result?.pagination?.has_next&&<button type="button" disabled={busy} onClick={()=>setPage(v=>v+1)}>Load more users</button>}{selectedMember&&selectedMember.can_view_clients===false&&<p role="alert">This user lacks clients.view. Assign an account role with client access in Logsbee User Management before assigning this client.</p>}{selectedMember&&selectedMember.can_view_clients===true&&selectedMember.can_view_cases===false&&<p role="status">This user can view assigned clients but needs cases.view to see their cases.</p>}<button disabled={busy||!target||selectedMember?.can_view_clients===false} className="primary-button">Assign user</button></>}</div>
}
function Panel({ client, tab, user, initialCase, overview = false, onCaseCreated }) {
  const [page,setPage]=useState(1),[search,setSearch]=useState(''),[archived,setArchived]=useState('active'),[status,setStatus]=useState(''),[revision,refresh]=useState(0),[edit,setEdit]=useState(null),[create,setCreate]=useState(false),[target,setTarget]=useState(''),[busy,setBusy]=useState(false),[caseId]=useState(initialCase || ''),[adding,setAdding]=useState(false)
  const base='/clients/'+client.id
  const path=tab==='cases'?base+'/cases':tab==='users'?base+'/assignments':caseId?'/cases/'+caseId+'/documents':base+'/documents'
  const paged=useList(tab==='users'?null:path,page,search,archived,revision,status)
  const more=useMore(tab==='users'?path:null,revision)
  const data=tab==='users'?more:paged
  async function action(fn,title) {setBusy(true);try{await fn();refresh(v=>v+1);notify('success',title)}catch(e){notify('error','Action failed',getApiErrorMessage(e))}finally{setBusy(false)}}
  return <section className="cm-panel">{tab==='cases'&&<><div className="cm-row"><h2>{overview?'Cases':'Client cases'}</h2>{can(user,'cases.create')&&!client.is_archived&&<button className="primary-button" onClick={()=>setCreate(true)}><Plus size={16}/> Add case</button>}<select aria-label="Case status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All statuses</option>{['pending','active','on_hold','closed'].map(s=><option key={s}>{s}</option>)}</select></div><Filters search={search} setSearch={v=>{setSearch(v);setPage(1)}} archived={archived} setArchived={v=>{setArchived(v);setPage(1)}}/></>}
  {tab==='users'&&<header className="client-panel-heading"><div><h2>Assigned users</h2><p>Manage access to this client.</p></div>{!client.is_archived&&<button className="primary-button" onClick={()=>setAdding(v=>!v)}>{adding?'Cancel':<><Plus size={16}/> Assign user</>}</button>}</header>}
  {tab==='users'&&adding&&!client.is_archived&&<form className="client-assignment-form" onSubmit={e=>{e.preventDefault();action(async()=>{await post(path,{user_id:target});setTarget('');setAdding(false)},'User assigned')}}><h3>Assign a new user</h3><MemberSelector target={target} setTarget={setTarget} busy={busy}/></form>}
  {tab==='drafts'&&<div className="cm-row">{!client.is_archived&&<Link to={'/documents/new?client_id='+client.id+(caseId?'&case_id='+caseId:'')}>+ New document</Link>}{caseId&&<Link to={'/cases/'+caseId}>Open case</Link>}</div>}
  {data.loading?<Loading/>:data.error?<p role="alert">{data.error}</p>:<div className={tab==='cases'?'client-case-list':tab==='users'?'client-user-list':'cm-grid'}>{data.items.map(item=><article className={'cm-card '+(tab==='cases'?'client-case-card':tab==='users'?'client-user-card':'')} key={item.id}>{tab==='cases'?<><div className="client-case-top"><div><h3><Link to={'/cases/'+item.id}>{item.case_title}</Link></h3><LegalClassification category={item.legal_category} type={item.case_type}/></div><span className={'client-case-status status-'+(item.is_archived?'archived':item.status)}>{item.is_archived?'Archived':item.status.replaceAll('_',' ')}</span></div><div className="client-case-meta"><div><small><Hash size={14}/> Case number</small><strong>{item.case_number||'Not assigned'}</strong></div><div><small><CalendarDays size={14}/> Next hearing</small><strong>{item.next_hearing_date||'Not scheduled'}</strong></div></div>{item.court_name&&<p>{item.court_name}</p>}{item.description&&<p className="client-case-description">{item.description}</p>}<div className="cm-row">{!client.is_archived&&!item.is_archived&&can(user,'cases.update')&&<button onClick={()=>setEdit(item)}>Edit</button>}{!client.is_archived&&can(user,'cases.archive')&&<button disabled={busy} onClick={()=>action(()=>post('/cases/'+item.id+'/'+(item.is_archived?'restore':'archive')),'Case updated')}>{item.is_archived?'Restore':'Archive'}</button>}{!client.is_archived&&!item.is_archived&&<Link className="client-outline-action" to={'/documents/new?client_id='+client.id+'&case_id='+item.id}>New document</Link>}<Link className="client-open-case" to={'/cases/'+item.id}>Open case</Link></div></>:tab==='users'?<><AssignmentName id={item.user_id}/><button disabled={busy} onClick={()=>{if(window.confirm('Remove this user’s client access?'))action(()=>remove(path+'/'+item.user_id),'Assignment removed')}}>Remove</button></>:<><Link to={'/documents/'+item.id}>{item.title}</Link><LegalClassification category={item.legal_category} type={item.document_type}/></>}</article>)}{!data.items.length&&<p>No records found.</p>}</div>}{tab==='users'?<More data={more}/>:data.pagination?.total_pages>1?<Pager page={page} pagination={data.pagination} change={setPage}/>:null}{create&&<CaseCreationForm user={user} initialClient={client} close={()=>setCreate(false)} saved={item=>{setCreate(false);setPage(1);refresh(v=>v+1);onCaseCreated?.();notify('success','Case saved',item.case_title)}}/>}{edit&&<RecordForm caseLevel fields={caseFields} initial={edit} close={()=>setEdit(null)} submit={async payload=>{await patch('/cases/'+edit.id,payload);refresh(v=>v+1);notify('success','Case saved')}}/>}</section>
}
export default function ClientDetailPage(){
 const {clientId}=useParams(),{user}=useAuth()
 const [params,setParams]=useSearchParams()
 const selectedCase=params.get('case')
 const [client,setClient]=useState(null),[error,setError]=useState(''),[tab,setTab]=useState(selectedCase?'drafts':'overview'),[caseRevision,setCaseRevision]=useState(0)
 useEffect(()=>{let active=true;get('/clients/'+clientId).then(c=>{if(active)setClient(c)}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[clientId,caseRevision])
 const currentTab=selectedCase?'drafts':tab
 const tabs=['overview',...(isOrganizationAdmin(user)?['reminders']:[]),...(can(user,'payments.view')?['payments']:[]),...(can(user,'cases.view')?['cases']:[]),...(can(user,'client_files.view')||can(user,'client_files.upload')?['documents']:[]),...(can(user,'clients.assign')?['users']:[])]
 return <main className="workspace-with-sidebar"><WorkspaceSidebar/><section className="workspace-page cm client-detail-modern"><Link className="client-back-link" to="/clients"><ArrowLeft size={16}/> Clients</Link>{error?<p role="alert">{error}</p>:!client?<Loading/>:<><header className="workspace-page-heading"><h1>{client.first_name} {client.last_name}</h1><p className="client-profile-meta">{client.phone_number} <span className={'client-case-status status-'+(client.is_archived?'archived':'active')}>{client.is_archived?'Archived':'Active client'}</span></p></header><div className="cm-tabs client-modern-tabs">{tabs.map(t=>{const Icon=({overview:LayoutDashboard,reminders:CalendarDays,payments:LayoutDashboard,cases:BriefcaseBusiness,documents:FolderOpen,users:Users})[t];return <button key={t} className={currentTab===t?'active':''} onClick={()=>{setTab(t); if(selectedCase) setParams({})}}><Icon size={17}/>{({overview:'Overview',reminders:'Reminder preferences',payments:'Payments',cases:'Cases',documents:'Client documents',users:'Assigned lawyers'})[t]}</button>})}</div>{currentTab==='reminders'&&isOrganizationAdmin(user)?<ReminderConsent key={client.id} clientId={client.id} archived={client.is_archived}/>:currentTab==='payments'&&can(user,'payments.view')?<PaymentPanel key={client.id} clientId={client.id} user={user} archived={client.is_archived}/>:currentTab==='documents'&&tabs.includes('documents')?<SupportingFiles key={client.id} client={client} user={user} compact/>:currentTab==='users'&&tabs.includes('users')?<CaseLawyers key={client.id} client={client}/>:currentTab==='overview'?<><ClientSummary clientId={client.id} revision={caseRevision}/><article className="cm-card"><h3>Contact information</h3><p>{client.phone_number}</p><p>{client.email||'No email provided'}</p></article>{can(user,'cases.view')&&<Panel key={client.id+'overview-cases'} client={client} tab="cases" user={user} overview onCaseCreated={()=>setCaseRevision(v=>v+1)}/>}</>:(tabs.includes(currentTab)||currentTab==='drafts'&&can(user,'cases.view'))?<Panel key={client.id+currentTab+selectedCase} client={client} tab={currentTab} user={user} onCaseCreated={()=>setCaseRevision(v=>v+1)} initialCase={currentTab==='drafts'?selectedCase:null}/>:<p>Access unavailable.</p>}</>}</section></main>
}
