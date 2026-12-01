import { useEffect, useState } from 'react'
import { Wallet, ArrowDownLeft, Receipt, CreditCard, Clock3 } from 'lucide-react'
import { paymentSummary } from './paymentsApi'
import { getApiErrorMessage } from '../../lib/api'
import { Loading } from '../clients/ClientControls'

const fields=[['total','Total'],['total_fees','Legal fees'],['net_adjustments','Fee adjustments'],['allocated_paid','Paid towards fees'],['billable_expenses','Billable expenses'],['nonbillable_expenses','Non-billable expenses'],['expense_paid','Paid towards expenses'],['total_outstanding','Total outstanding'],['outstanding_fees','Outstanding fees'],['total_overdue','Total overdue'],['overdue_fees','Overdue fees'],['total_received','Total received'],['unallocated_credit','Available credit']]
const money = value => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value)

export default function PaymentSummary({clientId,caseId,revision=0,profileLayout=false,workspaceLayout=false}){
  const [result,setResult]=useState(null),[retry,setRetry]=useState(0)
  const key=JSON.stringify([clientId,caseId,revision,retry])
  useEffect(()=>{
    let active=true
    paymentSummary({clientId,caseId}).then(data=>{if(active)setResult({key,data})}).catch(e=>{if(active)setResult({key,error:getApiErrorMessage(e)})})
    return()=>{active=false}
  },[clientId,caseId,key])
  if(result?.key!==key)return <Loading/>
  if(result.error)return <p role="alert">{result.error} <button onClick={()=>setRetry(v=>v+1)}>Retry</button></p>
  const primary=["total","total_received","total_outstanding",caseId?"total_overdue":result.data.unallocated_credit!=null?"unallocated_credit":"total_overdue"]
  const card=([name,label])=>{
    const Icon=({total:Wallet,total_received:ArrowDownLeft,total_outstanding:Receipt,unallocated_credit:CreditCard,total_overdue:Clock3})[name]
    return <div className="payment-summary-item" data-metric={name} key={name}>{(profileLayout||workspaceLayout)&&Icon&&<i className={workspaceLayout?"pv-metric-icon":"vp-metric-icon"}><Icon size={19}/></i>}<span>{label}</span><strong>{money(result.data[name])}</strong></div>
  }
  const visible=fields.filter(([name])=>result.data[name]!=null)
  return <section className="payment-summary">{!profileLayout&&!workspaceLayout&&<header className="payment-heading"><div><h2>Payment summary</h2><p>Total includes received payments and outstanding charges.</p></div></header>}<div className="payment-summary-grid">{primary.flatMap(name=>visible.filter(([n])=>n===name)).map(card)}</div><details className="cm-panel payment-breakdown"><summary>Detailed financial breakdown</summary><div className="payment-summary-grid">{visible.filter(([name])=>!primary.includes(name)).map(card)}</div></details></section>
}
