import { useState } from 'react'
import { api, getApiErrorMessage } from '../../lib/api'

export default function ReceiptActions({transaction,disabled=false}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[receipt,setReceipt]=useState(null),[details,setDetails]=useState(null)
 async function run(mode){
  if(busy||disabled)return
  setBusy(true);setError('')
  try{
   const {data:issued}=await api.post('/payments/transactions/'+transaction.id+'/receipt')
   setReceipt(issued)
   if(mode==='view'){
    const {data}=await api.get('/payments/receipts/'+issued.id)
    setDetails(data)
   }else{
    const {data}=await api.get('/payments/receipts/'+issued.id+'/download',{responseType:'blob'})
    if(data.type!=='application/pdf')throw new Error('The server did not return a PDF.')
    const url=URL.createObjectURL(data)
    const a=document.createElement('a')
    a.href=url;a.download=issued.receipt_number+'.pdf'
    document.body.appendChild(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
   }
  }catch(e){
   let message=getApiErrorMessage(e)
   if(e.response?.data instanceof Blob){try{const body=JSON.parse(await e.response.data.text());if(typeof body.detail==='string')message=body.detail}catch{ /* retain fallback */ }}
   setError(message)
  }finally{setBusy(false)}
 }
 return <div className="cm-row"><button type="button" disabled={busy||disabled} onClick={()=>run('view')}>{busy?'Working…':transaction.reversed_at?'View existing receipt':receipt?'View receipt':'Generate / view receipt'}</button><button type="button" disabled={busy||disabled} onClick={()=>run('download')}>Download PDF</button>{error&&<p role="alert">{error}</p>}{details&&<div className="cm-panel"><h3>Receipt {details.receipt_number}</h3>{(details.reversed_at||transaction.reversed_at)&&<p role="alert">Reversed payment — not a valid payment acknowledgement.</p>}<p>{details.snapshot.organization} · {details.snapshot.client_name}</p><p>Received: INR {details.snapshot.amount} · {details.snapshot.payment_date}</p><p>Method: {details.snapshot.method}</p><p>Outstanding at issuance: INR {details.snapshot.outstanding_at_issue}</p><button type="button" onClick={()=>setDetails(null)}>Close receipt</button></div>}</div>
}
