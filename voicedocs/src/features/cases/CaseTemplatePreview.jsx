import { createElement, useMemo } from 'react'
import { Loading } from '../clients/ClientControls'

const allowed=new Set(['h1','h2','h3','p','strong','em','ol','ul','li','br','u','s','blockquote'])
function renderNode(node,key){
 if(node.nodeType===3)return node.textContent.split(/(\[(?:Required|Not provided): [^\]\n]+\])/g).map((part,i)=>part.startsWith('[Required: ')?createElement('mark',{key:i,className:'legal-placeholder-required'},part):part.startsWith('[Not provided: ')?createElement('span',{key:i,className:'legal-placeholder-optional'},part):part)
 if(node.nodeType!==1)return null
 const tag=node.localName
 if(!allowed.has(tag)||node.namespaceURI!=='http://www.w3.org/1999/xhtml')return null
 const align=node.style?.textAlign
 const props={key,...(['left','right','center','justify'].includes(align)?{style:{textAlign:align}}:{}),...(tag==='ol'&&/^[1-9][0-9]{0,5}$/.test(node.getAttribute('start')||'')?{start:Number(node.getAttribute('start'))}:{})}
 return createElement(tag,props,...Array.from(node.childNodes,(child,i)=>renderNode(child,i)))
}
export default function CaseTemplatePreview({preview,language,disabled}){
 const html=preview.status==='ready'?preview.data.content_html:null
 const content=useMemo(()=>{
   if(typeof html!=='string'||html.length>2000000)return null
   const doc=new DOMParser().parseFromString(html,'text/html')
   return Array.from(doc.body.childNodes,(node,i)=>renderNode(node,i))
 },[html])
 return <div className="case-template-preview">
   <h3>Live document preview</h3>
   <p>Read-only · A4-style preview. Apply details to update the document.</p>
   {preview.status==='idle'?<p>Complete the basic case information to see the preview.</p>:preview.status==='loading'?<div className="legal-preview-stage" role="status"><Loading/><strong>{preview.preparing?'Preparing template fields…':'Preparing document preview…'}</strong><p>Your information will be retained while the document is prepared.</p></div>:preview.status==='error'?<><p role="alert">{preview.error}</p><button type="button" disabled={disabled} onClick={preview.retry}>Retry preview</button></>:!content?<p role="alert">Document preview is unavailable.</p>:<>
     <p role="status">{preview.data.ready_to_finalize?'Required information complete. Review the document before finalizing.':'Draft preview — required information is incomplete or invalid.'}</p>
     {Object.entries(preview.data.errors||{}).map(([key,message])=><p key={key} role="alert">{key}: {String(message)}</p>)}
     <article className="case-template-paper" lang={language} dir="auto" aria-label="Populated legal document">{content}</article>
   </>}
 </div>
}
