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
import { paymentHistory } from '../features/payments/paymentsApi'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
import '../features/payments/payments.css'

const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v)
function Transactions({revision}){
 const [page,setPage]=useState(1),[result,setResult]=useState(null),[retry,setRetry]=useState(0)
 const key=JSON.stringify([page,revision,retry])
 useEffect(()=>{let live=true;paymentHistory(undefined,page).then(data=>{if(live)setResult({key,data})}).catch(e=>{if(live)setResult({key,error:getApiErrorMessage(e)})});return()=>{live=false}},[page,key])
 if(result?.key!==key)return <p role="status">Loading transactions…</p>
 if(result.error)return <p role="alert">{result.error} <button onClick={()=>setRetry(v=>v+1)}>Retry</button></p>
 const {items,pagination}=result.data
 return <section className="cm-panel"><h2>Organization transactions</h2><div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Reference</th><th>Status</th><th>Client</th><th>Receipt</th></tr></thead><tbody>{items.map(x=><tr key={x.id}><td>{x.payment_date}</td><td>{money(x.amount)}</td><td>{x.payment_method}</td><td>{x.transaction_reference||'—'}</td><td>{x.reversed_at?'Reversed':'Recorded'}</td><td><Link to={'/clients/'+x.client_id}>Open client</Link></td><td><ReceiptActions transaction={x}/></td></tr>)}{!items.length&&<tr><td colSpan={7}>No payments recorded.</td></tr>}</tbody></table></div><div className="cm-row"><button disabled={page===1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,pagination.total_pages)}</span><button disabled={!pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div></section>
}
export default function PaymentsPage(){
 const {user}=useAuth()
 const [tab,setTab]=useState('overview'),[revision,refresh]=useState(0)
 if(!isOrganizationAdmin(user))return <Navigate to="/" replace/>
 return <main className="workspace-with-sidebar"><WorkspaceSidebar/><section className="cm workspace-page payment-workspace"><header className="payment-heading"><div><h1>Payments</h1><p>Manage your practice’s finances.</p></div><div className="payment-actions"><button onClick={()=>refresh(v=>v+1)}>Refresh</button><Link className="payment-primary" to="/clients">Record payment</Link></div></header><div className="profile-tabs" role="tablist" aria-label="Payments">{['overview','transactions','upcoming','overdue','client-balances','expenses','settings','reminder-history'].map(t=><button key={t} role="tab" aria-selected={tab===t} className={'profile-tab '+(tab===t?'active':'')} onClick={()=>setTab(t)}>{({overview:'Overview',transactions:'Transactions',upcoming:'Upcoming',overdue:'Overdue','client-balances':'Client balances',expenses:'Expenses',settings:'Reminder settings','reminder-history':'Reminder history'})[t]}</button>)}</div>{tab==='overview'?<><PaymentSummary revision={revision}/><div className="payment-dashboard-grid"><Collections revision={revision}/><section className="cm-panel"><h2>Manage client payments</h2><p>Open a client or case to record payments, allocate credit or manage fees.</p><div className="cm-row"><Link to="/clients">View clients</Link><Link to="/cases">View cases</Link></div><div className="payment-actions"><button onClick={()=>setTab("upcoming")}>Upcoming payments</button><button onClick={()=>setTab("overdue")}>Overdue payments</button></div></section></div><Transactions revision={revision}/></>:tab==='transactions'?<Transactions revision={revision}/>:tab==='reminder-history'?<ReminderHistory revision={revision}/>:tab==='settings'?<ReminderSettings key={revision}/>:<FinancialReport key={tab} kind={tab} revision={revision}/>}</section></main>
}
