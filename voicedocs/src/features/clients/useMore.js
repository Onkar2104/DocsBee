import { useEffect, useState } from 'react'
import { get } from './clientsApi'
import { getApiErrorMessage } from '../../lib/api'

export function useMore(path, revision=0, archived='active', search=''){
 const key=JSON.stringify([path,revision,archived,search])
 const [state,setState]=useState({key:'',items:[],page:0,hasNext:false,error:'',loading:false})
 const [request,setRequest]=useState({key:'',page:1,attempt:0})
 const page=request.key===key?request.page:1
 const attempt=request.attempt
 useEffect(()=>{
  if(!path)return
  let active=true
  const controller=new AbortController()
  const run=()=>get(path,{page,page_size:10,archived,search},search?{signal:controller.signal}:undefined).then(data=>{
   if(active)setState(old=>({key,items:[...new Map([...(page>1&&old.key===key?old.items:[]),...data.items].map(item=>[item.id||item.user_id,item])).values()],page,hasNext:data.pagination.has_next,error:'',loading:false}))
  }).catch(e=>{if(active)setState(old=>({key,items:old.key===key?old.items:[],page,hasNext:false,error:getApiErrorMessage(e),loading:false}))})
  const timer=search&&page===1?window.setTimeout(run,250):null
  if(timer===null)run()
  return()=>{active=false;controller.abort();if(timer!==null)window.clearTimeout(timer)}
 },[path,key,page,archived,attempt,search])
 const current=state.key===key?state:{items:[],page:0,hasNext:false,error:''}
 const loading=Boolean(path)&&(state.key!==key||state.page!==page||state.loading)
 return {...current,loading,load:()=>setRequest({key,page:page+1,attempt}),retry:()=>{setState(old=>({...old,loading:true}));setRequest({key,page,attempt:attempt+1})}}
}
