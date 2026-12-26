import { useMemo, useState } from 'react'
import { FileText, Minus, Plus, Maximize2, Minimize2 } from 'lucide-react'
import { Loading } from '../clients/ClientControls'
import { renderLegalPreviewNode } from '../../components/legalDocumentMarkup'

export default function CaseTemplatePreview({preview,language,disabled}){
 const [zoom,setZoom]=useState(100)
 const [expanded,setExpanded]=useState(false)
 const html=preview.status==='ready'?preview.data.content_html:null
 const content=useMemo(()=>{
   if(typeof html!=='string'||html.length>2000000)return null
   const doc=new DOMParser().parseFromString(html,'text/html')
   return Array.from(doc.body.childNodes,renderLegalPreviewNode)
 },[html])
 return <div className={`case-template-preview ${expanded?'legal-preview-expanded':''}`}>
   <header className="legal-preview-header"><h3><FileText size={18} aria-hidden="true"/> Live preview</h3>{preview.status==='ready'&&<span className="legal-auto-label">Live</span>}<button type="button" className="legal-icon-control" aria-label={expanded?'Close expanded preview':'Expand preview'} onClick={()=>setExpanded(v=>!v)}>{expanded?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button></header>
   <p>Read-only · Apply details to update the document.</p>
   {preview.status==='idle'?<p>Complete the basic case information to see the preview.</p>:preview.status==='loading'?<div className="legal-preview-stage" role="status"><Loading/><strong>{preview.preparing?'Preparing template fields…':'Preparing document preview…'}</strong><p>Your information will be retained while the document is prepared.</p></div>:preview.status==='error'?<><p role="alert">{preview.error}</p><button type="button" disabled={disabled} onClick={preview.retry}>Retry preview</button></>:!content?<p role="alert">Document preview is unavailable.</p>:<>
     <p role="status">{preview.data.ready_to_finalize?'Required information complete. Review the document before finalizing.':'Draft preview — required information is incomplete or invalid.'}</p>
     {Object.entries(preview.data.errors||{}).map(([key,message])=><p key={key} role="alert">{key}: {String(message)}</p>)}
     <div className="legal-paper-viewport"><article style={{zoom:zoom/100}} className="case-template-paper" lang={language} dir="auto" aria-label="Populated legal document">{content}</article></div><div className="legal-preview-controls"><button type="button" aria-label="Zoom out" disabled={zoom<=70} onClick={()=>setZoom(v=>v-10)}><Minus size={16}/></button><button type="button" aria-label="Reset zoom" onClick={()=>setZoom(100)}>{zoom}%</button><button type="button" aria-label="Zoom in" disabled={zoom>=130} onClick={()=>setZoom(v=>v+10)}><Plus size={16}/></button><span>A4 preview</span></div>
   </>}
 </div>
}
