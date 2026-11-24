import { useEffect, useState } from 'react'
import { get } from './clientsApi'
import { getApiErrorMessage } from '../../lib/api'

export function useMore(path, revision=0, archived='active'){
 const key=JSON.stringify([path,revision,archived])
 const [state,setState]=useState({key:'',items:[],page:0,hasNext:false,error:'',loading:false})
 const [request,setRequest]=useState({key:'',page:1,attempt:0})
 const page=request.key===key?request.page:1
 const attempt=request.attempt
 useEffect(()=>{
  if(!path)return
  let active=true
  get(path,{page,page_size:10,archived}).then(data=>{
   if(active)setState(old=>({key,items:[...new Map([...(page>1&&old.key===key?old.items:[]),...data.items].map(item=>[item.id||item.user_id,item])).values()],page,hasNext:data.pagination.has_next,error:'',loading:false}))
  }).catch(e=>{if(active)setState(old=>({key,items:old.key===key?old.items:[],page,hasNext:false,error:getApiErrorMessage(e),loading:false}))})
  return()=>{active=false}
 },[path,key,page,archived,attempt])
 const current=state.key===key?state:{items:[],page:0,hasNext:false,error:''}
 const loading=Boolean(path)&&(state.key!==key||state.page!==page||state.loading)
 return {...current,loading,load:()=>setRequest({key,page:page+1,attempt}),retry:()=>{setState(old=>({...old,loading:true}));setRequest({key,page,attempt:attempt+1})}}
}
export function More({data}){
 return <div className="case-more">{data.error?<><p role="alert">{data.error}</p><button type="button" onClick={data.retry}>Retry</button></>:data.loading?<span role="status">Loading…</span>:data.hasNext?<button type="button" onClick={data.load}>Load more</button>:null}</div>
}
