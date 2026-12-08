import AmountInput from '../inputs/AmountInput'
import { useState } from 'react'
import { X } from 'lucide-react'
import '../../pages/paymentsRedesign.css'
import SearchPicker from '../SearchPicker'
import LocalDateInput from '../inputs/DateInput'
import PaymentSummary from '../../features/payments/PaymentSummary'
import AllocationPicker from '../../features/payments/AllocationPicker'
import { toPaise } from '../../features/payments/paymentUtils'
import { useList } from '../../features/clients/useList'
import { notify } from '../../features/clients/clientsApi'
import { recordPayment } from '../../features/payments/paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
export default function RecordPaymentDialog({close,changed,initialClient=null,initialCaseId=null}){
 const [client,setClient]=useState(initialClient),[search,setSearch]=useState(''),[page,setPage]=useState(1)
 const [amount,setAmount]=useState(''),[allocations,setAllocations]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[key]=useState(()=>crypto.randomUUID())
 const [caseId,setCaseId]=useState(initialCaseId)
 const automatic=Boolean(initialClient)
 const query=search.trim()
 const clients=useList(client||!query?null:'/clients/',page,query,'active')
 const normalizedQuery=query.toLocaleLowerCase().replace(/\s+/g,' ')
 const activeClients=clients.items.filter(c=>{
  const name=[c.first_name,c.last_name].filter(Boolean).join(' ').trim().toLocaleLowerCase().replace(/\s+/g,' ')
  return !c.is_archived&&(!normalizedQuery||[name,c.email,c.contact,c.phone].some(v=>String(v||'').toLocaleLowerCase().includes(normalizedQuery)))
 })
 async function save(e){
  e.preventDefault();if(busy)return;if(!client){setError('Select a client.');return}
  if(automatic&&!caseId){setError('Select a case.');return}
  const f=new FormData(e.currentTarget)
  if(!f.get('date')){setError('Enter a valid payment date (DD-MM-YYYY).');return}
  if(toPaise(amount)<=0||allocations.some(x=>toPaise(x.amount)<=0||toPaise(x.amount)>toPaise(x.outstanding))||allocations.reduce((n,x)=>n+toPaise(x.amount),0)>toPaise(amount)){setError('Check payment and allocation amounts.');return}
  setBusy(true);setError('')
  try{await recordPayment({client_id:client.id,amount,payment_method:f.get('method'),payment_date:f.get('date'),transaction_reference:String(f.get('reference')||'').trim()||null,notes:String(f.get('notes')||'').trim()||null,idempotency_key:key,...(automatic?{auto_allocate_case_id:caseId}:{}),allocations:allocations.map(x=>({[x.kind==='fee'?'fee_agreement_id':'expense_id']:x.id,amount:x.amount}))});changed();close();notify('success','Payment recorded','','payment')}
  catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 return <div className="cm-modal payment-modal pv-record-dialog v8-record-dialog"><section role="dialog" aria-modal="true" aria-label="Record payment"><header className="payment-heading"><div><h2>Record payment</h2><p>Record money received and choose where to apply it.</p></div><button type="button" aria-label="Close dialog" disabled={busy} onClick={close}><X size={19}/></button></header><form onSubmit={save}><fieldset disabled={busy}>
 <div className="payment-client-picker">{client?<div className="pv-selected-client"><span className="pv-client-avatar" aria-hidden="true">{[client.first_name,client.last_name].filter(Boolean).map(n=>n[0]?.toUpperCase()).join('')||'C'}</span><div><strong>{client.first_name} {client.last_name}</strong><small>Selected client</small></div> {!initialClient&&<button type="button" onClick={()=>{setClient(null);setCaseId(null);setSearch('');setPage(1);setAllocations([]);setAmount('')}}>Change</button>}</div>:<><label>Client *<input aria-label="Search client name, email or contact" placeholder="Search by name, email or contact" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label>{!query?null:clients.loading?<p role="status">Loading clients…</p>:clients.error?<p role="alert">{clients.error}</p>:<><div className="payment-client-options">{activeClients.map(c=><button type="button" key={c.id} onClick={()=>setClient(c)}>{c.first_name} {c.last_name}</button>)}{!activeClients.length&&<p>No matching clients found.</p>}</div>{(page>1||clients.pagination.has_next)&&<div className="cm-pager"><button type="button" disabled={page===1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page}</span><button type="button" disabled={!clients.pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div>}</>}</>}</div>
 {client&&!initialCaseId&&<SearchPicker required={automatic} path={'/clients/'+client.id+'/cases'} value={caseId} change={id=>{setCaseId(id);setAllocations([])}} label={automatic?'Associated case *':'Associated case (optional)'} title={row=>row.case_title} disabled={busy}/>}{client&&<PaymentSummary clientId={client.id} caseId={caseId||undefined} workspaceLayout/>}{automatic&&<p>Payment applies to outstanding case fees, then billable expenses. Excess remains client credit.</p>}<div className="pv-payment-fields"><label className="pv-amount">Amount received (₹) *<AmountInput value={amount} onChange={e=>setAmount(e.target.value)} min="0.01" max="999999999999.99" step="0.01" required placeholder="Enter amount"/></label>
 <label>Payment method<select name="method">{[['cash','Cash'],['upi','UPI'],['bank','Bank transfer'],['cheque','Cheque'],['card','Card'],['other','Other']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Payment date<LocalDateInput name="date" defaultValue={new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})} max={new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})} required/></label></div><details className="v8-payment-extra"><summary>Additional payment details</summary><div className="pv-payment-fields"><label className="pv-wide">Reference (optional)<input name="reference" maxLength={255}/></label><label className="pv-wide">Notes (optional)<textarea name="notes" maxLength={5000}/></label></div></details>{client&&!automatic&&<details className="v8-payment-extra" open={allocations.length>0||undefined}><summary>Allocate payment (optional)</summary><AllocationPicker key={client.id+':'+(caseId||'all')} clientId={client.id} caseId={caseId||undefined} amount={amount} allocations={allocations} onChange={setAllocations}/></details>}</fieldset>{error&&<p role="alert">{error}</p>}<footer className="payment-actions payment-dialog-footer"><button type="button" disabled={busy} onClick={close}>Cancel</button><button className="payment-primary" disabled={busy}>{busy?'Saving…':'Record payment'}</button></footer></form></section></div>
}
