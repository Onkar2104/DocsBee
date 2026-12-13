import { useEffect, useState } from 'react'
import { previewCaseTemplate, prepareCaseTemplate } from '../templates/templatesApi'
import { getApiErrorMessage } from '../../lib/api'

export function useCaseTemplatePreview(clientId,caseValues,selection,enabled,details={}){
 const [result,setResult]=useState(null)
 const [revision,setRevision]=useState(0)
 const [preparation,setPreparation]=useState(null)
 const [detectionMethod,setDetectionMethod]=useState('local')
 const [prepareRevision,setPrepareRevision]=useState(0)
 const preparationPayload=JSON.stringify({case_title:'Template preparation',case_type:caseValues.case_type?.trim()||'',legal_category:caseValues.legal_category||null,template:{template_id:selection?.template?.id,version_id:selection?.version?.id,document_language:selection?.version?.language_code}})
 const prepareEligible=Boolean(enabled&&clientId&&selection?.template?.id&&selection?.version?.id&&caseValues.case_type?.trim())
 const prepareKey=JSON.stringify([clientId,preparationPayload,prepareRevision,detectionMethod])
 useEffect(()=>{
   if(!prepareEligible)return
   const controller=new AbortController()
   prepareCaseTemplate(clientId,JSON.parse(preparationPayload),controller.signal,detectionMethod)
     .then(data=>{if(!controller.signal.aborted)setPreparation({key:prepareKey,status:'ready',data})})
     .catch(err=>{if(!controller.signal.aborted)setPreparation({key:prepareKey,status:'error',error:getApiErrorMessage(err)})})
   return()=>controller.abort()
 },[prepareEligible,clientId,preparationPayload,prepareKey,detectionMethod])
 const preparationReady=prepareEligible&&preparation?.key===prepareKey&&preparation.status==='ready'
 const prepared=preparationReady&&preparation.data?.requires_review===false&&['ready','completed'].includes(preparation.data?.status)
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
 const eligible=Boolean(prepared&&enabled&&clientId&&selection?.template?.id&&selection?.version?.id&&caseValues.case_title?.trim()&&caseValues.case_type?.trim())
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
 const fieldDetection=prepareEligible&&preparation?.data&&preparation.data.template_id===selection?.template?.id&&preparation.data.version_id===selection?.version?.id?preparation.data:null
 if(preparationReady&&preparation.data?.status==='review_required')return {status:'review_required',fieldDetection,detectionMethod,setDetectionMethod,retryPreparation:()=>setPrepareRevision(v=>v+1)}
 if(prepareEligible&&!prepared)return preparation?.key===prepareKey&&preparation.status==='error'?{status:'error',error:preparation.error,fieldDetection,detectionMethod,setDetectionMethod,retry:()=>setPrepareRevision(v=>v+1)}:{status:'loading',preparing:true,fieldDetection,detectionMethod,setDetectionMethod,retryPreparation:()=>setPrepareRevision(v=>v+1)}
 return {...(!eligible?{status:'idle'}:result?.key===key?result:{status:'loading'}),fieldDetection,detectionMethod,setDetectionMethod,retry:()=>setRevision(v=>v+1),retryPreparation:()=>setPrepareRevision(v=>v+1)}
}
