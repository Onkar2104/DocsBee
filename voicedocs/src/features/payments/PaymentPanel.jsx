import RecordPaymentDialog from './RecordPaymentDialog'
import LocalDateInput from './LocalDateInput'
import SearchPicker from '../../components/SearchPicker'
import AllocationPicker from './AllocationPicker'
import { toPaise } from './paymentUtils'
import PaymentTargets from './PaymentTargets'
import PaymentHistory from './PaymentHistory'
import { useEffect, useState } from 'react'
import PaymentSummary from './PaymentSummary'
import { createFee, createExpense, recordPayment, paymentSummary } from './paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
import { notify } from '../clients/clientsApi'
import './payments.css'

const schedules={once:'One-time',monthly:'Monthly',custom:'Custom installments',flexible:'Flexible',hearing_fixed:'Per hearing (fixed total)',hearing_additional:'Per hearing (additional)',completion:'Case completion'}
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})
export default function PaymentPanel({clientId,caseId,user,archived,profileLayout=false}){
 const admin=user?.role?.is_system_role&&user.role.name?.toLowerCase()==='admin'
 const [mode,setMode]=useState(''),[revision,refresh]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [credit,setCredit]=useState(null),[applyCredit,setApplyCredit]=useState(true),[manage,setManage]=useState(false)
 useEffect(()=>{if(!admin||archived)return;let active=true;paymentSummary({clientId}).then(data=>{if(active)setCredit({clientId,revision,amount:data.unallocated_credit})}).catch(()=>{if(active)setCredit(null)});return()=>{active=false}},[admin,archived,clientId,revision])
 const available=credit?.clientId===clientId&&credit.revision===revision?Number(credit.amount):0
 const [selectedCase,setSelectedCase]=useState(null)
 const chargeCase=caseId||selectedCase
 const [schedule,setSchedule]=useState('once'),[custom,setCustom]=useState([{amount:'',due_date:''}])
 const [allocations,setAllocations]=useState([]),[paymentAmount,setPaymentAmount]=useState('')
 const [requestKey,setRequestKey]=useState('')
 function open(value){setSelectedCase(null);setApplyCredit(true);setAllocations([]);setPaymentAmount('');setMode(value);setError('');setSchedule('once');setCustom([{amount:'',due_date:''}]);setRequestKey(crypto.randomUUID())}
 async function save(e){
  e.preventDefault();const f=new FormData(e.currentTarget);const val=n=>String(f.get(n)||'').trim()
  const scope={client_id:clientId,case_id:chargeCase||null}
  if(busy)return
  if(mode!=='payment'&&!chargeCase){setError('Select a case before saving.');return}
  if(mode==='payment'&&(allocations.some(x=>toPaise(x.amount)<=0||toPaise(x.amount)>toPaise(x.outstanding))||allocations.reduce((n,x)=>n+toPaise(x.amount),0)>toPaise(val('amount')))){setError('Check allocation amounts and total.');return}
  setBusy(true);setError('')
  try{
   if(mode==='fee')await createFee({...scope,apply_available_credit:applyCredit&&available>0,title:val('title'),agreed_amount:val('amount'),payment_schedule:schedule,first_due_date:val('due')||null,installment_amount:val('installment')||null,custom_installments:schedule==='custom'?custom:[],notes:val('notes')||null})
   if(mode==='expense')await createExpense({...scope,apply_available_credit:applyCredit&&available>0&&f.get('billable')==='on',category:val('category'),description:val('notes'),amount:val('amount'),expense_date:val('date'),due_date:val('due')||null,is_billable:f.get('billable')==='on'})
   if(mode==='payment')await recordPayment({client_id:clientId,amount:val('amount'),payment_method:val('method'),payment_date:val('date'),transaction_reference:val('reference')||null,notes:val('notes')||null,idempotency_key:requestKey,allocations:allocations.map(x=>({[x.kind==='fee'?'fee_agreement_id':'expense_id']:x.id,amount:x.amount}))})
   setMode('');refresh(v=>v+1);notify('success','Financial record saved','','payment')
  }catch(err){setError(getApiErrorMessage(err))}finally{setBusy(false)}
 }
 const actions=admin&&!archived&&<div className="payment-actions"><button className="payment-primary" onClick={()=>open('payment')}>+ Record payment</button><button onClick={()=>open('fee')}>+ Add fee</button><button onClick={()=>open('expense')}>+ Add expense</button></div>
 return <div className={'payment-panel'+(profileLayout?' vp-payments':'')}>
 {profileLayout&&<header className="vp-heading"><div><h2>{caseId?'Case finances':'Payments'}</h2><p>{caseId?'Manage fees, expenses and hearing charges.':'Manage charges, received payments and expenses.'}</p></div>{actions}</header>}
 <PaymentSummary clientId={clientId} caseId={caseId} revision={revision} profileLayout={profileLayout}/>
 {!profileLayout&&admin&&!archived&&<section className="payment-heading"><div><h2>Manage payments</h2><p>Add fees, expenses or record money received.</p></div>{actions}</section>}
 {admin&&!archived&&<><div className={profileLayout?"vp-fee-actions":undefined}><button type="button" onClick={()=>setManage(true)}>Manage fee adjustments</button></div>{manage&&<div className="cm-modal payment-modal"><section role="dialog" aria-modal="true" aria-label="Manage fee adjustments"><header className="payment-heading"><h2>Manage fee adjustments</h2><button type="button" aria-label="Close" onClick={()=>setManage(false)}>×</button></header><PaymentTargets clientId={clientId} caseId={caseId} user={user} admin revision={revision} changed={()=>refresh(v=>v+1)} fixedKind="fee" adjustmentsOnly/></section></div>}</>}<PaymentHistory profileLayout={profileLayout} key={clientId+":"+ (caseId||"client")} clientId={clientId} caseId={caseId} user={user} admin={admin} archived={archived} revision={revision} changed={()=>refresh(v=>v+1)} openPayment={()=>open("payment")} openExpense={()=>open("expense")}/>{mode==='payment'&&<RecordPaymentDialog initialCaseId={caseId||null} initialClient={{id:clientId,first_name:'Client',last_name:''}} close={()=>setMode('')} changed={()=>refresh(v=>v+1)}/>}{mode&&mode!=='payment'&&<div className="cm-modal payment-modal"><section role="dialog" aria-modal="true" aria-label="Financial record"><header className="payment-heading"><div><h2>{mode==='fee'?'Add fee agreement':mode==='expense'?'Add expense':'Record client payment'}</h2><p>{mode==='fee'?'Define the fee and payment schedule.':mode==='expense'?'Record an expense for this client or case.':'Record money received and allocate it if needed.'}</p></div><button type="button" aria-label="Close dialog" disabled={busy} onClick={()=>setMode('')}>×</button></header><form onSubmit={save}><fieldset disabled={busy}>
 {!caseId&&mode!=='payment'&&<SearchPicker required path={'/clients/'+clientId+'/cases'} value={selectedCase} change={id=>{setSelectedCase(id);setSchedule('once')}} label="Associated case *" title={row=>row.case_title} disabled={busy}/>}
 {mode==='fee'&&<><label>Fee title<input name="title" required maxLength={255}/></label><label>Payment arrangement<select value={schedule} onChange={e=>setSchedule(e.target.value)}>{Object.entries(schedules).filter(([v])=>chargeCase||!['hearing_fixed','hearing_additional','completion'].includes(v)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></>}
 {mode==='expense'&&<label>Category<input name="category" required maxLength={100}/></label>}
 <label>Amount (INR)<input name="amount" type="number" value={mode==='payment'?paymentAmount:undefined} onChange={mode==='payment'?e=>setPaymentAmount(e.target.value):undefined} min={mode==='fee'?0:0.01} max="999999999999.99" step="0.01" required/></label>
 {mode==='fee'&&['monthly','hearing_fixed','hearing_additional'].includes(schedule)&&<label>Installment / hearing amount<input name="installment" type="number" min="0.01" step="0.01" required/></label>}
 {mode==='fee'&&schedule==='custom'&&<div>{custom.map((row,i)=><div className="cm-row" key={i}><label>Amount<input type="number" min="0.01" step="0.01" required value={row.amount} onChange={e=>setCustom(old=>old.map((x,j)=>j===i?{...x,amount:e.target.value}:x))}/></label><label>Due date<LocalDateInput name={"installment-date-"+i} required value={row.due_date} onChange={date=>setCustom(old=>old.map((x,j)=>j===i?{...x,due_date:date}:x))}/></label>{custom.length>1&&<button type="button" onClick={()=>setCustom(old=>old.filter((_,j)=>j!==i))}>Remove</button>}</div>)}<button type="button" disabled={custom.length>=600} onClick={()=>setCustom(old=>[...old,{amount:'',due_date:''}])}>Add installment</button></div>}
 {(mode==='expense'||mode==='fee'&&['once','monthly','hearing_additional'].includes(schedule))&&<label>Due date<LocalDateInput name="due" required={mode==='fee'&&['once','monthly'].includes(schedule)}/></label>}
 {mode!=='fee'&&<label>Date<LocalDateInput name="date" defaultValue={today()} required/></label>}
 {mode==='expense'&&<label><input type="checkbox" name="billable" defaultChecked/> Billable to client</label>}
 {mode==='payment'&&<><AllocationPicker clientId={clientId} amount={paymentAmount} allocations={allocations} onChange={setAllocations}/><label>Method<select name="method">{['cash','upi','bank','cheque','card','other'].map(v=><option key={v}>{v}</option>)}</select></label><label>Reference<input name="reference" maxLength={255}/></label></>}
 {(mode==='fee'||mode==='expense')&&available>0&&<label><input type="checkbox" checked={applyCredit} onChange={e=>setApplyCredit(e.target.checked)}/> Apply available credit ({new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(available)}) to this charge if billable</label>}
 <label>{mode==='expense'?'Description':'Notes'}<textarea name="notes" required={mode==='expense'} maxLength={5000}/></label></fieldset>
 {error&&<p role="alert">{error}</p>}<footer className="payment-actions payment-dialog-footer"><button type="button" disabled={busy} onClick={()=>setMode('')}>Cancel</button><button className="payment-primary" disabled={busy||(mode!=='payment'&&!chargeCase)}>{busy?'Saving…':'Save'}</button></footer></form></section></div>}</div>
}
