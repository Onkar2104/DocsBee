import { useEffect, useState } from 'react'
import { previewCaseTemplate } from '../templates/templatesApi'
import { getApiErrorMessage } from '../../lib/api'

export function useCaseTemplatePreview(clientId,caseValues,selection,enabled,details={}){
 const [result,setResult]=useState(null)
 const [revision,setRevision]=useState(0)
 const payload=JSON.stringify({
   case_title:caseValues.case_title?.trim()||'',
   case_type:caseValues.case_type?.trim()||'',
   legal_category:caseValues.legal_category||null,
   case_number:caseValues.case_number||null,
   court_name:caseValues.court_name||null,
   description:caseValues.description||null,
   status:caseValues.status||'pending',
   filing_date:caseValues.filing_date||null,
   next_hearing_date:caseValues.next_hearing_date||null,
   template:{template_id:selection?.template?.id,version_id:selection?.version?.id,
     document_language:selection?.version?.language_code,values:details,mode:'draft'}
 })
 const eligible=Boolean(enabled&&clientId&&selection?.template?.id&&selection?.version?.id&&caseValues.case_title?.trim()&&caseValues.case_type?.trim())
 const key=JSON.stringify([clientId,payload,revision])
 useEffect(()=>{
   if(!eligible)return
   const controller=new AbortController()
   const timer=setTimeout(()=>{
     previewCaseTemplate(clientId,JSON.parse(payload),controller.signal)
       .then(data=>{if(!controller.signal.aborted)setResult({key,status:'ready',data})})
       .catch(err=>{if(!controller.signal.aborted)setResult({key,status:'error',error:getApiErrorMessage(err)})})
   },400)
   return()=>{clearTimeout(timer);controller.abort()}
 },[eligible,clientId,payload,key])
 return {...(!eligible?{status:'idle'}:result?.key===key?result:{status:'loading'}),retry:()=>setRevision(v=>v+1)}
}
