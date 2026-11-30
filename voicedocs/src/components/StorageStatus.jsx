import { definitions, getStorageStatus } from './storageStatusUtils'
import { useStorageClock } from './useStorageClock'
import './StorageStatus.css'

export default function StorageStatus({item,label,compact=false}){
  const now=useStorageClock()
  if(!item)return null
  const status=getStorageStatus(item)
  const [message,Icon]=definitions[status]
  const deadline=item.retention_expires_at?Date.parse(item.retention_expires_at):
    item.fallback_created_at?Date.parse(item.fallback_created_at)+15*86400000:NaN
  const days=Number.isFinite(deadline)?Math.max(0,Math.ceil((deadline-now)/86400000)):null
  const warning=status==='pending'&&days!==null
  return <span className={'storage-status storage-status--'+status+(warning&&days<=1?' storage-status--urgent':'')} title={warning?'Retention deadline: '+new Date(deadline).toLocaleString():message}>
    <span className="storage-status-label"><Icon size={14} aria-hidden="true"/><span>{label?label+': ':''}{message}</span></span>
    {!compact&&warning&&<small>{days===0?'Retention deadline reached':days+' day'+(days===1?'':'s')+' remaining'} · {new Date(deadline).toLocaleDateString()}</small>}
  </span>
}
