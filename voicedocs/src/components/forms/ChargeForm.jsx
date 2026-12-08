import AmountInput from '../inputs/AmountInput'
import { useEffect, useState } from 'react'
import SearchPicker from '../SearchPicker'
import LocalDateInput from '../inputs/DateInput'
import { createFee, createExpense, paymentSummary } from '../../features/payments/paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
import { notify } from '../../features/clients/clientsApi'
import '../../features/payments/payments.css'
const schedules={once:'One-time',monthly:'Monthly',custom:'Custom installments',flexible:'Flexible',hearing_fixed:'Per hearing (fixed total)',hearing_additional:'Per hearing (additional)',completion:'Case completion'}
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})
export default function ChargeForm({mode,clientId,caseId,admin,archived,revision,close,changed}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const [credit,setCredit]=useState(null),[applyCredit,setApplyCredit]=useState(true)
 useEffect(()=>{if(!admin||archived)return;let active=true;paymentSummary({clientId}).then(data=>{if(active)setCredit({clientId,revision,amount:data.unallocated_credit})}).catch(()=>{if(active)setCredit(null)});return()=>{active=false}},[admin,archived,clientId,revision])
 const available=credit?.clientId===clientId&&credit.revision===revision?Number(credit.amount):0
 const [selectedCase,setSelectedCase]=useState(null)
 const chargeCase=caseId||selectedCase
 const [schedule,setSchedule]=useState('once'),[custom,setCustom]=useState([{amount:'',due_date:''}])
 async function save(e){
  e.preventDefault();const f=new FormData(e.currentTarget);const val=n=>String(f.get(n)||'').trim()
  const scope={client_id:clientId,case_id:chargeCase||null}
  if(busy)return
  if(mode!=='payment'&&!chargeCase){setError('Select a case before saving.');return}
  setBusy(true);setError('')
  try{
   if(mode==='fee')await createFee({...scope,apply_available_credit:applyCredit&&available>0,title:val('title'),agreed_amount:val('amount'),payment_schedule:schedule,first_due_date:val('due')||null,installment_amount:val('installment')||null,custom_installments:schedule==='custom'?custom:[],notes:val('notes')||null})
   if(mode==='expense')await createExpense({...scope,apply_available_credit:applyCredit&&available>0&&f.get('billable')==='on',category:val('category'),description:val('notes'),amount:val('amount'),expense_date:val('date'),due_date:val('due')||null,is_billable:f.get('billable')==='on'})
    close();changed();notify('success','Financial record saved','','payment')
  }catch(err){setError(getApiErrorMessage(err))}finally{setBusy(false)}
 }

 return <div className="cm-modal payment-modal v8-record-dialog"><section role="dialog" aria-modal="true" aria-label="Financial record"><header className="payment-heading"><div><h2>{mode==='fee'?'Add fee agreement':mode==='expense'?'Add expense':'Record client payment'}</h2><p>{mode==='fee'?'Define the fee and payment schedule.':mode==='expense'?'Record an expense for this client or case.':'Record money received and allocate it if needed.'}</p></div><button type="button" aria-label="Close dialog" disabled={busy} onClick={()=>close()}>×</button></header><form onSubmit={save}><fieldset disabled={busy}>
 {!caseId&&mode!=='payment'&&<SearchPicker required path={'/clients/'+clientId+'/cases'} value={selectedCase} change={id=>{setSelectedCase(id);setSchedule('once')}} label="Associated case *" title={row=>row.case_title} disabled={busy}/>}
 {mode==='fee'&&<><label>Fee title<input name="title" required maxLength={255}/></label><label>Payment arrangement<select value={schedule} onChange={e=>setSchedule(e.target.value)}>{Object.entries(schedules).filter(([v])=>chargeCase||!['hearing_fixed','hearing_additional','completion'].includes(v)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></>}
 {mode==='expense'&&<label>Category<input name="category" required maxLength={100}/></label>}
 <label>Amount (INR)<AmountInput name="amount" min={mode==='fee'?0:0.01} max="999999999999.99" step="0.01" required/></label>
 {mode==='fee'&&['monthly','hearing_fixed','hearing_additional'].includes(schedule)&&<label>Installment / hearing amount<AmountInput name="installment" min="0.01" step="0.01" required/></label>}
 {mode==='fee'&&schedule==='custom'&&<div>{custom.map((row,i)=><div className="cm-row" key={i}><label>Amount<AmountInput min="0.01" step="0.01" required value={row.amount} onChange={e=>setCustom(old=>old.map((x,j)=>j===i?{...x,amount:e.target.value}:x))}/></label><label>Due date<LocalDateInput name={"installment-date-"+i} required value={row.due_date} onChange={date=>setCustom(old=>old.map((x,j)=>j===i?{...x,due_date:date}:x))}/></label>{custom.length>1&&<button type="button" onClick={()=>setCustom(old=>old.filter((_,j)=>j!==i))}>Remove</button>}</div>)}<button type="button" disabled={custom.length>=600} onClick={()=>setCustom(old=>[...old,{amount:'',due_date:''}])}>Add installment</button></div>}
 {(mode==='expense'||mode==='fee'&&['once','monthly','hearing_additional'].includes(schedule))&&<label>Due date<LocalDateInput name="due" required={mode==='fee'&&['once','monthly'].includes(schedule)}/></label>}
 {mode!=='fee'&&<label>Date<LocalDateInput name="date" defaultValue={today()} required/></label>}
 {mode==='expense'&&<label><input type="checkbox" name="billable" defaultChecked/> Billable to client</label>}
 
 {(mode==='fee'||mode==='expense')&&available>0&&<label><input type="checkbox" checked={applyCredit} onChange={e=>setApplyCredit(e.target.checked)}/> Apply available credit ({new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(available)}) to this charge if billable</label>}
 <label>{mode==='expense'?'Description':'Notes'}<textarea name="notes" required={mode==='expense'} maxLength={5000}/></label></fieldset>
 {error&&<p role="alert">{error}</p>}<footer className="payment-actions payment-dialog-footer"><button type="button" disabled={busy} onClick={()=>close()}>Cancel</button><button className="payment-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></footer></form></section></div>
}
