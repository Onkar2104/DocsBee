import RecordPaymentDialog from '../features/payments/RecordPaymentDialog'
import { ReminderHistory } from '../features/payments/EmailReminder'
import ReminderSettings from '../features/payments/ReminderSettings'
import ReceiptActions from '../features/payments/ReceiptActions'
import { FinancialReport, Collections } from '../features/payments/FinancialReports'
import { useState, useEffect } from 'react'
import { Navigate, Link } from 'react-router-dom'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import { useAuth } from '../context/useAuth'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import PaymentSummary from '../features/payments/PaymentSummary'
import { paymentHistory, financialReport, paymentSummary } from '../features/payments/paymentsApi'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
import '../features/payments/payments.css'

const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v)
function Transactions({revision,openRecord}){
 const [page,setPage]=useState(1),[result,setResult]=useState(null),[retry,setRetry]=useState(0)
 const key=JSON.stringify([page,revision,retry])
 useEffect(()=>{let live=true;paymentHistory(undefined,page).then(data=>{if(live)setResult({key,data})}).catch(e=>{if(live)setResult({key,error:getApiErrorMessage(e)})});return()=>{live=false}},[page,key])
 if(result?.key!==key)return <p role="status">Loading transactions…</p>
 if(result.error)return <p role="alert">{result.error} <button onClick={()=>setRetry(v=>v+1)}>Retry</button></p>
 const {items,pagination}=result.data
 return <section className="cm-panel"><header className="payment-heading"><h2>Payment history</h2><button onClick={openRecord}>Record payment</button></header><div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Reference</th><th>Status</th><th>Client</th><th>Receipt</th></tr></thead><tbody>{items.map(x=><tr key={x.id}><td>{x.payment_date}</td><td>{money(x.amount)}</td><td>{x.payment_method}</td><td>{x.transaction_reference||'—'}</td><td>{x.reversed_at?'Reversed':'Recorded'}</td><td><Link to={'/clients/'+x.client_id}>Open client</Link></td><td><details className="payment-receipt-menu"><summary>Receipt</summary><ReceiptActions transaction={x}/></details></td></tr>)}{!items.length&&<tr><td colSpan={7}>No payments recorded.</td></tr>}</tbody></table></div><div className="cm-pager"><button disabled={page===1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,pagination.total_pages)}</span><button disabled={!pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div></section>
}
function Attention({revision,setTab}){
 const [result,setResult]=useState(null)
 useEffect(()=>{let live=true;Promise.all([financialReport('overdue'),financialReport('upcoming',1,30),paymentSummary()]).then(([overdue,upcoming,summary])=>{if(live)setResult({revision,overdue,upcoming,summary})}).catch(e=>{if(live)setResult({revision,error:getApiErrorMessage(e)})});return()=>{live=false}},[revision])
 return <section className="cm-panel payment-attention"><header className="payment-heading"><h2>Needs attention</h2><button className="payment-link" onClick={()=>setTab('overdue')}>View all</button></header>{result?.revision!==revision?<p role="status">Loading balances…</p>:result.error?<p role="alert">{result.error}</p>:<>{[['Overdue fees',result.overdue.pagination.total_records+' overdue obligations',result.overdue.total_outstanding,'Overdue','overdue'],['Upcoming fees','Due in next 30 days',result.upcoming.total_outstanding,'Upcoming','upcoming'],['Unallocated credit','Available client advances',result.summary.unallocated_credit,'','client-balances']].map(([title,sub,value,status,destination])=><button className="payment-attention-row" key={title} onClick={()=>setTab(destination)}><span><strong>{title}</strong><small>{sub}</small></span><span><strong>{value==null?'—':money(value)}</strong>{status&&<small className={'payment-status '+(status==='Overdue'?'payment-late':'payment-due')}>{status}</small>}</span></button>)}</>}</section>
}
export default function PaymentsPage(){
 const {user}=useAuth()
 const [tab,setTab]=useState('overview'),[revision,refresh]=useState(0),[record,setRecord]=useState(false),[reminder,setReminder]=useState('settings')
 if(!isOrganizationAdmin(user))return <Navigate to="/" replace/>
 return <main className="workspace-with-sidebar"><WorkspaceSidebar/><section className="cm workspace-page payment-workspace"><header className="payment-heading"><div><h1>Payments</h1><p>Manage your practice’s finances.</p></div><div className="payment-actions"><button onClick={()=>refresh(v=>v+1)}>Refresh</button><button className="payment-primary" onClick={()=>setRecord(true)}>+ Record payment</button></div></header><div className="payment-tabs" role="tablist" aria-label="Payments">{['overview','transactions','upcoming','overdue','expenses','client-balances','reminders'].map(t=><button key={t} role="tab" aria-selected={tab===t} className={'profile-tab '+(tab===t?'active':'')} onClick={()=>setTab(t)}>{({overview:'Overview',transactions:'Transactions',upcoming:'Upcoming',overdue:'Overdue','client-balances':'Reports',reminders:'Reminders',expenses:'Expenses',settings:'Reminder settings','reminder-history':'Reminder history'})[t]}</button>)}</div>{tab==='overview'?<><PaymentSummary revision={revision}/><div className="payment-dashboard-grid"><Collections revision={revision}/><Attention revision={revision} setTab={setTab}/></div><Transactions revision={revision} openRecord={()=>setRecord(true)}/></>:tab==='transactions'?<Transactions revision={revision} openRecord={()=>setRecord(true)}/>:tab==='reminders'?<><div className="payment-tabs"><button className={reminder==='settings'?'active':''} onClick={()=>setReminder('settings')}>Settings</button><button className={reminder==='history'?'active':''} onClick={()=>setReminder('history')}>Delivery history</button></div>{reminder==='settings'?<ReminderSettings key={revision}/>:<ReminderHistory revision={revision}/>}</>:<FinancialReport key={tab} kind={tab} revision={revision}/>}{record&&<RecordPaymentDialog close={()=>setRecord(false)} changed={()=>refresh(v=>v+1)}/>}</section></main>
}
