import { useEffect, useState } from 'react'
import { Mail, MessageCircle, ChevronDown } from 'lucide-react'
import { api, getApiErrorMessage } from '../../lib/api'
import { Pager, Loading } from '../clients/ClientControls'

const channelName=channel=>channel==='email'?'Email':'WhatsApp'
export default function ReminderConsent({clientId,archived}){
 const [data,setData]=useState(null),[history,setHistory]=useState(null),[page,setPage]=useState(1),[revision,refresh]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState(true),[saveError,setSaveError]=useState('')
 const base='/clients/'+clientId+'/reminder-consent'
 const key=JSON.stringify([base,revision,page])
 const [loaded,setLoaded]=useState('')
 const loading=loaded!==key
 useEffect(()=>{
  let active=true
  Promise.all([api.get(base),api.get(base+'/history',{params:{page,page_size:10}})]).then(([a,b])=>{
    if(active){setData(a.data);setHistory(b.data);setError('')}
  }).catch(e=>{if(active)setError(getApiErrorMessage(e))}).finally(()=>{if(active)setLoaded(key)})
  return()=>{active=false}
 },[base,page,revision,key])
 async function open(c,granted){
  if(busy||loading||error||c.channel!=='email'||(granted&&(archived||!c.recipient)))return
  setBusy(true);setSaveError('')
  try{await api.put(base,{channel:c.channel,granted,recipient:c.recipient,evidence:'Administrator '+(granted?'enabled':'disabled')+' email reminders; client consent not collected.'});setPage(1);refresh(n=>n+1)}catch(e){setSaveError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 return <section className="vp-section payment-consent vp-consent">
  <header className="vp-heading"><div><h2>Reminder preferences</h2><p>Manage this client's payment reminder channels.</p></div></header>
  {error&&<p role="alert">{error} <button type="button" disabled={busy} onClick={()=>refresh(n=>n+1)}>Refresh</button></p>}
  {!data&&loading?<Loading/>:null}
  {data&&<div className="vp-records">{data.channels.map(c=>{
    const Icon=c.channel==='email'?Mail:MessageCircle
    return <article className="vp-switch-row" key={c.channel}><span className="vp-record-icon"><Icon size={19}/></span>
      <div className="vp-channel"><h3>{channelName(c.channel)} reminders</h3><p>{c.recipient||'No valid contact'}</p><small>{c.channel==='whatsapp'?'Coming soon':c.granted?'Enabled':'Disabled'}</small>{c.contact_changed&&<p role="status">Contact changed. Review the reminder preference.</p>}{c.recorded_at&&<small>Last recorded: {new Date(c.recorded_at).toLocaleString('en-IN')}</small>}</div>
      {c.granted?<span className="vp-switch-text">On</span>:<button type="button" className="vp-switch-text vp-off-label" title="Keep reminders off" aria-label={'Confirm '+channelName(c.channel)+' reminders off'} disabled={c.channel==='whatsapp'||busy||loading||Boolean(error)} onClick={()=>open(c,false)}>Off</button>}
      <button type="button" className="vp-switch" role="switch" aria-label={channelName(c.channel)+' reminders'} aria-checked={Boolean(c.granted)} disabled={c.channel==='whatsapp'||busy||loading||Boolean(error)||(!c.granted&&(archived||!c.recipient))} onClick={()=>open(c,!c.granted)}><span/></button>
    </article>
  })}</div>}
  {saveError&&<p role="alert">{saveError}</p>}
  <p className="vp-note">Email reminders can be enabled or disabled by an administrator. Enabling does not send a reminder immediately or verify contact ownership. WhatsApp reminders are not available yet.</p>
  <header className="vp-heading vp-history-heading"><h2>Reminder preference history</h2><button type="button" className="vp-history-toggle" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Hide history':'Show history'} <ChevronDown size={16}/></button></header>
  {expanded&&(loading?<Loading/>:!error&&history?<><div className="vp-records">{history.items.map(x=><article className="vp-consent-history" key={x.id}><div className="vp-heading"><strong>{channelName(x.channel)} reminders</strong><span className={'vp-status '+(x.granted?'vp-green':'vp-gray')}>{x.granted?'Enabled':'Disabled'}</span></div><small>{x.recipient||'No contact'} · {new Date(x.created_at).toLocaleString('en-IN')}</small><p>{x.evidence}</p><small>Recorded by administrator: {x.actor_id}</small></article>)}{!history.items.length&&<p className="vp-empty">No consent records.</p>}</div><Pager profileLayout recordCount={history.items.length} disabled={busy} page={page} pagination={history.pagination} change={v=>{if(!busy)setPage(v)}}/></>:null)}

 </section>
}
