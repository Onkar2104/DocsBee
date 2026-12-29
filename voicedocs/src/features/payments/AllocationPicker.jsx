import { fieldErrorProps } from '../../lib/formValidation'
import AmountInput from '../../components/inputs/AmountInput'
import { useEffect, useState } from 'react'
import { paymentTargets } from './paymentsApi'
import { getApiErrorMessage } from '../../lib/api'

import { toPaise } from './paymentUtils'
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100)
export default function AllocationPicker({clientId,caseId,amount,allocations,onChange,errors={}}){
 const [kind,setKind]=useState('fee'),[page,setPage]=useState(1),[result,setResult]=useState(null)
 const key=JSON.stringify([clientId,caseId,kind,page])
 useEffect(()=>{let live=true;paymentTargets({clientId,caseId,kind,page}).then(data=>{if(live)setResult({key,data})}).catch(e=>{if(live)setResult({key,error:getApiErrorMessage(e)})});return()=>{live=false}},[clientId,caseId,kind,page,key])
 const total=allocations.reduce((n,x)=>n+toPaise(x.amount),0)
 const available=toPaise(amount)-total
 const data=result?.key===key?result.data:null
 return <section className="payment-allocation"><h3>Allocate payment (optional)</h3><p>{caseId?'Select obligations from the selected case.':'Select obligations from any case of this client.'} Unallocated funds remain client credit.</p>
 <div className="cm-row"><button type="button" onClick={()=>{setKind('fee');setPage(1)}} aria-pressed={kind==='fee'}>Fees</button><button type="button" onClick={()=>{setKind('expense');setPage(1)}} aria-pressed={kind==='expense'}>Expenses</button></div>
 {result?.key!==key?<p role="status">Loading obligations…</p>:result.error?<p role="alert">{result.error}</p>:<><div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Obligation</th><th>Scope</th><th>Outstanding</th><th>Select</th></tr></thead><tbody>{data.items.map(row=><tr key={row.id}><td>{row.title}</td><td>{row.case_id?'Case '+row.case_id:'Client'}</td><td>{money(toPaise(row.outstanding))}</td><td><button type="button" disabled={allocations.length>=100||toPaise(row.outstanding)<=0||allocations.some(x=>x.id===row.id&&x.kind===kind)} onClick={()=>onChange([...allocations,{...row,kind,amount:''}])}>Add</button></td></tr>)}</tbody></table></div>{!data.items.length&&<p>No obligations found.</p>}<div className="cm-row"><button type="button" disabled={page===1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page}</span><button type="button" disabled={!data.pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div></>}
 {allocations.map((x,i)=><div className="cm-row" key={x.kind+':'+x.id}><label>{x.title} ({x.case_id?'Case '+x.case_id:'Client'})<AmountInput {...fieldErrorProps("allocations."+i+".amount",errors)} data-validation-field={"allocations."+i+".amount"} aria-label={'Allocation for '+x.title} min="0.01" max={x.outstanding} step="0.01" required value={x.amount} onChange={e=>onChange(allocations.map((a,j)=>j===i?{...a,amount:e.target.value}:a))}/>
 {errors['allocations.'+i+'.amount']&&<small role="alert" className="validation-field-error" id={'validation-allocations.'+i+'.amount'}>{errors['allocations.'+i+'.amount']}</small>}</label><button type="button" onClick={()=>onChange(allocations.filter((_,j)=>j!==i))}>Remove</button></div>)}
 <div className="payment-allocation-totals"><div><span>Allocated</span><strong>{money(total)}</strong></div><div><span>Remaining credit</span><strong>{money(available)}</strong></div></div>{(errors.allocations||available<0)&&<p role="alert" className="validation-field-error">{errors.allocations||'Allocations exceed payment amount.'}</p>}</section>
}
