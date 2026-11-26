import ReceiptActions from './ReceiptActions'
import { useEffect, useState } from 'react'
import { paymentHistory, expenseHistory, hearingHistory, reversePayment, createHearing, updateHearing, confirmCompletion } from './paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
import { can } from '../clients/clientsApi'

const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v)
export default function PaymentHistory({clientId,caseId,user,admin,archived,revision,changed}){
 const tabs=[...(admin&&!caseId?['Transactions']:[]),...(can(user,'payments.expenses.view')?['Expenses']:[]),...(caseId&&can(user,'cases.view')?['Hearings']:[])]
 const [selected,setSelected]=useState(''),[page,setPage]=useState(1),[result,setResult]=useState(null),[retry,setRetry]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reverse,setReverse]=useState(null),[reason,setReason]=useState('')
 const tab=tabs.includes(selected)?selected:tabs[0]
 const key=JSON.stringify([tab,page,revision,retry,clientId,caseId])
 useEffect(()=>{
  if(!tab)return
  let active=true
  const request=tab==='Transactions'?paymentHistory(clientId,page):tab==='Expenses'?expenseHistory({clientId,caseId,page}):hearingHistory(caseId,page)
  request.then(data=>{if(active)setResult({key,data})}).catch(e=>{if(active)setResult({key,error:getApiErrorMessage(e)})})
  return()=>{active=false}
 },[key,tab,page,clientId,caseId])
 async function action(fn){setBusy(true);setError('');try{await fn();setReverse(null);setReason('');changed();setRetry(v=>v+1)}catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}}
 if(!tab)return null
 const data=result?.key===key?result.data:null
 return <section className="cm-panel"><div className="cm-tabs">{tabs.map(t=><button key={t} className={tab===t?'active':''} onClick={()=>{setSelected(t);setPage(1);setError('')}}>{t}</button>)}</div>
 {error&&<p role="alert">{error}</p>}
 {tab==='Hearings'&&admin&&!archived&&<><form className="cm-row" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);action(()=>createHearing(caseId,{hearing_date:f.get('date'),notes:f.get('notes')||null}))}}><label>Hearing date<input name="date" type="date" required/></label><label>Notes<input name="notes" maxLength={5000}/></label><button disabled={busy}>Schedule hearing</button></form><button disabled={busy} onClick={()=>{if(window.confirm('Confirm completion fees for this closed case?'))action(()=>confirmCompletion(caseId))}}>Confirm completion fees</button></>}
 {result?.key!==key?<p role="status">Loading…</p>:result.error?<p role="alert">{result.error} <button onClick={()=>setRetry(v=>v+1)}>Retry</button></p>:<><div className="cm-table-wrap"><table className="cm-table"><thead><tr>{(tab==='Transactions'?['Date','Amount','Method','Status','Action']:tab==='Expenses'?['Date','Category','Description','Amount','Billable']:['Date','Status','Notes','Action']).map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{data.items.map(x=><tr key={x.id}>{tab==='Transactions'?<><td>{x.payment_date}</td><td>{money(x.amount)}</td><td>{x.payment_method}</td><td>{x.reversed_at?'Reversed':'Recorded'}{x.reversal_reason&&<small>{x.reversal_reason}</small>}</td><td><ReceiptActions transaction={x} disabled={busy}/>{!x.reversed_at&&<button disabled={busy} onClick={()=>{setReverse(x);setReason('')}}>Reverse</button>}</td></>:tab==='Expenses'?<><td>{x.expense_date}</td><td>{x.category}</td><td>{x.description}</td><td>{money(x.amount)}</td><td>{x.is_billable?'Yes':'No'}</td></>:<><td>{x.hearing_date}</td><td>{x.status}</td><td>{x.notes||'—'}</td><td>{admin&&!archived&&x.status!=='completed'&&<div className="cm-row">{['completed','postponed','cancelled'].filter(v=>v!==x.status).map(v=><button key={v} disabled={busy} onClick={()=>{if(window.confirm('Mark hearing '+v+'?')){const billable=v==='completed'&&window.confirm('Charge applicable hearing fees? Cancel means non-billable.');action(()=>updateHearing(caseId,x.id,{status:v,billable}))}}}>{v}</button>)}</div>}</td></>}</tr>)}{!data.items.length&&<tr><td colSpan={5}>No records found.</td></tr>}</tbody></table></div><div className="cm-row"><button disabled={page<=1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,data.pagination.total_pages)}</span><button disabled={!data.pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div></>}
 {reverse&&<form onSubmit={e=>{e.preventDefault();action(()=>reversePayment(reverse.id,reason.trim()))}}><h3>Reverse {money(reverse.amount)}</h3><p>This corrects the ledger; it does not refund money.</p><label>Reason<textarea required minLength={3} maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button disabled={busy||reason.trim().length<3}>Confirm reversal</button><button type="button" disabled={busy} onClick={()=>setReverse(null)}>Cancel</button></form>}</section>
}
