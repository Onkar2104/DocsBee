import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getApiErrorMessage } from '../../lib/api'

export function usePaymentNotifications(enabled){
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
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
  if(!enabled)return
  live.current=true
  const initialTimer=window.setTimeout(()=>void load(1,true),0)
  const tick=()=>{if(document.visibilityState==='visible'&&navigator.onLine)void load(pageRef.current,true)}
  const timer=window.setInterval(tick,300000)
  window.addEventListener('online',tick)
  return()=>{live.current=false;window.clearTimeout(initialTimer);window.clearInterval(timer);window.removeEventListener('online',tick)}
 },[load,enabled])
 return {data,error,busy,load}
}
