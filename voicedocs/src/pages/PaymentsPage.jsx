import RecordPaymentDialog from '../features/payments/RecordPaymentDialog'
import { ReminderHistory } from '../features/payments/EmailReminder'
import ReminderSettings from '../features/payments/ReminderSettings'
import ReceiptActions from '../features/payments/ReceiptActions'
import { FinancialReport, Collections } from '../features/payments/FinancialReports'
import { useState, useEffect } from 'react'
import { Navigate, Link, useSearchParams } from 'react-router-dom'
import ClientsWorkspace from '../features/clients/ClientsWorkspace'
import { Loading, Pager } from '../features/clients/ClientControls'
import { LayoutDashboard, Wallet, CalendarDays, Clock3, Receipt, FileText, Bell, RefreshCw, Plus, Search, ArrowUpRight } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import PaymentSummary from '../features/payments/PaymentSummary'
import { paymentHistory, financialReport, paymentSummary } from '../features/payments/paymentsApi'
import { get } from '../features/clients/clientsApi'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
import '../features/payments/payments.css'
import './paymentsRedesign.css'

const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v)
function Transactions({revision,openRecord}){
 const [page,setPage]=useState(1),[result,setResult]=useState(null),[retry,setRetry]=useState(0),[search,setSearch]=useState('')
 const key=JSON.stringify([page,revision,retry])
 useEffect(()=>{let live=true;paymentHistory(undefined,page).then(async data=>{const names=Object.fromEntries(data.items.filter(x=>Object.hasOwn(x,'client_name')).map(x=>[x.client_id,x.client_name||'Open client'])); if(live){await Promise.all([...new Set(data.items.map(x=>x.client_id))].filter(id=>!Object.hasOwn(names,id)).map(async id=>{try{const c=await get('/clients/'+id);names[id]=[c.first_name,c.last_name].filter(Boolean).join(' ')||'Open client'}catch{names[id]='Open client'}}))}if(live)setResult({key,data,names})}).catch(e=>{if(live)setResult({key,error:getApiErrorMessage(e)})});return()=>{live=false}},[page,key])
 if(result?.key!==key)return <Loading/>
 if(result.error)return <p role="alert">{result.error} <button onClick={()=>setRetry(v=>v+1)}>Retry</button></p>
 const {items,pagination}=result.data
 const filtered=items.filter(x=>[result.names[x.client_id],x.payment_date,x.payment_method,x.transaction_reference].some(v=>String(v||'').toLowerCase().includes(search.toLowerCase())))
 return <section className="cm-panel pv-transactions"><header className="payment-heading"><div><h2>Payment history</h2><p>Review recorded payments and receipts.</p></div><button type="button" className="payment-primary" onClick={openRecord}><Plus size={16}/> Record payment</button></header><label className="pv-search"><Search size={17}/><input aria-label="Filter payments on this page" placeholder="Search this page by client or reference…" value={search} onChange={e=>setSearch(e.target.value)}/></label><div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Client / Date</th><th>Amount</th><th>Method</th><th>Reference</th><th>Status</th><th>Receipt</th></tr></thead><tbody>{filtered.map(x=><tr key={x.id}><td><div className="pv-client-cell"><span className="pv-icon"><Wallet size={17}/></span><div><Link to={'/clients/'+x.client_id}>{result.names[x.client_id]}</Link><small>{x.payment_date}</small></div></div></td><td className={x.reversed_at?'payment-reversed-amount':'payment-positive'}><strong>{money(x.amount)}</strong></td><td>{({cash:"Cash",upi:"UPI",bank:"Bank transfer",cheque:"Cheque",card:"Card",other:"Other"})[x.payment_method]||x.payment_method}</td><td>{x.transaction_reference||'—'}</td><td><span className={'payment-status '+(x.reversed_at?'payment-late':'payment-paid')}>{x.reversed_at?'Reversed':'Recorded'}</span></td><td><details className="payment-receipt-menu pv-receipt-menu"><summary>Receipt <ArrowUpRight size={14}/></summary><ReceiptActions transaction={x}/></details></td></tr>)}{!filtered.length&&<tr><td className="payment-empty" colSpan={6}>{items.length?'No matching payments on this page.':'No payments recorded.'}</td></tr>}</tbody></table></div><Pager profileLayout page={page} pagination={pagination} recordCount={items.length} change={v=>{setPage(v);setSearch('')}}/></section>
}
function Attention({revision,setTab}){
 const [result,setResult]=useState(null)
 useEffect(()=>{let live=true;Promise.all([financialReport('overdue'),financialReport('upcoming',1,30),paymentSummary()]).then(([overdue,upcoming,summary])=>{if(live)setResult({revision,overdue,upcoming,summary})}).catch(e=>{if(live)setResult({revision,error:getApiErrorMessage(e)})});return()=>{live=false}},[revision])
 return <section className="cm-panel payment-attention"><header className="payment-heading"><h2>Needs attention</h2><button className="payment-link" onClick={()=>setTab('overdue')}>View all</button></header>{result?.revision!==revision?<p role="status">Loading balances…</p>:result.error?<p role="alert">{result.error}</p>:<>{[['Overdue fees',result.overdue.pagination.total_records+' overdue obligations',result.overdue.total_outstanding,'Overdue','overdue'],['Upcoming fees','Due in next 30 days',result.upcoming.total_outstanding,'Upcoming','upcoming'],['Unallocated credit','Available client advances',result.summary.unallocated_credit,'','client-balances']].map(([title,sub,value,status,destination])=><button className="payment-attention-row" key={title} onClick={()=>setTab(destination)}><span className={'pv-icon '+(destination==='overdue'?'pv-overdue':destination==='upcoming'?'pv-upcoming':'')}>{destination==='overdue'?<Clock3 size={18}/>:destination==='upcoming'?<CalendarDays size={18}/>:<Wallet size={18}/>}</span><span className="pv-attention-copy"><strong>{title}</strong><small>{sub}</small></span><span className="pv-attention-value"><strong>{value==null?'—':money(value)}</strong>{status&&<small className={'payment-status '+(status==='Overdue'?'payment-late':'payment-due')}>{status}</small>}</span><ArrowUpRight className="pv-attention-arrow" size={16}/></button>)}</>}</section>
}
export default function PaymentsPage(){
 const {user}=useAuth()
 const [params,setParams]=useSearchParams()
 const tabs=['overview','transactions','upcoming','overdue','expenses','client-balances','reminders']
 const tab=tabs.includes(params.get('tab'))?params.get('tab'):'overview'
 const setTab=value=>setParams(current=>{const next=new URLSearchParams(current);if(value==='overview')next.delete('tab');else next.set('tab',value);return next},{replace:true})
 const [revision,refresh]=useState(0),[record,setRecord]=useState(false),[reminder,setReminder]=useState('settings')
 if(!isOrganizationAdmin(user))return <Navigate to="/" replace/>
 const navigation=[['overview','Overview',LayoutDashboard],['transactions','Transactions',Wallet],['upcoming','Upcoming',CalendarDays],['overdue','Overdue',Clock3],['expenses','Expenses',Receipt],['client-balances','Reports',FileText],['reminders','Reminders',Bell]]
 return <ClientsWorkspace title="Payments" contentClassName="payment-workspace pay-v1">
   <header className="payment-heading pv-heading"><div><h1>Payments</h1><p>Manage your practice’s finances.</p></div><div className="payment-actions"><button type="button" className="pv-refresh" aria-label="Refresh payments" title="Refresh payments" onClick={()=>refresh(v=>v+1)}><RefreshCw size={17}/></button><button type="button" className="payment-primary" onClick={()=>setRecord(true)}><Plus size={17}/> Record payment</button></div></header>
   <nav className="payment-tabs pv-tabs" role="tablist" aria-label="Payments">{navigation.map(([id,label,Icon])=><button key={id} type="button" role="tab" aria-selected={tab===id} className={tab===id?'active':''} onClick={()=>setTab(id)}><Icon size={16}/> {label}</button>)}</nav>
   <div role="tabpanel" aria-label={navigation.find(([id])=>id===tab)?.[1]}>
   {tab==='overview'?<><PaymentSummary revision={revision} workspaceLayout/><div className="payment-dashboard-grid"><Collections revision={revision}/><Attention revision={revision} setTab={setTab}/></div><Transactions revision={revision} openRecord={()=>setRecord(true)}/></>:tab==='transactions'?<Transactions revision={revision} openRecord={()=>setRecord(true)}/>:tab==='reminders'?<><nav className="payment-tabs pv-tabs pv-subtabs" aria-label="Reminder views"><button type="button" aria-pressed={reminder==='settings'} className={reminder==='settings'?'active':''} onClick={()=>setReminder('settings')}>Settings</button><button type="button" aria-pressed={reminder==='history'} className={reminder==='history'?'active':''} onClick={()=>setReminder('history')}>Delivery history</button></nav>{reminder==='settings'?<ReminderSettings key={revision}/>:<ReminderHistory revision={revision}/>}</>:<FinancialReport key={tab} kind={tab} revision={revision}/>}
   </div>{record&&<RecordPaymentDialog close={()=>setRecord(false)} changed={()=>refresh(v=>v+1)}/>}
 </ClientsWorkspace>
}
