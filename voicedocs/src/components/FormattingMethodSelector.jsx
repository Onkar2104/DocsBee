import { useEffect, useState } from 'react'
import { useAuth } from '../context/useAuth'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import { fetchAiProcessingPreference, updateAiProcessingPreference } from '../features/current-user/preferencesApi'

export default function FormattingMethodSelector({value,onChange,disabled=false,allowQuick=true}) {
  const {user}=useAuth()
  const admin=isOrganizationAdmin(user)
  const [loadedPolicy,setLoadedPolicy]=useState({scope:'',value:null})
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const scope=JSON.stringify([user?.account_id,user?.id])
  useEffect(()=>{
    let active=true
    fetchAiProcessingPreference().then(result=>{if(active)setLoadedPolicy({scope,value:result})}).catch(()=>{if(active)setLoadedPolicy({scope,value:{external_processing_enabled:false}})})
    return()=>{active=false}
  },[scope])
  async function setConsent(enabled){
    if(busy)return
    setBusy(true);setError('')
    try{setLoadedPolicy({scope,value:await updateAiProcessingPreference(enabled)})}
    catch(err){setError(err.response?.data?.detail||'Could not update the organization AI processing setting.')}
    finally{setBusy(false)}
  }
  const policy=loadedPolicy.scope===scope?loadedPolicy.value:null
  const aiEnabled=policy?.external_processing_enabled===true
  return <fieldset className="format-method-picker" disabled={disabled||busy}>
    <legend>Formatting method</legend>
    {allowQuick&&<label><input type="radio" name="formatting-method" value="quick" checked={value==='quick'} onChange={()=>onChange('quick')}/> Quick Format <small>Local</small></label>}
    <label title={aiEnabled?'':'External AI processing is disabled for this organization.'}><input type="radio" name="formatting-method" value="ai" checked={value==='ai'} disabled={!aiEnabled} onChange={()=>onChange('ai')}/> AI Format <small>AI-assisted</small></label>
    {!aiEnabled&&<p className="format-method-note">AI Format is disabled because this organization has not enabled external AI processing.</p>}
    {admin&&<label className="format-method-consent"><input type="checkbox" checked={aiEnabled} onChange={event=>void setConsent(event.target.checked)}/> Allow an external AI provider to process document and template content for this organization.</label>}
    {error&&<p role="alert" className="format-method-note">{error}</p>}
  </fieldset>
}
