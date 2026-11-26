import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, getApiErrorMessage } from '../../lib/api'
import './notifications.css'

export default function PaymentNotifications(){
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const running=useRef(false), live=useRef(false), pageRef=useRef(1)
 const load=useCallback(async (page=1,refresh=false,mark=null)=>{
  if(running.current||!live.current)return
  running.current=true;setBusy(true);setError('')
  try{
   if(mark)await api.patch('/payments/notifications/'+(mark==='all'?'read-all':mark+'/read'))
   if(refresh)await api.post('/payments/notifications/refresh')
   const {data:result}=await api.get('/payments/notifications',{params:{page}})
   if(live.current){setData(result);pageRef.current=page}
  }catch(e){if(live.current)setError(getApiErrorMessage(e))}
  finally{running.current=false;if(live.current)setBusy(false)}
 },[])
 useEffect(()=>{
  live.current=true
  const initialTimer=window.setTimeout(()=>void load(1,true),0)
  const tick=()=>{if(document.visibilityState==='visible'&&navigator.onLine)void load(pageRef.current,true)}
  const timer=window.setInterval(tick,300000)
  window.addEventListener('online',tick)
  return()=>{live.current=false;window.clearTimeout(initialTimer);window.clearInterval(timer);window.removeEventListener('online',tick)}
 },[load])
 const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v)
 return <div className="payment-notifications"><button type="button" className="workspace-sidebar-link" aria-expanded={open} aria-label={'Payment notifications, '+(data?.unread??0)+' unread'} onClick={()=>{setOpen(v=>!v);if(!open)void load(1)}}><Bell size={18}/><span>Notifications</span>{data?.unread>0&&<strong>{data.unread>99?'99+':data.unread}</strong>}</button>{open&&<section className="payment-notification-panel" aria-label="Payment notifications"><header><strong>Payment notifications</strong><button type="button" onClick={()=>setOpen(false)}>Close</button></header><p className="payment-notification-note">Amounts reflect the time each alert was created. Open the client or case for current balances.</p><div className="payment-notification-tools"><button type="button" disabled={busy} onClick={()=>load(1,true)}>Refresh</button><button type="button" disabled={busy||!data?.unread} onClick={()=>load(1,false,'all')}>Mark all as read</button></div>{busy&&<p role="status">Loading notifications…</p>}{error&&<p role="alert">{error}</p>}{data?.items.map(x=><article key={x.id} className={x.read_at?'':'notification-unread'}><strong>{({overdue:'Overdue payment',today:'Payment due today',upcoming:'Upcoming payment'})[x.payload.stage]}</strong><p>{x.payload.title} · {money(x.payload.outstanding)}</p><small>Due {x.payload.due_date}</small><div className="payment-notification-tools"><Link to={(x.payload.case_id?'/cases/'+x.payload.case_id:'/clients/'+x.payload.client_id)} onClick={()=>setOpen(false)}>Open {x.payload.case_id?'case':'client'}</Link>{!x.read_at&&<button type="button" disabled={busy} onClick={()=>load(pageRef.current,false,x.id)}>Mark as read</button>}</div></article>)}{data&&!data.items.length&&<p>No notifications.</p>}{data&&<footer className="payment-notification-tools"><button type="button" disabled={busy||data.pagination.page<=1} onClick={()=>load(data.pagination.page-1)}>Previous</button><span>Page {data.pagination.page}</span><button type="button" disabled={busy||!data.pagination.has_next} onClick={()=>load(data.pagination.page+1)}>Next</button></footer>}</section>}</div>
}
