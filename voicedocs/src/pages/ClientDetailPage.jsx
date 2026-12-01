import CaseCreationForm from '../features/cases/CaseCreationForm'
import ReminderConsent from '../features/payments/ReminderConsent'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import PaymentPanel from '../features/payments/PaymentPanel'
import { useEffect, useState } from 'react'
import { LayoutDashboard, BriefcaseBusiness, FolderOpen, Users, ArrowLeft, Plus, CalendarDays, Hash, Pencil, Phone, Mail, Wallet, Bell, ArrowUpRight, Search } from 'lucide-react'
import LegalClassification from '../components/LegalClassification'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import SupportingFiles from '../features/clients/SupportingFiles'
import ClientsWorkspace, { ClientAvatar } from '../features/clients/ClientsWorkspace'
import { clientFields } from '../features/clients/clientFields'
import ProfileActions from '../features/clients/ProfileActions'
import '../features/clients/profileV2.css'
import { useAuth } from '../context/useAuth'
import { can, get, post, patch, remove, members, member, notify } from '../features/clients/clientsApi'
import { Loading, Pager, RecordForm } from '../features/clients/ClientControls'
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
 const [page,setPage]=useState(1),[revision,refresh]=useState(0)
 const data=useList('/clients/'+client.id+'/case-lawyers',page,'','active',revision)
 return <section className="vp-section">
  <header className="vp-heading"><div><h2>Assigned lawyers</h2><p>Lawyers assigned to this client's individual cases.</p></div></header>
  <p className="vp-note"><Users size={17}/> Manage assignments from the corresponding case.</p>
  {data.loading?<Loading/>:data.error?<p role="alert">{data.error} <button type="button" onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<>
    <div className="vp-records">{data.items.map(item=><article className="vp-lawyer-row" key={item.id}><div className="vp-lawyer-identity"><AssignmentName id={item.user_id}/></div><div className="client-user-info"><small>Assigned case</small><Link to={'/cases/'+item.case_id}>{item.case_title}</Link>{item.is_archived&&<small>Archived case</small>}</div><Link className="client-outline-action" to={'/cases/'+item.case_id}>Open case <ArrowUpRight size={15}/></Link></article>)}{!data.items.length&&<p className="vp-empty">No lawyers assigned to cases yet.</p>}</div>
    <Pager page={page} pagination={data.pagination} change={setPage}/>
  </>}
 </section>
}
function ClientSummary({ clientId, revision }) {
 const [summary,setSummary]=useState(null),[error,setError]=useState('')
 useEffect(()=>{let active=true;get('/clients/'+clientId+'/summary').then(data=>{if(active){setSummary(data);setError('')}}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[clientId,revision])
 if(error)return <p role="alert">{error}</p>
 if(!summary)return <Loading/>
 return <div className="vc-detail-stats">{[['Total cases',summary.total_cases],['Active cases',summary.active_cases],['Documents',summary.documents]].filter(([,value])=>value!=null).map(([label,value])=><article className="vc-detail-stat" key={label}><strong>{value}</strong><small>{label}</small></article>)}</div>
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
  return <section className={tab==='cases'?"vp-section vp-cases":"cm-panel"}>{tab==='cases'&&<><header className="vp-heading"><div><h2>{overview?'Cases':'Client cases'}</h2><p>Create, organize and manage cases for this client.</p></div>{can(user,'cases.create')&&!client.is_archived&&<button className="primary-button" onClick={()=>setCreate(true)}><Plus size={16}/> Add case</button>}</header><div className="vp-case-filters"><label className="vp-search"><Search size={17}/><input aria-label="Search cases" placeholder="Search cases…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label><select aria-label="Case status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All statuses</option>{['pending','active','on_hold','closed'].map(s=><option key={s} value={s}>{s.replace('_',' ')}</option>)}</select><select aria-label="Archive filter" value={archived} onChange={e=>{setArchived(e.target.value);setPage(1)}}><option value="active">Not archived</option><option value="archived">Archived</option><option value="all">All cases</option></select></div></>}
  {tab==='users'&&<header className="client-panel-heading"><div><h2>Assigned users</h2><p>Manage access to this client.</p></div>{!client.is_archived&&<button className="primary-button" onClick={()=>setAdding(v=>!v)}>{adding?'Cancel':<><Plus size={16}/> Assign user</>}</button>}</header>}
  {tab==='users'&&adding&&!client.is_archived&&<form className="client-assignment-form" onSubmit={e=>{e.preventDefault();action(async()=>{await post(path,{user_id:target});setTarget('');setAdding(false)},'User assigned')}}><h3>Assign a new user</h3><MemberSelector target={target} setTarget={setTarget} busy={busy}/></form>}
  {tab==='drafts'&&<div className="cm-row">{!client.is_archived&&<Link to={'/documents/new?client_id='+client.id+(caseId?'&case_id='+caseId:'')}>+ New document</Link>}{caseId&&<Link to={'/cases/'+caseId}>Open case</Link>}</div>}
  {data.loading?<Loading/>:data.error?<p role="alert">{data.error}</p>:<div className={tab==='cases'?'client-case-list vp-case-grid':tab==='users'?'client-user-list':'cm-grid'}>{data.items.map(item=><article className={'cm-card '+(tab==='cases'?'client-case-card':tab==='users'?'client-user-card':'')} key={item.id}>{tab==='cases'?<><div className="client-case-top"><div><span className="vp-record-icon"><BriefcaseBusiness size={19}/></span><h3><Link to={'/cases/'+item.id}>{item.case_title}</Link></h3><LegalClassification category={item.legal_category} type={item.case_type}/><p className="vp-case-number"><Hash size={13}/> {item.case_number||'Not assigned'}</p></div><span className={'client-case-status status-'+(item.is_archived?'archived':item.status)}>{item.is_archived?'Archived':item.status.replaceAll('_',' ')}</span></div><div className="client-case-meta"><div><small>Court</small><strong>{item.court_name||'Not assigned'}</strong></div><div><small><CalendarDays size={14}/> Next hearing</small><strong>{item.next_hearing_date||'Not scheduled'}</strong></div></div>{item.description&&<p className="client-case-description">{item.description}</p>}<div className="cm-row vp-case-actions"><Link className="vp-case-open" to={'/cases/'+item.id}>Open case <ArrowUpRight size={15}/></Link><ProfileActions label={'Actions for '+item.case_title}><Link to={'/cases/'+item.id}>Open case</Link>{!client.is_archived&&!item.is_archived&&can(user,'cases.update')&&<button onClick={()=>setEdit(item)}>Edit</button>}{!client.is_archived&&can(user,'cases.archive')&&<button disabled={busy} onClick={()=>action(async()=>{await post('/cases/'+item.id+'/'+(item.is_archived?'restore':'archive'));if(archived!=='all'&&data.items.length===1&&page>1)setPage(p=>p-1);onCaseCreated?.()},'Case updated')}>{item.is_archived?'Restore':'Archive'}</button>}{!client.is_archived&&!item.is_archived&&<Link className="client-outline-action" to={'/documents/new?client_id='+client.id+'&case_id='+item.id}>New document</Link>}</ProfileActions></div></>:tab==='users'?<><AssignmentName id={item.user_id}/><button disabled={busy} onClick={()=>{if(window.confirm('Remove this user’s client access?'))action(()=>remove(path+'/'+item.user_id),'Assignment removed')}}>Remove</button></>:<><Link to={'/documents/'+item.id}>{item.title}</Link><LegalClassification category={item.legal_category} type={item.document_type}/></>}</article>)}{!data.items.length&&<p>No records found.</p>}</div>}{tab==='users'?<More data={more}/>:!data.loading&&!data.error?<Pager page={page} pagination={data.pagination} change={setPage}/>:null}{create&&<CaseCreationForm user={user} initialClient={client} close={()=>setCreate(false)} saved={item=>{setCreate(false);setPage(1);refresh(v=>v+1);onCaseCreated?.();notify('success','Case saved',item.case_title)}}/>}{edit&&<RecordForm caseLevel fields={caseFields} initial={edit} close={()=>setEdit(null)} submit={async payload=>{await patch('/cases/'+edit.id,payload);refresh(v=>v+1);onCaseCreated?.();notify('success','Case saved')}}/>}</section>
}
export default function ClientDetailPage(){
 const {clientId}=useParams(),{user}=useAuth()
 return <ClientProfile key={JSON.stringify([user?.id,user?.account_id,clientId])} clientId={clientId} user={user}/>
}
function ClientProfile({clientId,user}){
 const [params,setParams]=useSearchParams()
 const selectedCase=params.get('case')
 const [client,setClient]=useState(null),[error,setError]=useState(''),[tab,setTab]=useState(selectedCase?'drafts':'overview'),[caseRevision,setCaseRevision]=useState(0),[editing,setEditing]=useState(false)
 useEffect(()=>{let active=true;get('/clients/'+clientId).then(c=>{if(active){setClient(c);setError('')}}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[clientId,caseRevision])
 const currentTab=selectedCase?'drafts':tab
 const tabs=['overview',...(can(user,'payments.view')?['payments']:[]),...(can(user,'cases.view')?['cases']:[]),...(can(user,'client_files.view')||can(user,'client_files.upload')?['documents']:[]),...(can(user,'clients.assign')?['users']:[]),...(isOrganizationAdmin(user)?['reminders']:[])]
 return <ClientsWorkspace detail><Link className="client-back-link" to="/clients"><ArrowLeft size={16}/> All clients</Link>{error?<p role="alert">{error}</p>:!client?<Loading/>:<><header className="vc-profile-hero"><ClientAvatar client={client} large/><div className="vc-profile-identity"><h1>{client.first_name} {client.last_name}</h1><p>{client.phone_number} · {client.email||'No email provided'}</p><span className={'vc-status'+(client.is_archived?' vc-archived':'')}>{client.is_archived?'Archived':'Active client'}</span></div>{can(user,'clients.update')&&!client.is_archived&&<button type="button" className="vc-edit-profile" onClick={()=>setEditing(true)}><Pencil size={16}/> Edit client</button>}</header><div className="vc-detail-panel vp-profile"><nav className="cm-tabs client-modern-tabs" aria-label="Client profile sections">{tabs.map(t=>{const Icon=({overview:LayoutDashboard,reminders:Bell,payments:Wallet,cases:BriefcaseBusiness,documents:FolderOpen,users:Users})[t];return <button key={t} className={currentTab===t?'active':''} aria-pressed={currentTab===t} onClick={()=>{setTab(t); if(selectedCase) setParams({})}}><Icon size={17}/>{({overview:'Overview',reminders:'Reminder preferences',payments:'Payments',cases:'Cases',documents:'Client documents',users:'Assigned lawyers'})[t]}</button>})}</nav><div className="vc-detail-body">{currentTab==='reminders'&&isOrganizationAdmin(user)?<ReminderConsent key={client.id} clientId={client.id} archived={client.is_archived}/>:currentTab==='payments'&&can(user,'payments.view')?<PaymentPanel profileLayout key={client.id} clientId={client.id} user={user} archived={client.is_archived}/>:currentTab==='documents'&&tabs.includes('documents')?<SupportingFiles key={client.id} client={client} user={user} compact profileLayout/>:currentTab==='users'&&tabs.includes('users')?<CaseLawyers key={client.id} client={client}/>:currentTab==='overview'?<><ClientSummary clientId={client.id} revision={caseRevision}/><article className="cm-card vc-contact-card"><h3>Contact information</h3><p><Phone size={16}/>{client.phone_number||'—'}</p><p><Mail size={16}/>{client.email||'No email provided'}</p></article>{can(user,'cases.view')&&<Panel key={client.id+'overview-cases'} client={client} tab="cases" user={user} overview onCaseCreated={()=>setCaseRevision(v=>v+1)}/>}</>:(tabs.includes(currentTab)||currentTab==='drafts'&&can(user,'cases.view'))?<Panel key={client.id+currentTab+selectedCase} client={client} tab={currentTab} user={user} onCaseCreated={()=>setCaseRevision(v=>v+1)} initialCase={currentTab==='drafts'?selectedCase:null}/>:<p>Access unavailable.</p>}</div></div>{editing&&can(user,'clients.update')&&!client.is_archived&&<RecordForm clientLayout title="Edit client" fields={clientFields} initial={client} close={()=>setEditing(false)} submit={async payload=>{await patch('/clients/'+client.id,payload);setClient(old=>({...old,...payload}));setCaseRevision(v=>v+1);notify('success','Client saved')}}/>}</>}</ClientsWorkspace>
}
