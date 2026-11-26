import { useEffect, useState } from 'react'
import { api, getApiErrorMessage } from '../../lib/api'

const defaults=[-7,-3,0,1,7]
const describe=n=>n===0?'On the due date':Math.abs(n)+' day'+(Math.abs(n)===1?'':'s')+(n<0?' before':' after')+' the due date'
export default function ReminderSettings(){
 const [draft,setDraft]=useState(null),[saved,setSaved]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0),[offset,setOffset]=useState('')
 useEffect(()=>{let active=true;api.get('/payments/settings').then(({data})=>{if(active){setDraft(data);setSaved(data);setError('')}}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[retry])
 const change=(key,value)=>{setDraft(d=>({...d,[key]:value}));setNotice('')}
 function add(){
  const n=Number(offset)
  if(!offset.trim()||!Number.isInteger(n)||n < -365||n > 365||draft.day_offsets.includes(n)||draft.day_offsets.length>=30){setError('Enter a unique whole number from -365 to 365 (maximum 30 reminder days).');return}
  change('day_offsets',[...draft.day_offsets,n].sort((a,b)=>a-b));setOffset('');setError('')
 }
 async function save(e){
  e.preventDefault()
  if(busy||!draft.day_offsets.length)return
  setBusy(true);setError('');setNotice('')
  try{
   const {dashboard_enabled,email_enabled,whatsapp_enabled,day_offsets,send_time}=draft
   const {data}=await api.put('/payments/settings',{dashboard_enabled,email_enabled,whatsapp_enabled,day_offsets,send_time})
   setDraft(data);setSaved(data);setNotice('Reminder settings saved.')
  }catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 if(!draft)return <section className="cm-panel">{error?<p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:<p role="status">Loading reminder settings…</p>}</section>
 const dirty=JSON.stringify(draft)!==JSON.stringify(saved)
 return <section className="cm-panel"><h2>Payment reminder settings</h2><p>These settings apply to the entire organization.</p><form onSubmit={save}><fieldset disabled={busy}><legend>Reminder channels</legend><label><input type="checkbox" checked={draft.dashboard_enabled} onChange={e=>change('dashboard_enabled',e.target.checked)}/> Dashboard notifications</label><div><label><input type="checkbox" checked={draft.email_enabled} disabled={!draft.provider_ready?.email&&!draft.email_enabled} onChange={e=>change("email_enabled",e.target.checked)}/> Email reminders</label><p>{draft.provider_ready?.email?"Server configured; client consent still required.":"Email provider unavailable."}</p></div><div><label><input type="checkbox" checked={draft.whatsapp_enabled} disabled={!draft.provider_ready?.whatsapp&&!draft.whatsapp_enabled} onChange={e=>change("whatsapp_enabled",e.target.checked)}/> WhatsApp reminders</label><p>{draft.provider_ready?.whatsapp?"Server configured; client consent still required.":"WhatsApp provider unavailable."}</p></div></fieldset><fieldset disabled={busy}><legend>Reminder schedule</legend><p>Negative days are before the due date; positive days are after it.</p>{draft.day_offsets.map(n=><div className="cm-row" key={n}><span>{describe(n)}</span><button type="button" onClick={()=>change('day_offsets',draft.day_offsets.filter(x=>x!==n))}>Remove</button></div>)}<div className="cm-row"><label>Custom reminder day<input type="number" min="-365" max="365" step="1" value={offset} onChange={e=>setOffset(e.target.value)}/></label><button type="button" onClick={add}>Add day</button><button type="button" onClick={()=>change('day_offsets',[...defaults])}>Restore default schedule</button></div>{!draft.day_offsets.length&&<p role="alert">Add at least one reminder day.</p>}<label>Preferred delivery time (IST)<input type="time" required value={draft.send_time} onChange={e=>change('send_time',e.target.value)}/></label><p>Time is saved for the future background scheduler. Dashboard reminders currently refresh while VoiceDocs is open.</p></fieldset>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}<div className="cm-row"><button type="submit" disabled={busy||!dirty||!draft.day_offsets.length}>{busy?'Saving…':'Save settings'}</button><button type="button" disabled={busy||!dirty} onClick={()=>{setDraft(saved);setError('');setNotice('')}}>Discard changes</button></div></form></section>
}
