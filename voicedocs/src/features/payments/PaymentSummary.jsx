import { useEffect, useState } from 'react'
import { paymentSummary } from './paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
import { Loading } from '../clients/ClientControls'

const fields=[['total_fees','Legal fees'],['net_adjustments','Fee adjustments'],['allocated_paid','Paid towards fees'],['billable_expenses','Billable expenses'],['nonbillable_expenses','Non-billable expenses'],['expense_paid','Paid towards expenses'],['total_outstanding','Total outstanding'],['outstanding_fees','Outstanding fees'],['total_overdue','Total overdue'],['overdue_fees','Overdue fees'],['total_received','Total received'],['unallocated_credit','Available credit']]
const money = value => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value)

export default function PaymentSummary({clientId,caseId,revision=0}){
  const [result,setResult]=useState(null),[retry,setRetry]=useState(0)
  const key=JSON.stringify([clientId,caseId,revision,retry])
  useEffect(()=>{
    let active=true
    paymentSummary({clientId,caseId}).then(data=>{if(active)setResult({key,data})}).catch(e=>{if(active)setResult({key,error:getApiErrorMessage(e)})})
    return()=>{active=false}
  },[clientId,caseId,key])
  if(result?.key!==key)return <Loading/>
  if(result.error)return <p role="alert">{result.error} <button onClick={()=>setRetry(v=>v+1)}>Retry</button></p>
  return <section className="cm-panel"><h2>Payment summary</h2><div className="payment-summary-grid">{fields.filter(([name])=>result.data[name]!=null).map(([name,label])=><div className="payment-summary-item" key={name}><span>{label}</span><strong>{money(result.data[name])}</strong></div>)}</div></section>
}
