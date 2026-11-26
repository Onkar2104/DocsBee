import { useState } from 'react'
import { CalendarDays, Wallet, Plus, X } from 'lucide-react'
import { toPaise } from './AllocationPicker'
import './payments.css'

const schedules={
 once:['One-time payment','A single payment due on a chosen date.'],
 monthly:['Monthly installments','Fixed monthly payments, with the last installment adjusted to the remaining balance.'],
 custom:['Custom installments','Choose the amount and due date of each installment.'],
 flexible:['Flexible payment','Receive payments without a fixed installment schedule.'],
 hearing_fixed:['Per hearing (fixed total)','Charge for completed billable hearings up to the agreed total.'],
 hearing_additional:['Per hearing (additional)','Charge a base fee plus additional fees for completed billable hearings.'],
 completion:['Case completion','The agreed fee becomes due when case completion fees are confirmed.']
}
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100)
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})
export function initialPaymentPayload(form){
 const f=new FormData(form),v=k=>String(f.get('initial_'+k)||'').trim()
 if(!f.has('initial_enabled'))return {}
 const schedule=v('schedule')
 return {payment_details:{fee:{title:v('title'),agreed_amount:v('amount'),payment_schedule:schedule,first_due_date:v('due')||null,installment_amount:v('installment')||null,custom_installments:schedule==='custom'?f.getAll('initial_custom_amount').map((amount,i)=>({amount,due_date:f.getAll('initial_custom_date')[i]})):[],notes:v('notes')||null},advance:f.has('initial_advance')?{amount:v('advance_amount'),payment_method:v('method'),payment_date:v('date'),transaction_reference:v('reference')||null,idempotency_key:v('key')}:null}}
}

export default function InitialPaymentFields({caseLevel=false,disabled=false}){
 const [enabled,setEnabled]=useState(false),[advance,setAdvance]=useState(false),[schedule,setSchedule]=useState('once'),[amount,setAmount]=useState(''),[received,setReceived]=useState(''),[installment,setInstallment]=useState(''),[rows,setRows]=useState([{id:0,amount:'',date:''}]),[next,setNext]=useState(1),[key]=useState(()=>crypto.randomUUID())
 const total=toPaise(amount),paid=advance?toPaise(received):0,unit=toPaise(installment)
 const customTotal=rows.reduce((sum,row)=>sum+toPaise(row.amount),0)
 const monthlyCount=unit>0?Math.ceil(total/unit):0
 const changeRow=(id,field,value)=>setRows(old=>old.map(row=>row.id===id?{...row,[field]:value}:row))
 const hasUnit=['monthly','hearing_fixed','hearing_additional'].includes(schedule)
 return <fieldset disabled={disabled} className="payment-initial"><legend>Payment details <span>(optional)</span></legend>
 <label className="payment-initial-switch"><span className="payment-initial-icon"><Wallet size={20}/></span><span className="payment-initial-switch-copy"><strong>Configure legal fees</strong><small>Add fees now or manage payments later.</small></span><input className="payment-toggle" type="checkbox" name="initial_enabled" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/></label>
 {enabled&&<>
 <section className="payment-initial-section"><header><h3>Fee agreement</h3><p>Set the agreed fees and payment arrangement.</p></header><div className="payment-initial-grid">
 <label className="payment-initial-full">Fee title<input name="initial_title" required maxLength={255} defaultValue="Legal fees"/></label>
 <label>{schedule==='hearing_additional'?'Base fee (₹)':'Total agreed fees (₹)'}<input name="initial_amount" type="number" min="0" max="999999999999.99" step="0.01" required value={amount} placeholder="0.00" onChange={e=>setAmount(e.target.value)}/></label>
 <label>Payment schedule<select name="initial_schedule" value={schedule} onChange={e=>setSchedule(e.target.value)}>{Object.entries(schedules).filter(([k])=>caseLevel||!['hearing_fixed','hearing_additional','completion'].includes(k)).map(([k,[label]])=><option key={k} value={k}>{label}</option>)}</select></label>
 <p className="payment-initial-help payment-initial-full">{schedules[schedule][1]}</p>
 {hasUnit&&<label>{schedule==='monthly'?'Monthly installment (₹)':'Fee per billable hearing (₹)'}<input name="initial_installment" type="number" min="0.01" max="999999999999.99" step="0.01" required value={installment} onChange={e=>setInstallment(e.target.value)}/></label>}
 {['once','monthly','hearing_additional'].includes(schedule)&&<label>{schedule==='monthly'?'First installment due date':schedule==='hearing_additional'?'Base fee due date (optional)':'Due date'}<input name="initial_due" type="date" required={schedule!=='hearing_additional'}/></label>}
 {schedule==='monthly'&&monthlyCount>0&&<p className="payment-initial-help payment-initial-full" role={monthlyCount>600?'alert':undefined}>{monthlyCount>600?'Maximum 600 monthly installments allowed.':monthlyCount+' installment'+(monthlyCount===1?'':'s')+' · Final installment '+money(total-unit*(monthlyCount-1))}</p>}
 </div>
 {schedule==='custom'&&<div className="payment-custom-installments"><header><h4>Installment schedule</h4><small>{rows.length} installment{rows.length===1?'':'s'}</small></header>{rows.map((row,i)=><div className="payment-custom-row" key={row.id}><span className="payment-installment-number">{i+1}</span><label>Amount (₹)<input name="initial_custom_amount" type="number" min="0.01" max="999999999999.99" step="0.01" required value={row.amount} onChange={e=>changeRow(row.id,'amount',e.target.value)}/></label><label>Due date<input name="initial_custom_date" type="date" required value={row.date} onChange={e=>changeRow(row.id,'date',e.target.value)}/></label><button type="button" aria-label={'Remove installment '+(i+1)} disabled={rows.length===1} onClick={()=>setRows(old=>old.filter(x=>x.id!==row.id))}><X size={16}/></button></div>)}<button type="button" disabled={rows.length>=600} onClick={()=>{setRows(old=>[...old,{id:next,amount:'',date:''}]);setNext(n=>n+1)}}><Plus size={15}/> Add installment</button><div className="payment-initial-help" role={customTotal!==total?'status':undefined}>Scheduled: <strong>{money(customTotal)}</strong> · {customTotal===total?'Matches agreed fees':customTotal<total?money(total-customTotal)+' remaining to schedule':money(customTotal-total)+' exceeds agreed fees'}</div></div>}
 <label>Notes (optional)<textarea name="initial_notes" maxLength={5000} placeholder="Additional details about the fee agreement"/></label></section>
 <section className="payment-initial-section"><label className="payment-initial-switch"><span className="payment-initial-icon"><CalendarDays size={20}/></span><span className="payment-initial-switch-copy"><strong>Record an initial payment</strong><small>Record money already received from the client.</small></span><input name="initial_advance" className="payment-toggle" type="checkbox" checked={advance} onChange={e=>setAdvance(e.target.checked)}/></label>
 {advance&&<div className="payment-initial-grid"><input type="hidden" name="initial_key" value={key}/><label>Amount received (₹)<input name="initial_advance_amount" type="number" min="0.01" max="999999999999.99" step="0.01" required value={received} onChange={e=>setReceived(e.target.value)}/></label><label>Payment date<input name="initial_date" type="date" defaultValue={today()} max={today()} required/></label><label>Payment method<select name="initial_method">{[['cash','Cash'],['upi','UPI'],['bank','Bank transfer'],['cheque','Cheque'],['card','Card'],['other','Other']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Reference (optional)<input name="initial_reference" maxLength={255}/></label></div>}</section>
 <section className="payment-initial-preview" aria-label="Estimated payment summary"><h3>Payment summary</h3><div className="payment-initial-totals">{[[schedule==='hearing_additional'?'Base fee':'Agreed fees',total,''],['Initial payment',paid,'payment-positive'],['Estimated outstanding',Math.max(0,total-paid),'payment-unpaid'],['Available credit',Math.max(0,paid-total),'']].map(([label,value,cls])=><div key={label}><span>{label}</span><strong className={cls}>{money(value)}</strong></div>)}</div>{total>0&&<div className="payment-progress" role="progressbar" aria-label="Estimated fee coverage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100,paid/total*100))}><div style={{width:Math.min(100,paid/total*100)+'%'}}/></div>}<p className="payment-muted">{schedule==='hearing_additional'?'Estimate excludes future hearing charges. ':['hearing_fixed','completion'].includes(schedule)?'This is an estimate against agreed fees, not the currently due amount. ':''}Final amounts are verified when the record is saved.</p></section>
 </>}
 </fieldset>
}
