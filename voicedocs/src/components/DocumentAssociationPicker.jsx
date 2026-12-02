import { useEffect, useState } from 'react'
import { get, put, notify, can } from '../features/clients/clientsApi'
import AssociationSearch from './AssociationSearch'
import { getApiErrorMessage } from '../lib/api'
import '../pages/clients.css'

export default function DocumentAssociationPicker({ user, documentId, value, change, disabled }) {
 const [allowed,setAllowed]=useState(!documentId),[ready,setReady]=useState(!documentId),[busy,setBusy]=useState(false),[error,setError]=useState(''),[hidden,setHidden]=useState(false),[dirty,setDirty]=useState(false)
 useEffect(()=>{let active=true;if(documentId)get('/documents/'+documentId+'/association').then(data=>{if(active){change({client_id:data.client_id,case_id:data.case_id});setAllowed(data.can_manage);setHidden(data.association_hidden);setReady(true)}}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[documentId,change])
 if(!can(user,'clients.view'))return null
 if(!ready)return <p>{error||'Loading document association…'}</p>
 return <section className="cm-association association-search-section" aria-label="Client and case">
 <h3>Client and case <small>(optional)</small></h3>
 {hidden&&<p role="status">Some existing association details are restricted. Changing the selection will replace them.</p>}
 <AssociationSearch path="/clients/" detailPath="/clients" label="Client" placeholder="Search name, phone or email" value={value.client_id} title={r=>[r.first_name,r.last_name].filter(Boolean).join(' ')||'Client'} subtitle={r=>[r.phone_number,r.email].filter(Boolean).join(' · ')} disabled={disabled||busy||!allowed} change={id=>{if(id===value.client_id)return;setDirty(true);change({client_id:id,case_id:null})}}/>
 {value.client_id&&can(user,'cases.view')&&<AssociationSearch key={value.client_id} path={'/clients/'+value.client_id+'/cases'} detailPath="/cases" label="Case" placeholder="Search case title or number" value={value.case_id} title={r=>r.case_title||'Case'} subtitle={r=>[r.case_number,r.case_type].filter(Boolean).join(' · ')} disabled={disabled||busy||!allowed} change={id=>{if(id===value.case_id)return;setDirty(true);change({...value,case_id:id})}}/>}
 {!value.client_id&&can(user,'cases.view')&&<p className="association-case-hint">Select a client to search their cases.</p>}
 {documentId&&allowed&&<button type="button" disabled={busy||disabled||!dirty} onClick={async()=>{setBusy(true);try{await put('/documents/'+documentId+'/association',value);setDirty(false);setHidden(false);notify('success','Document association saved')}catch(e){notify('error','Unable to save association',getApiErrorMessage(e))}finally{setBusy(false)}}}>{busy?'Saving…':'Save association'}</button>}</section>
}
