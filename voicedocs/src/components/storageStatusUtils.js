import { AlertCircle, Cloud, CloudOff, FileCode, ShieldCheck, RefreshCw } from 'lucide-react'

export const definitions={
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

