import { useEffect, useState } from 'react'
import { fetchDefaultTemplate } from '../templates/templatesApi'
import { getApiErrorMessage } from '../../lib/api'

export function useCaseTemplate(category,caseType,language,enabled){
 const [result,setResult]=useState(null)
 const [revision,setRevision]=useState(0)
 const normalized=language.trim().toLowerCase()
 const eligible=Boolean(enabled&&category&&caseType&&normalized.length<=35&&/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/.test(normalized))
 const key=JSON.stringify([category,caseType,normalized,revision])
 useEffect(()=>{
   if(!eligible)return
   const controller=new AbortController()
   const timer=setTimeout(()=>{
     fetchDefaultTemplate(category,caseType,normalized,controller.signal)
       .then(selection=>{if(!controller.signal.aborted)setResult({key,status:'ready',selection})})
       .catch(err=>{if(!controller.signal.aborted)setResult({key,status:err.response?.status===404?'unavailable':'error',error:getApiErrorMessage(err)})})
   },250)
   return()=>{clearTimeout(timer);controller.abort()}
 },[eligible,key,category,caseType,normalized])
 const state=!eligible?{status:'idle'}:result?.key===key?result:{status:'loading'}
 return {...state,retry:()=>setRevision(v=>v+1)}
}
