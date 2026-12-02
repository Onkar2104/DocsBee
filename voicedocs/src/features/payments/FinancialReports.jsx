import EmailReminder from './EmailReminder'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Search, Wallet, Receipt, CalendarDays } from 'lucide-react'
import { Loading, Pager } from '../clients/ClientControls'
import { Link } from 'react-router-dom'
import { get } from '../clients/clientsApi'
import { financialReport } from './paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
const money=v=>v==null?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v)
function useReport(kind,page,days,revision){
 const [result,setResult]=useState(null),[retry,setRetry]=useState(0)
 const key=JSON.stringify([kind,page,days,revision,retry])
 useEffect(()=>{let active=true;financialReport(kind,page,days).then(data=>{if(active)setResult({key,data})}).catch(e=>{if(active)setResult({key,error:getApiErrorMessage(e)})});return()=>{active=false}},[kind,page,days,key])
 return [result?.key===key?result:null,()=>setRetry(v=>v+1)]
}
function Status({result,retry}){
 return !result?<Loading/>:<p role="alert">{result.error} <button onClick={retry}>Retry</button></p>
}
export function Collections({revision}){
 const [result,retry]=useReport('collections',1,30,revision)
 if(!result||result.error)return <Status result={result} retry={retry}/>
 const rows=result.data.items
 const recent=rows.slice(-6)
 const chartMax=Math.max(1,...recent.map(x=>Number(x.received)))
 return <section className="cm-panel payment-collections"><header className="payment-heading"><h2>Monthly collections</h2><span className="payment-muted">Last 6 months</span></header><strong className="payment-collection-total">{money(recent.reduce((n,x)=>n+Number(x.received),0))}</strong><div className="payment-chart" aria-label="Monthly collections chart">{recent.map(x=><div className="payment-chart-column" key={x.month} title={x.month+' · '+money(x.received)}><div className="payment-chart-track"><div className="payment-chart-bar" style={{height:(Number(x.received)/chartMax*100)+'%'}}/></div><span>{/^\d{4}-\d{2}/.test(x.month)?new Date(x.month.slice(0,7)+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'short',timeZone:'UTC'}):x.month}</span><span className="payment-sr-only">{x.month}: {money(x.received)}</span></div>)}</div>{!recent.length&&<p className="payment-empty">No monthly collections recorded.</p>}<p className="payment-muted">Excludes reversed payments</p></section>
}
function ClientLabel({id}){
 const [result,setResult]=useState(null)
 useEffect(()=>{let live=true;get('/clients/'+id).then(c=>{if(live)setResult({id,name:[c.first_name,c.last_name].filter(Boolean).join(' ')})}).catch(()=>{if(live)setResult({id,name:''})});return()=>{live=false}},[id])
 return <Link to={'/clients/'+id}>{result?.id===id&&result.name?result.name:'Open client'}</Link>
}
const formatDate=value=>value?new Date(value+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'—'
function DueCard({item,asOf}){
 const days=Math.round((Date.parse(item.due_date)-Date.parse(asOf))/86400000)
 const status=days<0?Math.abs(days)+' days overdue':days===0?'Due today':days===1?'Due tomorrow':'Due in '+days+' days'
 return <article className="payment-due-card"><header className="payment-heading"><div><span className="payment-muted">{item.kind==='expense'?'Billable expense':'Legal fee installment'}</span><h3>{item.title}</h3><ClientLabel id={item.client_id}/></div><span className={'payment-status '+(days<0?'payment-late':'payment-due')}>{status}</span></header><div className="payment-due-values"><div><span>Due date</span><strong>{formatDate(item.due_date)}</strong></div><div><span>Amount due</span><strong>{money(item.amount)}</strong></div><div><span>Paid</span><strong className="payment-positive">{money(item.paid)}</strong></div><div><span>Outstanding</span><strong className={days<0?'payment-negative':'payment-unpaid'}>{money(item.outstanding)}</strong></div></div><footer className="payment-actions"><Link className="payment-outline-link" to={item.case_id?'/cases/'+item.case_id:'/clients/'+item.client_id}>{item.case_id?'Open case':'View client'} <ArrowUpRight size={14}/></Link><EmailReminder obligation={item}/></footer></article>
}
export function FinancialReport({kind,revision}){
 const [page,setPage]=useState(1),[days,setDays]=useState(30),[search,setSearch]=useState('')
 const [result,retry]=useReport(kind,page,days,revision)
 const due=kind==='upcoming'||kind==='overdue', balances=kind==='client-balances'
 const rows=result?.data?.items||[]
 const filtered=rows.filter(x=>!search.trim()||(balances?[x.name,x.total_fees,x.total_outstanding,x.total_received,x.total_overdue,x.unallocated_credit]:[x.category,x.description,x.expense_date,formatDate(x.expense_date),x.amount,x.is_billable?'Billable':'Non-billable']).some(v=>String(v??'').toLowerCase().includes(search.trim().toLowerCase())))
 const headers=balances?['Client','Legal fees','Billable expenses','Received','Outstanding','Overdue','Credit']:['Date','Category','Description','Amount','Billable','Client']
 const title=({upcoming:'Upcoming payments',overdue:'Overdue payments','client-balances':'Client balances',expenses:'Organization expenses'})[kind]
 const description=({upcoming:'Track upcoming installments and billable expenses, including payments due today.',overdue:'Follow up on unpaid charges past their due date.','client-balances':'Review each client’s fees, collections, outstanding balance and available credit.',expenses:'Review recorded expenses across your organization.'})[kind]
 return <section className="cm-panel payment-report"><header className="payment-heading"><div><h2>{title}</h2><p>{description}</p></div>{kind==='upcoming'&&<label className="payment-period">Reporting period<select value={days} onChange={e=>{setDays(Number(e.target.value));setPage(1)}}>{[0,7,30,60,90,365].map(n=><option key={n} value={n}>{n===0?'Today':'Next '+n+' days'}</option>)}</select></label>}</header>
 {!result||result.error?<Status result={result} retry={retry}/>:<>{due?<><div className="payment-due-summary"><div><i className={"pv-icon "+(kind==="overdue"?"pv-overdue":"pv-upcoming")}><Wallet size={19}/></i><span>Outstanding {kind==='overdue'?'past due':'in selected period'}</span><strong className={kind==='overdue'?'payment-negative':'payment-unpaid'}>{money(result.data.total_outstanding)}</strong></div><div><i className="pv-icon"><Receipt size={19}/></i><span>Unpaid obligations</span><strong>{result.data.pagination.total_records}</strong></div><div><i className="pv-icon"><CalendarDays size={19}/></i><span>As of</span><strong>{formatDate(result.data.as_of)}</strong></div></div><div className="payment-due-list">{result.data.items.map(x=><DueCard key={x.kind+':'+x.id} item={x} asOf={result.data.as_of}/>)}</div>{!result.data.items.length&&<div className="payment-empty-state"><h3>{kind==='overdue'?'No overdue payments':'No upcoming payments'}</h3><p>{kind==='overdue'?'There are no unpaid obligations past their due date.':'No unpaid obligations are scheduled in this period.'}</p></div>}</>:<><label className="pv-search"><Search size={17}/><input aria-label={balances?"Search clients on this page":"Search expenses on this page"} placeholder={balances?"Search clients on this page…":"Search expenses on this page…"} value={search} onChange={e=>setSearch(e.target.value)}/></label><div className="cm-table-wrap"><table className="cm-table"><thead><tr>{headers.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{filtered.map(x=><tr key={x.id||x.client_id}>{balances?<><td><Link to={'/clients/'+x.client_id}>{x.name||'Open client'}</Link></td><td>{money(x.total_fees)}</td><td>{money(x.billable_expenses)}</td><td className="payment-positive">{money(x.total_received)}</td><td className="payment-unpaid">{money(x.total_outstanding)}</td><td className="payment-negative">{money(x.total_overdue)}</td><td>{money(x.unallocated_credit)}</td></>:<><td>{formatDate(x.expense_date)}</td><td>{x.category}</td><td>{x.description}</td><td>{money(x.amount)}</td><td><span className="payment-status">{x.is_billable?'Billable':'Non-billable'}</span></td><td><ClientLabel id={x.client_id}/></td></>}</tr>)}{!filtered.length&&<tr><td className="payment-empty" colSpan={headers.length}>{rows.length?"No matching records on this page.":"No records found."}</td></tr>}</tbody></table></div></>}<Pager profileLayout page={page} pagination={result.data.pagination} recordCount={rows.length} change={v=>{setPage(v);setSearch('')}}/></>}</section>
}
