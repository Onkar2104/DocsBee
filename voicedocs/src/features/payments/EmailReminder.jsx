import { useState, useEffect } from 'react'
import { api, getApiErrorMessage } from '../../lib/api'

export default function EmailReminder({obligation}){
 const [open,setOpen]=useState(false),[info,setInfo]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmed,setConfirmed]=useState(false),[status,setStatus]=useState('')
 async function prepare(){
  setOpen(true);setBusy(true);setError('');setInfo(null);setConfirmed(false);setStatus('')
  try{
   const [consent,settings]=await Promise.all([api.get('/clients/'+obligation.client_id+'/reminder-consent'),api.get('/payments/settings')])
   setInfo({channel:consent.data.channels.find(c=>c.channel==='email'),enabled:settings.data.email_enabled})
  }catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 async function send(){
  if(busy||!confirmed||!info?.enabled||!info.channel?.granted||status)return
  setBusy(true);setError('')
  try{
   const {data}=await api.post('/payments/reminders/email',{kind:obligation.kind,obligation_id:obligation.id,recipient:info.channel.recipient})
   setStatus(data.status);setConfirmed(false)
  }catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 return <div><button type="button" disabled={busy} onClick={prepare}>Email reminder</button>{open&&<section className="cm-panel" aria-label="Email reminder"><p>Outstanding: INR {obligation.outstanding} · Due {obligation.due_date}</p>{busy&&<p role="status">Working…</p>}{error&&<p role="alert">{error}</p>}{info&&<><p>Registered email: {info.channel?.recipient||'Unavailable'}</p><p>{info.channel?.granted?'Consent recorded':'Client consent required'}</p>{!info.enabled&&<p>Organization email reminders are disabled.</p>}{info.enabled&&info.channel?.granted&&!status&&<><label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Confirm sending to this registered recipient.</label><button type="button" disabled={busy||!confirmed} onClick={send}>Send reminder</button></>}</>}{status&&<p role="status">{({accepted:'Provider accepted the message; inbox delivery is not confirmed.',pending:'Delivery pending; review history.',uncertain:'Delivery uncertain; do not assume failure.',cancelled:'Reminder cancelled because eligibility changed.'})[status]||status}</p>}<button type="button" disabled={busy} onClick={()=>setOpen(false)}>Close</button></section>}</div>
}

export function ReminderHistory({revision}){
 const [page,setPage]=useState(1),[result,setResult]=useState(null),[retry,setRetry]=useState(0)
 const key=JSON.stringify([page,revision,retry])
 useEffect(()=>{let active=true;api.get('/payments/reminders/history',{params:{page}}).then(({data})=>{if(active)setResult({key,data})}).catch(e=>{if(active)setResult({key,error:getApiErrorMessage(e)})});return()=>{active=false}},[key,page])
 if(result?.key!==key)return <p role="status">Loading reminder history…</p>
 if(result.error)return <p role="alert">{result.error} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p>
 return <section className="cm-panel"><h2>Reminder delivery history</h2><p>Accepted means the provider accepted the message, not confirmed inbox delivery.</p><div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Time</th><th>Recipient</th><th>Status</th></tr></thead><tbody>{result.data.items.map(x=><tr key={x.id}><td>{new Date(x.created_at).toLocaleString()}</td><td>{x.recipient}</td><td>{x.status}</td></tr>)}{!result.data.items.length&&<tr><td colSpan={3}>No reminder attempts.</td></tr>}</tbody></table></div><div className="cm-row"><button disabled={page===1} onClick={()=>setPage(n=>n-1)}>Previous</button><span>Page {page}</span><button disabled={!result.data.pagination.has_next} onClick={()=>setPage(n=>n+1)}>Next</button></div></section>
}
