import EmailReminder from './EmailReminder'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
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
 return !result?<p role="status">Loading report…</p>:<p role="alert">{result.error} <button onClick={retry}>Retry</button></p>
}
export function Collections({revision}){
 const [result,retry]=useReport('collections',1,30,revision)
 if(!result||result.error)return <Status result={result} retry={retry}/>
 const rows=result.data.items
 const recent=rows.slice(-6)
 const chartMax=Math.max(1,...recent.map(x=>Number(x.received)))
 return <section className="cm-panel payment-collections"><header className="payment-heading"><h2>Monthly collections</h2><span className="payment-muted">Last 6 months</span></header><strong className="payment-collection-total">{money(recent.reduce((n,x)=>n+Number(x.received),0))}</strong><div className="payment-chart" aria-label="Monthly collections chart">{recent.map(x=><div className="payment-chart-column" key={x.month} title={x.month+' · '+money(x.received)}><div className="payment-chart-track"><div className="payment-chart-bar" style={{height:(Number(x.received)/chartMax*100)+'%'}}/></div><span>{/^\d{4}-\d{2}/.test(x.month)?new Date(x.month.slice(0,7)+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'short',timeZone:'UTC'}):x.month}</span><span className="payment-sr-only">{x.month}: {money(x.received)}</span></div>)}</div><p className="payment-muted">Excludes reversed payments</p></section>
}
export function FinancialReport({kind,revision}){
 const [page,setPage]=useState(1),[days,setDays]=useState(30)
 const [result,retry]=useReport(kind,page,days,revision)
 const due=kind==='upcoming'||kind==='overdue', balances=kind==='client-balances'
 const headers=due?['Title','Type','Due date','Amount','Paid','Outstanding','Client','Reminder']:balances?['Client','Legal fees','Billable expenses','Received','Outstanding','Overdue','Credit']:['Date','Category','Description','Amount','Billable','Client']
 return <section className="cm-panel"><h2>{({upcoming:'Upcoming payments (including today)',overdue:'Overdue payments','client-balances':'Client balances',expenses:'Organization expenses'})[kind]}</h2>{kind==='upcoming'&&<label>Reporting period<select value={days} onChange={e=>{setDays(Number(e.target.value));setPage(1)}}>{[0,7,30,60,90,365].map(n=><option key={n} value={n}>{n===0?'Today':n+' days'}</option>)}</select></label>}
 {!result||result.error?<Status result={result} retry={retry}/>:<>{due&&<p>Outstanding in reporting period: <strong>{money(result.data.total_outstanding)}</strong> · As of {result.data.as_of}</p>}<div className="cm-table-wrap"><table className="cm-table"><thead><tr>{headers.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{result.data.items.map(x=><tr key={x.id||x.client_id}>{due?<><td>{x.title}</td><td>{x.kind}</td><td>{x.due_date}</td><td>{money(x.amount)}</td><td>{money(x.paid)}</td><td>{money(x.outstanding)}</td></>:balances?<><td><Link to={'/clients/'+x.client_id}>{x.name||'Open client'}</Link></td><td>{money(x.total_fees)}</td><td>{money(x.billable_expenses)}</td><td>{money(x.total_received)}</td><td>{money(x.total_outstanding)}</td><td>{money(x.total_overdue)}</td><td>{money(x.unallocated_credit)}</td></>:<><td>{x.expense_date}</td><td>{x.category}</td><td>{x.description}</td><td>{money(x.amount)}</td><td>{x.is_billable?'Yes':'No'}</td></>}{!balances&&<td><Link to={'/clients/'+x.client_id}>Open client</Link></td>}{due&&<td><EmailReminder obligation={x}/></td>}</tr>)}{!result.data.items.length&&<tr><td colSpan={headers.length}>No records found.</td></tr>}</tbody></table></div><div className="cm-pager"><button disabled={page===1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,result.data.pagination.total_pages)}</span><button disabled={!result.data.pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div></>}</section>
}
