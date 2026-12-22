import { useCallback, useEffect, useState } from 'react'
import { Cloud, HardDrive, LoaderCircle, RefreshCw, Unplug, ShieldCheck, ArrowUpRight, CheckCircle, AlertCircle, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import StorageConfirm from './StorageConfirm'
import { Pager } from '../features/clients/ClientControls'
import { connectGoogleDrive, disconnectGoogleDrive, fetchGoogleDriveStatus, backupPendingFiles } from '../features/recordings/recordingsApi'
import { fetchUserPreferences } from '../features/current-user/preferencesApi'
import { getApiErrorMessage } from '../lib/api'

export default function GoogleDrivePanel({modern=false}) {
  const [status, setStatus] = useState({ connected: false, google_email: null })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [backupResult, setBackupResult] = useState(null)
  const [backupBusy, setBackupBusy] = useState(false)
  const [confirm,setConfirm]=useState(false),[resultPage,setResultPage]=useState(1)

  const load = useCallback(async (fresh = false) => {
    setLoading(true)
    setError('')
    let stage = 'Google Drive status'
    try {
      const connection = await fetchGoogleDriveStatus({ fresh, verify: true })
      setStatus(connection)
      if (connection.connected && navigator.onLine) {
        stage = 'Backup preferences'
        const preferences = await fetchUserPreferences({ fresh: true })
        if (preferences.automatic_backup_enabled) {
          stage = 'Automatic backup'
          setBackupBusy(true)
          try {
            const result = await backupPendingFiles()
            setBackupResult(result)
            setResultPage(1)
          } finally {
            setBackupBusy(false)
          }
        }
      }
    } catch (requestError) {
      setError(`${stage}: ${getApiErrorMessage(requestError)}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('google_drive')) window.history.replaceState(window.history.state, '', window.location.pathname)
    Promise.resolve().then(() => load(params.has('google_drive')))
  }, [load])

  async function handleConnect() {
    setBusy('connect')
    setError('')
    try {
      const result = await connectGoogleDrive()
      window.location.assign(result.authorization_url)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
      setBusy('')
    }
  }

  async function handleManualBackup() {
    setBackupBusy(true)
    setError('')
    try {
      setBackupResult(await backupPendingFiles(true))
      setResultPage(1)
    } catch (requestError) {
      setError(`Manual backup: ${getApiErrorMessage(requestError)}`)
    } finally {
      setBackupBusy(false)
    }
  }

  async function handleDisconnect(confirmed=false) {
    if (confirmed!==true && !window.confirm('Disconnect Google Drive? Existing files will remain in your Google Drive.')) return
    setBusy('disconnect')
    try {
      await disconnectGoogleDrive()
      setStatus({ connected: false, google_email: null })
      setBackupResult(null)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setBusy('')
    }
  }

  if(modern){
    const records=backupResult?.items||[],total=records.length,pages=Math.max(1,Math.ceil(total/10)),page=Math.min(resultPage,pages)
    const controlsDisabled=loading||backupBusy||Boolean(busy)
    return <>
      <section className="fs-panel fs-connection">
        <span className="fs-drive-logo" aria-hidden="true"><svg viewBox="0 0 48 48" width="34" height="34"><path d="M17 5h12l18 31H35z" fill="#4285f4"/><path d="M17 5 1 33l6 10 23-38z" fill="#34a853"/><path d="M7 43h34l6-10H13z" fill="#fbbc04"/></svg></span>
        <div className="fs-connection-copy"><small>GOOGLE DRIVE CONNECTION</small><h2>{loading?'Checking Google Drive…':status.reauth_required?'Reconnection required':status.connected?'Google Drive connected':'Connect your Google Drive'}</h2><p>{status.connected?status.google_email:'Connect your account to back up documents and audio recordings.'}</p>{!loading&&<span className={'fs-status '+(status.connected?'fs-success':'fs-muted-status')}>{status.connected&&<CheckCircle size={14}/>} {status.reauth_required?'Reconnection required':status.connected?'Connected':'Not connected'}</span>}</div>
        <div className="fs-tools"><button className="fs-icon" type="button" onClick={()=>void load(true)} disabled={controlsDisabled} aria-label="Refresh Google Drive status">{loading?<LoaderCircle size={17} className="spin-icon"/>:<RefreshCw size={17}/>}</button>{status.connected?<button className="fs-secondary" type="button" disabled={controlsDisabled} onClick={()=>setConfirm(true)}><Unplug size={16}/> {busy==='disconnect'?'Disconnecting…':'Disconnect'}</button>:<button className="fs-primary" type="button" disabled={controlsDisabled} onClick={handleConnect}><Cloud size={16}/> {busy==='connect'?'Connecting…':status.reauth_required?'Reconnect Google Drive':'Connect Google Drive'}</button>}</div>
      </section>
      {error&&<p className="alert alert-error" role="alert">{error}</p>}
      <section className="fs-panel fs-backup">
        <header className="fs-panel-head"><div><h2>Backup management</h2><p>Documents, audio, transcripts and document versions.</p></div><button type="button" className="fs-primary" disabled={!status.connected||controlsDisabled} onClick={handleManualBackup}>{backupBusy?<LoaderCircle className="spin-icon" size={16}/>:<Upload size={16}/>} {backupBusy?'Backing up…':'Back up pending files'}</button></header>
        <div className="fs-note"><ShieldCheck size={19}/><div><strong>Automatic backup</strong><p>Controlled by your existing user preferences. Verified backups allow redundant database copies to be cleared when cleanup is enabled.</p><Link to="/profile">Manage backup preferences <ArrowUpRight size={13}/></Link></div></div>
        {backupBusy&&<p className="drive-muted" role="status">Checking pending files and backing them up to Google Drive…</p>}
        {backupResult?.canonical?.total>0&&<p className="drive-muted" role="status">Content backups: {backupResult.canonical.backed_up} of {backupResult.canonical.total} completed; {backupResult.canonical.failed} failed.</p>}
        {backupResult?.canonical?.docx_recovery?.total>0&&<p className="drive-muted" role="status">DOCX recovery: {backupResult.canonical.docx_recovery.backed_up} of {backupResult.canonical.docx_recovery.total} completed; {backupResult.canonical.docx_recovery.failed} failed.</p>}
        {backupResult&&backupResult.total>0?<div className="fs-backup-results" aria-live="polite"><header><h3>Last backup results</h3><span className={'fs-status '+(backupResult.backed_up===backupResult.total?'fs-success':'fs-warning')}>{backupResult.backed_up} of {backupResult.total} completed</span></header><progress value={backupResult.backed_up} max={backupResult.total} aria-label="Completed backups"/>{records.slice((page-1)*10,page*10).map(item=><div className="fs-backup-row" key={item.type+'-'+item.id}><div><strong>{item.type==='document'?'Document':item.type==='audio'?'Audio':String(item.type||'File').replaceAll('_',' ')}</strong><small>{String(item.id||'').slice(0,8)}</small></div><span className={'fs-status '+(item.status==='backed_up'?'fs-success':'fs-warning')}>{item.status==='backed_up'?<CheckCircle size={14}/>:<AlertCircle size={14}/>} {item.status==='backed_up'?item.progress+'% complete':'Failed · '+(item.error||'Retry later')}</span></div>)}{total>0&&<Pager profileLayout page={page} pagination={{page_size:10,total_records:total,total_pages:pages,has_next:page<pages}} recordCount={records.slice((page-1)*10,page*10).length} change={setResultPage}/>}</div>:!backupBusy&&<p className="drive-muted">{backupResult?'No additional file backup results.':'Run backup to check pending files.'}</p>}
      </section>
      {confirm&&<StorageConfirm title="Disconnect Google Drive?" message="Existing files will remain in your Google Drive. Pending backups require a new connection." confirmLabel="Disconnect" onCancel={()=>setConfirm(false)} onConfirm={()=>{setConfirm(false);void handleDisconnect(true)}}/>}
    </>
  }

  return (
    <section className="drive-panel">
      <div className="drive-panel-heading">
        <div className="drive-panel-title"><span className="drive-panel-icon"><HardDrive size={19} /></span><div><p className="card-label">GOOGLE DRIVE</p><h2>Google Drive connection</h2></div></div>
        <button className="icon-button" type="button" onClick={() => void load(true)} disabled={loading || backupBusy || Boolean(busy)} aria-label="Refresh Google Drive status" title="Refresh">{loading ? <LoaderCircle className="spin-icon" size={17} /> : <RefreshCw size={17} />}</button>
      </div>
      <div className="drive-connection-row">
        <div><strong>{status.reauth_required ? 'Reconnection required' : status.connected ? 'Google Drive connected' : 'Connect your Google Drive'}</strong><p>{status.connected ? status.google_email : 'Connect your account to back up documents and audio recordings.'}</p></div>
        {status.connected ? (
          <button className="secondary-button" type="button" onClick={handleDisconnect} disabled={Boolean(busy) || backupBusy || loading}><Unplug size={15} /> {busy === 'disconnect' ? 'Disconnecting…' : 'Disconnect'}</button>
        ) : (
          <button className="primary-button drive-connect-button" type="button" onClick={handleConnect} disabled={Boolean(busy)}><Cloud size={16} /> {busy === 'connect' ? 'Connecting…' : 'Connect Google Drive'}</button>
        )}
      </div>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {status.connected && <button className="secondary-button" type="button" disabled={backupBusy || loading || Boolean(busy)} onClick={handleManualBackup}>{backupBusy ? 'Backing up…' : 'Back up pending files'}</button>}
      {backupResult?.canonical?.total > 0 && <p className="drive-muted" role="status">Content backups: {backupResult.canonical.backed_up} of {backupResult.canonical.total} completed; {backupResult.canonical.failed} failed.</p>}
      {backupResult?.canonical?.docx_recovery?.total > 0 && <p className="drive-muted" role="status">DOCX recovery: {backupResult.canonical.docx_recovery.backed_up} of {backupResult.canonical.docx_recovery.total} completed; {backupResult.canonical.docx_recovery.failed} failed.</p>}
      {backupBusy && <p className="drive-muted">Checking pending files and backing them up to Google Drive…</p>}
      {backupResult && backupResult.total > 0 && (
        <div className="drive-backup-results" aria-live="polite">
          <strong>Backup results: {backupResult.backed_up} of {backupResult.total} files</strong>
          {backupResult.items.map((item) => (
            <div className="drive-backup-result-row" key={`${item.type}-${item.id}`}>
              <span>{item.type === 'document' ? 'Document' : 'Audio'} · {item.id.slice(0, 8)}</span>
              <span className={item.status === 'backed_up' ? 'backup-status-done' : 'backup-status-pending'}>{item.status === 'backed_up' ? `${item.progress}% complete` : `Failed · ${item.error || 'Retry later'}`}</span>
            </div>
          ))}
        </div>
      )}
      <p className="drive-muted">Audio files are available in the Audio tab. Redundant database copies are cleared only after backup verification when cleanup is enabled. Unbacked content is subject to the retention policy.</p>
    </section>
  )
}