import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileText, Users, BriefcaseBusiness, Wallet, ArrowUpRight, Plus } from 'lucide-react'
import { can, get, post, notify } from '../clients/clientsApi'
import { isOrganizationAdmin } from '../current-user/isOrganizationAdmin'
import { fetchDocuments } from '../documents/documentsApi'
import { paymentSummary } from '../payments/paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
import CaseCreationForm from '../cases/CaseCreationForm'
import { RecordForm } from '../clients/ClientControls'
import { clientFields } from '../clients/clientFields'
import RecordPaymentDialog from '../payments/RecordPaymentDialog'
import '../../pages/clients.css'
import '../payments/payments.css'

const money = value => value == null ? '—' : new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(value)
const total = result => result?.pagination?.total_records ?? (Array.isArray(result) ? result.length : null)

function Metric({
  icon: Icon, label, result, to, tone, note, retry, createLabel, onCreate,
  canView = true, getValue = total, monetary = false, linkLabel,
}) {
  const value = !canView || result?.error ? '—' : result ? getValue(result.data) ?? '—' : '…'
  return (
    <article className="vd-stat">
      <div className="vd-stat-top">
        <span className={'vd-stat-icon '+tone}><Icon size={20}/></span>
        <div className="vd-stat-actions">
          {onCreate && (
            <button className="vd-stat-add" type="button" aria-label={createLabel} title={createLabel} onClick={onCreate}>
              <Plus size={17}/>
            </button>
          )}
          <Link to={to} aria-label={linkLabel} title={linkLabel}
            onClick={to === '/documents#vd-documents' ? () => window.document.getElementById('vd-documents')?.scrollIntoView({block:'start'}) : undefined}>
            <ArrowUpRight size={17}/>
          </Link>
        </div>
      </div>
      <strong className={monetary ? 'vd-stat-money' : undefined} aria-live="polite">{value}</strong>
      <b>{label}</b>
      <small>{!canView ? 'Creation access only' : result?.error
        ? <button type="button" className="vd-link" title={result.error} onClick={retry}>Unavailable · Retry</button>
        : note}</small>
    </article>
  )
}

export default function HomeOverview({ user, onDocumentsRefresh, documentRevision }) {
  const navigate = useNavigate()
  const admin = isOrganizationAdmin(user)
  const clients = can(user,'clients.view'), cases = can(user,'cases.view')
  const createClient = can(user,'clients.create'), createCase = can(user,'cases.create')
  const [snapshot,setSnapshot] = useState({}), [revision,setRevision] = useState(0), [modal,setModal] = useState('')
  const retry = () => setRevision(n => n+1)
  const requestKey = JSON.stringify([user?.id,user?.account_id,admin,clients,cases,revision,documentRevision])
  useEffect(() => {
    let live = true
    const jobs = {
      documents: () => fetchDocuments('my',1,10),
      ...(clients ? {clients: () => get('/clients/',{page:1,page_size:10,archived:'active'})} : {}),
      ...(cases ? {cases: () => get('/cases',{page:1,page_size:10,archived:'active',status:'active'})} : {}),
      ...(admin ? {payments: () => paymentSummary()} : {}),
    }
    for (const [name,load] of Object.entries(jobs)) {
      Promise.resolve().then(load)
        .then(data => { if (live) setSnapshot(old => ({...old,[name]:{key:requestKey,data}})) })
        .catch(error => { if (live) setSnapshot(old => ({...old,[name]:{key:requestKey,error:getApiErrorMessage(error)}})) })
    }
    return () => { live = false }
  }, [requestKey,admin,clients,cases])
  const result = name => snapshot[name]?.key === requestKey ? snapshot[name] : null
  function refresh() { retry(); onDocumentsRefresh() }

  return <>
    <div className="vd-section-heading"><h2>Workspace overview</h2><span>All time</span></div>
    <div className="vd-stats">
      <Metric icon={FileText} label="Documents" result={result('documents')} to="/documents#vd-documents"
        tone="blue" note="My documents" retry={retry} linkLabel="View documents"
        createLabel="Create new document" onCreate={() => navigate('/documents/new')}/>
      {(clients || createClient) && <Metric icon={Users} label="Total clients" result={result('clients')} to="/clients"
        tone="green" note="Non-archived clients" retry={retry} canView={clients} linkLabel="View clients"
        createLabel="Add new client" onCreate={createClient ? () => setModal('client') : undefined}/>}
      {(cases || createCase) && <Metric icon={BriefcaseBusiness} label="Active cases" result={result('cases')} to="/cases"
        tone="gold" note="Active cases" retry={retry} canView={cases} linkLabel="View cases"
        createLabel="Create new case" onCreate={createCase ? () => setModal('case') : undefined}/>}
      {admin && <Metric icon={Wallet} label="Total received" result={result('payments')} to="/payments"
        tone="purple" note="Recorded payments" retry={retry} getValue={data => money(data?.total_received)} monetary
        linkLabel="View payments" createLabel="Record new payment" onCreate={() => setModal('payment')}/>}
    </div>
    {modal==='case' && createCase && <CaseCreationForm user={user} close={() => setModal('')} saved={item => {setModal('');refresh();notify('success','Case saved',item.case_title)}}/>}
    {modal==='client' && createClient && <RecordForm title="Add client" initial={{}} fields={clientFields} initialPayments={admin} close={() => setModal('')} submit={async payload => {await post('/clients/',payload);refresh();notify('success','Client saved')}}/>}
    {modal==='payment' && admin && <RecordPaymentDialog close={() => setModal('')} changed={refresh}/>}
  </>
}
