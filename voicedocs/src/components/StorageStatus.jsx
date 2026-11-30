import { AlertCircle, Cloud, CloudOff, FileCode, ShieldCheck, RefreshCw } from 'lucide-react'
import './StorageStatus.css'

const definitions={
  drive:['Stored in Google Drive',Cloud],
  verified:['Backup verified',ShieldCheck],
  pending:['Backup pending',CloudOff],
  repository:['System repository',FileCode],
  legacy:['Migration pending',RefreshCw],
  expired:['Content expired',AlertCircle],
  unavailable:['Content unavailable',AlertCircle],
  unknown:['Storage status unknown',AlertCircle],
}

export function getStorageStatus(item){
  if(!item)return 'unknown'
  if(item.content_expired_at)return 'expired'
  if(item.storage_status&&definitions[item.storage_status])return item.storage_status
  if(item.backup_status==='backed_up')return 'drive'
  if(item.backup_status==='not_backed_up')return 'pending'
  return 'unknown'
}

export function storageLabel(item){return definitions[getStorageStatus(item)][0]}

export function needsBackup(item){
  return ['pending','legacy'].includes(getStorageStatus(item))
}

export default function StorageStatus({item,label,compact=false}){
  if(!item)return null
  const status=getStorageStatus(item)
  const [message,Icon]=definitions[status]
  const deadline=item.retention_expires_at?Date.parse(item.retention_expires_at):
    item.fallback_created_at?Date.parse(item.fallback_created_at)+15*86400000:NaN
  const days=Number.isFinite(deadline)?Math.max(0,Math.ceil((deadline-Date.now())/86400000)):null
  const warning=status==='pending'&&days!==null
  return <span className={'storage-status storage-status--'+status+(warning&&days<=1?' storage-status--urgent':'')} title={warning?'Retention deadline: '+new Date(deadline).toLocaleString():message}>
    <span className="storage-status-label"><Icon size={14} aria-hidden="true"/><span>{label?label+': ':''}{message}</span></span>
    {!compact&&warning&&<small>{days===0?'Retention deadline reached':days+' day'+(days===1?'':'s')+' remaining'} · {new Date(deadline).toLocaleDateString()}</small>}
  </span>
}
