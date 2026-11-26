import { useEffect, useState } from 'react'
import { get, put, notify, can } from '../features/clients/clientsApi'
import SearchPicker from './SearchPicker'
import { getApiErrorMessage } from '../lib/api'
import '../pages/clients.css'

export default function DocumentAssociationPicker({ user, documentId, value, change, disabled }) {
 const [allowed,setAllowed]=useState(!documentId),[ready,setReady]=useState(!documentId),[busy,setBusy]=useState(false),[error,setError]=useState(''),[hidden,setHidden]=useState(false),[dirty,setDirty]=useState(false)
 useEffect(()=>{let active=true;if(documentId)get('/documents/'+documentId+'/association').then(data=>{if(active){change({client_id:data.client_id,case_id:data.case_id});setAllowed(data.can_manage);setHidden(data.association_hidden);setReady(true)}}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[documentId,change])
 if(!can(user,'clients.view'))return null
 if(!ready)return <p>{error||'Loading document association…'}</p>
 return <details className="cm-association"><summary>Client and case (optional)</summary><p className="association-help">Link this document to a client or an existing case to keep your work organized.</p>{hidden&&<p role="status">Some existing association details are restricted. Changing the selection will replace them.</p>}<SearchPicker path="/clients/" label="Client" value={value.client_id} title={r=>r.first_name+' '+r.last_name} disabled={disabled||busy||!allowed} change={id=>{setDirty(true);change({client_id:id,case_id:null})}}/>{value.client_id&&can(user,'cases.view')&&<SearchPicker key={value.client_id} path={'/clients/'+value.client_id+'/cases'} label="Case" value={value.case_id} title={r=>r.case_title} disabled={disabled||busy||!allowed} change={id=>{setDirty(true);change({...value,case_id:id})}}/>}
 {documentId&&allowed&&<button type="button" disabled={busy||disabled||!dirty} onClick={async()=>{setBusy(true);try{await put('/documents/'+documentId+'/association',value);setDirty(false);setHidden(false);notify('success','Document association saved')}catch(e){notify('error','Unable to save association',getApiErrorMessage(e))}finally{setBusy(false)}}}>{busy?'Saving…':'Save association'}</button>}</details>
}
