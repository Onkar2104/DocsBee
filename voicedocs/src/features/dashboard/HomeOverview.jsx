import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileText, Users, BriefcaseBusiness, AudioLines, Wallet, CalendarDays, Bell, Upload, ArrowUpRight, UserRound, LoaderCircle } from 'lucide-react'
import { can, get, post, notify } from '../clients/clientsApi'
import { isOrganizationAdmin } from '../current-user/isOrganizationAdmin'
import { fetchDocuments } from '../documents/documentsApi'
import { fetchRecordings } from '../recordings/recordingsApi'
import { paymentSummary, financialReport } from '../payments/paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
import CaseCreationForm from '../cases/CaseCreationForm'
import { RecordForm } from '../clients/ClientControls'
import { clientFields } from '../clients/clientFields'
import RecordPaymentDialog from '../payments/RecordPaymentDialog'
import EmailReminder from '../payments/EmailReminder'
import '../../pages/clients.css'
import '../payments/payments.css'

const money = value => value == null ? '—' : new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', maximumFractionDigits:2 }).format(value)
const total = result => result?.pagination?.total_records ?? (Array.isArray(result) ? result.length : null)
const list = result => Array.isArray(result?.items) ? result.items : Array.isArray(result) ? result : []
const localToday = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-') }
const dateLabel = value => value ? new Date(value.slice(0,10)+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}) : 'No due date'

// The case list is permission-scoped and paginated. Inspect all accessible
// non-archived cases before choosing the next three dates, not only page one.
async function upcomingHearings(isLive) {
  let page=1, rows=[]
  for (;;) {
    const result=await get('/cases',{page,page_size:10,archived:'active'})
    rows.push(...list(result))
    if (!isLive() || !result?.pagination?.has_next || (result.pagination.total_pages != null && page >= result.pagination.total_pages)) break
    page++
  }
  const today=localToday()
  return rows.filter(c=>!c.is_archived && c.status!=='closed' && c.next_hearing_date && c.next_hearing_date.slice(0,10)>=today)
    .sort((a,b)=>a.next_hearing_date.localeCompare(b.next_hearing_date)).slice(0,3)
}
function PanelState({ result, children, retry }) {
  if (!result) return <p className="vd-panel-state" role="status"><LoaderCircle className="spin-icon" size={16}/> Loading…</p>
  if (result.error) return <p className="vd-panel-state" role="alert">{result.error} <button className="vd-link" type="button" onClick={retry}>Retry</button></p>
  return children(result.data)
}
function Metric({ icon: Icon, label, result, to, tone, note, retry }) {
  return <article className="vd-stat"><div className="vd-stat-top"><span className={'vd-stat-icon '+tone}><Icon size={20}/></span><Link to={to} aria-label={'Open '+label}><ArrowUpRight size={17}/></Link></div>
    <strong>{result?.error ? '—' : result ? total(result.data) ?? '—' : '…'}</strong><b>{label}</b><small>{result?.error ? <button type="button" className="vd-link" onClick={retry}>Unavailable · Retry</button> : note}</small></article>
}
export default function HomeOverview({ user, onDocumentsRefresh, documentRevision }) {
  const navigate=useNavigate()
  const admin=isOrganizationAdmin(user)
  const clients=can(user,'clients.view'), cases=can(user,'cases.view')
  const [snapshot,setSnapshot]=useState({}),[revision,setRevision]=useState(0),[modal,setModal]=useState('')
  const retry=()=>setRevision(n=>n+1)
  const requestKey=JSON.stringify([user?.id,user?.account_id,admin,clients,cases,revision,documentRevision])
  useEffect(()=>{
    let live=true
    const jobs={
      documents:()=>fetchDocuments('my',1,10),
      recordings:()=>fetchRecordings(1,10),
      ...(clients?{clients:()=>get('/clients/',{page:1,page_size:10,archived:'active'})}:{}),
      ...(cases?{cases:()=>get('/cases',{page:1,page_size:10,archived:'active',status:'active'}),hearings:()=>upcomingHearings(()=>live)}:{}),
      ...(admin?{payments:()=>paymentSummary(),reminders:async()=>{
        const [overdue,upcoming]=await Promise.all([financialReport('overdue',1),financialReport('upcoming',1,30)])
        return [...list(overdue),...list(upcoming)].sort((a,b)=>String(a.due_date).localeCompare(String(b.due_date))).slice(0,3)
      }}:{})
    }
    for(const [name,load] of Object.entries(jobs)){
      Promise.resolve().then(load).then(data=>{if(live)setSnapshot(old=>({...old,[name]:{key:requestKey,data}}))})
        .catch(error=>{if(live)setSnapshot(old=>({...old,[name]:{key:requestKey,error:getApiErrorMessage(error)}}))})
    }
    return()=>{live=false}
  },[requestKey,admin,clients,cases])
  const result=name=>snapshot[name]?.key===requestKey?snapshot[name]:null
  const actions=[
    [AudioLines,'Voice dictation','Speak to create',()=>navigate('/documents/new'),true],
    [BriefcaseBusiness,'Create case','Start a legal case',()=>setModal('case'),can(user,'cases.create')],
    [UserRound,'Add client','New client record',()=>setModal('client'),can(user,'clients.create')],
    [Wallet,'Record payment','Manage finances',()=>setModal('payment'),admin],
    [Upload,'Upload audio','Transcribe in the editor',()=>navigate('/documents/new'),true],
    [FileText,'Use template','Legal documents',()=>navigate('/templates'),cases],
    [CalendarDays,'Add hearing','Choose a case',()=>navigate('/cases'),cases&&can(user,'cases.update')],
    [Bell,'Set reminder','Payment reminder settings',()=>navigate('/payments?tab=reminders'),admin],
  ]
  function refresh(){retry();onDocumentsRefresh()}
  return <>
    <div className="vd-section-heading"><h2>Workspace overview</h2><span>All time</span></div>
    <div className="vd-stats">
      <Metric icon={FileText} label="Documents" result={result('documents')} to="/documents#vd-documents" tone="blue" note="My documents" retry={retry}/>
      {clients&&<Metric icon={Users} label="Total clients" result={result('clients')} to="/clients" tone="green" note="Non-archived clients" retry={retry}/>}
      {cases&&<Metric icon={BriefcaseBusiness} label="Active cases" result={result('cases')} to="/cases" tone="gold" note="Active cases" retry={retry}/>}
      <Metric icon={AudioLines} label="Recordings" result={result('recordings')} to="/audio" tone="purple" note="Audio & transcripts" retry={retry}/>
    </div>
    <div className="vd-section-heading"><h2>Quick actions</h2></div>
    <div className="vd-actions">{actions.filter(action=>action[4]).map(([Icon,label,sub,run])=><button type="button" className="vd-action" key={label} onClick={run}><Icon size={20}/><b>{label}</b><small>{sub}</small></button>)}</div>
    {(admin||cases)&&<div className="vd-split">
      {admin&&<section className="vd-panel"><header className="vd-panel-head"><h2>Payment summary</h2><span className="vd-period">All time</span></header>
        <PanelState result={result('payments')} retry={retry}>{p=>{
          const billed=Number(p.total), received=Number(p.total_received)
          const percent=p.total!=null&&p.total_received!=null&&billed>0&&Number.isFinite(received)?Math.round(received/billed*100):null
          return <div className="vd-payment"><small>Total</small><strong className="vd-money-total">{money(p.total)}</strong><div className="vd-money-row"><div><small>Total received</small><b className="vd-positive">{money(p.total_received)}</b></div><div><small>Outstanding</small><b className="vd-due">{money(p.total_outstanding)}</b></div></div>
            {percent!=null&&<><div className="vd-progress" role="progressbar" aria-label="Collection percentage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0,Math.min(100,percent))}><span style={{width:Math.max(0,Math.min(100,percent))+'%'}}/></div><div className="vd-legend"><span>Received</span><span>{percent}% of total received</span></div></>}
            <Link className="vd-link" to="/payments">View financial details →</Link></div>
        }}</PanelState>
      </section>}
      {cases&&<section className="vd-panel"><header className="vd-panel-head"><h2>Upcoming hearings</h2><Link className="vd-link" to="/cases">View all →</Link></header>
        <PanelState result={result('hearings')} retry={retry}>{rows=>rows.length?rows.map(c=><Link key={c.id} className="vd-hearing" to={'/cases/'+c.id}><span className="vd-date"><strong>{c.next_hearing_date.slice(8,10)}</strong><small>{new Date(c.next_hearing_date.slice(0,10)+'T00:00:00Z').toLocaleDateString('en-IN',{month:'short',timeZone:'UTC'}).toUpperCase()}</small></span><span><b>{c.case_title}</b><small>{c.court_name||'Court not specified'}</small><small>{c.case_number||'No case number'}</small></span><span className="vd-arrow">›</span></Link>):<p className="vd-panel-state">No upcoming hearings.</p>}</PanelState>
      </section>}
    </div>}
    {admin&&<section className="vd-panel vd-reminders"><header className="vd-panel-head"><h2>Pending reminders</h2><Link className="vd-link" to="/payments?tab=reminders">Reminder settings →</Link></header><p className="vd-reminder-caption">Overdue charges and payments due in the next 30 days. Send reminders using the existing consent and delivery checks.</p>
      <PanelState result={result('reminders')} retry={retry}>{rows=>rows.length?rows.map(x=><div className="vd-reminder" key={x.kind+':'+x.id}><Bell size={18}/><div><Link to={x.case_id?'/cases/'+x.case_id:'/clients/'+x.client_id}><b>{x.title}</b></Link><small>{money(x.outstanding)} outstanding · {dateLabel(x.due_date)}</small></div><span className="vd-due-tag">{x.due_date<localToday()?'Overdue':x.due_date===localToday()?'Today':'Upcoming'}</span><EmailReminder obligation={x}/></div>):<p className="vd-panel-state">No payment follow-ups due.</p>}</PanelState>
    </section>}
    {modal==='case'&&can(user,'cases.create')&&<CaseCreationForm user={user} close={()=>setModal('')} saved={item=>{setModal('');refresh();notify('success','Case saved',item.case_title)}}/>}
    {modal==='client'&&can(user,'clients.create')&&<RecordForm title="Add client" initial={{}} fields={clientFields} initialPayments={admin} close={()=>setModal('')} submit={async payload=>{await post('/clients/',payload);refresh();notify('success','Client saved')}}/>}
    {modal==='payment'&&admin&&<RecordPaymentDialog close={()=>setModal('')} changed={refresh}/>}
  </>
}
