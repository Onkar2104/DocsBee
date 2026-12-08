import ChargeForm from '../../components/forms/ChargeForm'
import RecordPaymentDialog from './RecordPaymentDialog'
import PaymentTargets from './PaymentTargets'
import PaymentHistory from './PaymentHistory'
import { useState } from 'react'
import PaymentSummary from './PaymentSummary'
import './payments.css'

export default function PaymentPanel({clientId,caseId,user,archived,profileLayout=false}){
 const admin=user?.role?.is_system_role&&user.role.name?.toLowerCase()==='admin'
 const [mode,setMode]=useState(''),[revision,refresh]=useState(0)
 const [manage,setManage]=useState(false)
 function open(value){setMode(value)}
 const actions=admin&&!archived&&<div className="payment-actions"><button className="payment-primary" onClick={()=>open('payment')}>+ Record payment</button><button onClick={()=>open('fee')}>+ Add fee</button><button onClick={()=>open('expense')}>+ Add expense</button></div>
 return <div className={'payment-panel'+(profileLayout?' vp-payments':'')}>
 {profileLayout&&<header className="vp-heading"><div><h2>{caseId?'Case finances':'Payments'}</h2><p>{caseId?'Manage fees, expenses and hearing charges.':'Manage charges, received payments and expenses.'}</p></div>{actions}</header>}
 <PaymentSummary clientId={clientId} caseId={caseId} revision={revision} profileLayout={profileLayout}/>
 {!profileLayout&&admin&&!archived&&<section className="payment-heading"><div><h2>Manage payments</h2><p>Add fees, expenses or record money received.</p></div>{actions}</section>}
 {admin&&!archived&&<><div className={profileLayout?"vp-fee-actions":undefined}><button type="button" onClick={()=>setManage(true)}>Manage fee adjustments</button></div>{manage&&<div className="cm-modal payment-modal"><section role="dialog" aria-modal="true" aria-label="Manage fee adjustments"><header className="payment-heading"><h2>Manage fee adjustments</h2><button type="button" aria-label="Close" onClick={()=>setManage(false)}>×</button></header><PaymentTargets clientId={clientId} caseId={caseId} user={user} admin revision={revision} changed={()=>refresh(v=>v+1)} fixedKind="fee" adjustmentsOnly/></section></div>}</>}<PaymentHistory profileLayout={profileLayout} key={clientId+":"+ (caseId||"client")} clientId={clientId} caseId={caseId} user={user} admin={admin} archived={archived} revision={revision} changed={()=>refresh(v=>v+1)} openPayment={()=>open("payment")} openExpense={()=>open("expense")}/>{mode==='payment'&&<RecordPaymentDialog initialCaseId={caseId||null} initialClient={{id:clientId,first_name:'Client',last_name:''}} close={()=>setMode('')} changed={()=>refresh(v=>v+1)}/>}{mode&&mode!=='payment'&&<ChargeForm key={mode} mode={mode} clientId={clientId} caseId={caseId} admin={admin} archived={archived} revision={revision} close={()=>setMode('')} changed={()=>refresh(v=>v+1)}/>}</div>
}
