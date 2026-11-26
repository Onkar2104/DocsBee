import { useEffect, useState } from 'react'
import { fetchLegalDocumentCatalog } from '../features/documents/documentsApi'

export default function LegalClassification({category,type}){
 const [catalog,setCatalog]=useState([])
 useEffect(()=>{let active=true;fetchLegalDocumentCatalog().then(data=>{if(active)setCatalog(data.categories||[])}).catch(()=>{});return()=>{active=false}},[])
 const group=catalog.find(c=>c.id===category)
 const label=group?.document_types?.find(t=>t.id===type)?.label||type
 return <small className="legal-classification">{[group?.label||category,label].filter(Boolean).join(' · ')||'General'}</small>
}
