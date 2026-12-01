import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getApiErrorMessage } from '../../lib/api'

const endpoint='/google-drive/retention-notices'
export function useRetentionNotices(){
  const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const live=useRef(false),running=useRef(false),pageRef=useRef(1)
  const load=useCallback(async(page=1,refresh=false,mark=null)=>{
    if(!live.current||running.current)return
    running.current=true;setBusy(true);setError('')
    try{
      if(mark)await api.patch(endpoint+'/'+(mark==='all'?'read-all':mark+'/read'))
      if(refresh)await api.post(endpoint+'/refresh')
      const {data:result}=await api.get(endpoint,{params:{page}})
      if(live.current){setData(result);pageRef.current=page}
    }catch(e){if(live.current)setError(getApiErrorMessage(e))}
    finally{running.current=false;if(live.current)setBusy(false)}
  },[])
  useEffect(()=>{
    live.current=true
    const initial=window.setTimeout(()=>void load(1,true),0)
    const tick=()=>{if(document.visibilityState==='visible'&&navigator.onLine)void load(pageRef.current,true)}
    const timer=window.setInterval(tick,300000)
    window.addEventListener('online',tick)
    window.addEventListener('voicedocs:backup-completed',tick)
    document.addEventListener('visibilitychange',tick)
    return()=>{live.current=false;window.clearTimeout(initial);window.clearInterval(timer);window.removeEventListener('online',tick);window.removeEventListener('voicedocs:backup-completed',tick);document.removeEventListener('visibilitychange',tick)}
  },[load])
  return {data,error,busy,load}
}
