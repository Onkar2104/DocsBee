import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioLines, Download, LoaderCircle, Play, RefreshCw, Square, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LayoutGrid, List, Search, Copy, ShieldCheck, Mic } from 'lucide-react'
import ClientsWorkspace from '../features/clients/ClientsWorkspace'
import { Pager } from '../features/clients/ClientControls'
import StorageConfirm from '../components/StorageConfirm'
import './storageRedesign.css'
import StorageStatus from '../components/StorageStatus'
import { getStorageStatus, needsBackup } from '../components/storageStatusUtils'
import { getApiErrorMessage } from '../lib/api'
import { backupRecording, backupRecordingTranscript, deleteRecording, fetchRecordingContent, fetchRecordingTranscript, fetchRecordings } from '../features/recordings/recordingsApi'

const emptyPagination = { page: 1, page_size: 10, total_records: 0, total_pages: 0, has_next: false, has_previous: false }

function formatBytes(value) {
  if (!value) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  return `${(value / (1024 ** index)).toFixed(index ? 1 : 0)} ${units[index]}`
}

function RecordingTranscript({ item }) {
  const [open, setOpen] = useState(false)
  const [remote, setRemote] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(null)
  const [copyNotice,setCopyNotice]=useState('')
  async function copyTranscript(){try{await navigator.clipboard.writeText(local?item.transcript:remote);setCopyNotice('Transcript copied.')}catch{setCopyNotice('Unable to copy. Select and copy the text manually.')}}
  const local = typeof item.transcript === 'string'
  const available = !item.transcript_expired_at && (item.transcript_available ?? (local || item.transcript_backup_status === 'backed_up'))

  useEffect(() => () => {
    request.current?.abort()
    request.current = null
  }, [])

  async function toggle() {
    if (open) {
      request.current?.abort()
      request.current = null
      setLoading(false)
      setOpen(false)
      setRemote(null)
      setError('')
      return
    }
    setOpen(true)
    if (local) return
    await retrieve()
  }

  async function retrieve() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    try {
      const result = await fetchRecordingTranscript(item.id, controller.signal)
      if (!controller.signal.aborted) {
        if (typeof result.transcript !== 'string') throw new Error('No transcript content is available.')
        setRemote(result.transcript)
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err.isAxiosError ? getApiErrorMessage(err) : err.message)
    } finally {
      if (request.current === controller) {
        request.current = null
        setLoading(false)
      }
    }
  }

  if (!available) return null
  return (
    <div className="fs-transcript">
      <button type="button" className="secondary-button" aria-expanded={open} onClick={() => void toggle()}>{open ? 'Hide transcript' : 'View transcript'}</button>
      {open && <>
        {loading && <p role="status">Loading transcript…</p>}
        {error && <div><p role="alert">{error}</p><button type="button" className="secondary-button" onClick={() => void retrieve()}>Retry transcript</button></div>}
        {!loading && !error && <div className="fs-transcript-body"><strong>Transcript preview</strong><p>{(local ? item.transcript : remote) || 'No transcript text.'}</p>{(local?item.transcript:remote)&&<button type="button" className="fs-text-button" onClick={()=>void copyTranscript()}><Copy size={14}/> Copy transcript</button>}{copyNotice&&<small role="status">{copyNotice}</small>}</div>}
      </>}
    </div>
  )
}

export default function AudioPage() {
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(emptyPagination)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [playing, setPlaying] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [layout,setLayout]=useState(()=>{try{return localStorage.getItem('voicedocs_audio_view')==='grid'?'grid':'list'}catch{return 'list'}})
  const [query,setQuery]=useState(''),[filter,setFilter]=useState(''),[confirm,setConfirm]=useState(null)
  function changeLayout(value){setLayout(value);try{localStorage.setItem('voicedocs_audio_view',value)}catch{/* storage unavailable */}}
  const live = useRef(false)
  const requestVersion = useRef(0)
  const action = useRef(null)
  const playback = useRef(null)

  const stopPlayback = useCallback(() => {
    const current = playback.current
    playback.current = null
    if (current) {
      current.audio.onended = null
      current.audio.onerror = null
      current.audio.pause()
      current.audio.removeAttribute('src')
      current.audio.load()
      URL.revokeObjectURL(current.url)
    }
    if (live.current) setPlaying('')
  }, [])

  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
      requestVersion.current += 1
      action.current?.abort()
      action.current = null
      stopPlayback()
    }
  }, [stopPlayback])

  const load = useCallback(async (background = false) => {
    if (!live.current) return
    const version = ++requestVersion.current
    if (!background) {
      setLoading(true)
      setError('')
    }
    try {
      const result = await fetchRecordings(page, 10)
      if (!live.current || requestVersion.current !== version) return
      const next = result?.pagination || emptyPagination
      if (page > Math.max(1, next.total_pages)) {
        setPage(Math.max(1, next.total_pages))
        return
      }
      setItems(Array.isArray(result?.items) ? result.items : [])
      setPagination(next)
    } catch (requestError) {
      if (live.current && requestVersion.current === version) setError(getApiErrorMessage(requestError))
    } finally {
      if (live.current && requestVersion.current === version) setLoading(false)
    }
  }, [page])

  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => { if (!cancelled) return load() })
    const refresh = () => { if (!action.current) void load(true) }
    window.addEventListener('voicedocs:backup-completed', refresh)
    window.addEventListener('online', refresh)
    return () => {
      cancelled = true
      requestVersion.current += 1
      window.removeEventListener('voicedocs:backup-completed', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [load])

  async function runAction(item, task) {
    if (action.current) return
    const controller = new AbortController()
    action.current = controller
    setBusy(item.id)
    setError('')
    setNotice('')
    try {
      await task(controller.signal)
    } catch (requestError) {
      if (live.current && !controller.signal.aborted) {
        setError(requestError.response || requestError.isAxiosError
          ? getApiErrorMessage(requestError)
          : requestError.message || 'Could not complete the recording action.')
      }
    } finally {
      if (action.current === controller) {
        action.current = null
        if (live.current) setBusy('')
      }
    }
  }

  function download(item) {
    return runAction(item, async (signal) => {
      const blob = await fetchRecordingContent(item.id, signal)
      if (signal.aborted) return
      if (!(blob instanceof Blob) || !blob.size) throw new Error('The recording file is empty.')
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = item.file_name || 'recording'
      document.body.appendChild(anchor)
      try { anchor.click() }
      finally {
        anchor.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
      }
    })
  }

  function play(item) {
    if (playing === item.id) { stopPlayback(); return }
    return runAction(item, async (signal) => {
      stopPlayback()
      const blob = await fetchRecordingContent(item.id, signal)
      if (signal.aborted) return
      if (!(blob instanceof Blob) || !blob.size) throw new Error('The recording file is empty.')
      const url = URL.createObjectURL(blob)
      const audio = new Audio()
      const current = { audio, url }
      playback.current = current
      const release = () => { if (playback.current === current) stopPlayback() }
      audio.onended = release
      audio.onerror = () => {
        if (playback.current !== current) return
        release()
        if (live.current) setError('The recording could not be played. Try downloading it instead.')
      }
      try {
        audio.src = url
        await audio.play()
        if (!signal.aborted && playback.current === current && live.current) setPlaying(item.id)
      } catch (error) {
        release()
        throw error
      }
    })
  }

  function backup(item, transcript = false) {
    return runAction(item, async (signal) => {
      const result = transcript ? await backupRecordingTranscript(item.id) : await backupRecording(item.id)
      if (signal.aborted) return
      await load(true)
      if (signal.aborted) return
      if (transcript) {
        setNotice(result.transcript_backup_status === 'backed_up' ? 'Transcript backed up.' : 'No pending transcript backup was completed.')
      } else {
        setNotice(result.transcript_backup_status === 'not_backed_up'
          ? 'Audio backed up. Transcript backup is still pending; retry it separately.'
          : result.message || 'Recording backed up.')
      }
    })
  }

  function remove(item) {
    return runAction(item, async (signal) => {
      if (playing === item.id) stopPlayback()
      await deleteRecording(item.id)
      if (signal.aborted) return
      if (items.length === 1 && page > 1) setPage(current => current - 1)
      else await load(true)
    })
  }

  function changePage(next) {
    stopPlayback()
    setPage(next)
    setQuery('')
    setFilter('')
  }

  const visible=items.filter(item=>String(item.file_name||'').toLowerCase().includes(query.trim().toLowerCase())&&(!filter||getStorageStatus(item)===filter))
  return (
    <ClientsWorkspace title="Audio" contentClassName="fs-workspace">
      <header className="fs-heading"><div><h1>Audio library</h1><p>Manage recordings, transcripts and audio backups.</p></div><button className="fs-icon" type="button" onClick={()=>void load()} disabled={loading||Boolean(busy)} aria-label="Refresh audio"><RefreshCw size={17}/></button></header>
      <div className="fs-note"><ShieldCheck size={19}/><div><strong>Audio and transcript storage</strong><p>Recordings and transcripts have separate backup states. Back up pending content before its retention deadline.</p></div></div>
      <section className="fs-panel"><header className="fs-panel-head"><h2>Recordings <span className="fs-count">{pagination.total_records}</span></h2><div className="fs-toggle" role="group" aria-label="Recording view"><button type="button" aria-pressed={layout==='grid'} onClick={()=>changeLayout('grid')}><LayoutGrid size={16}/> Grid</button><button type="button" aria-pressed={layout==='list'} onClick={()=>changeLayout('list')}><List size={16}/> List</button></div></header>
      <div className="fs-filters"><label className="fs-search"><Search size={17}/><input type="search" aria-label="Search recordings on this page" placeholder="Search recordings…" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Storage status on this page" value={filter} onChange={e=>setFilter(e.target.value)}>{[['','All storage states'],['drive','Stored in Drive'],['verified','Backup verified'],['pending','Backup pending'],['legacy','Migration pending'],['expired','Content expired'],['unavailable','Content unavailable'],['unknown','Unknown']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div><p className="fs-filter-note">Search and storage filters apply to the current page.</p>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {loading ? <div className="documents-state"><LoaderCircle className="spin-icon" /> Loading audio…</div> : items.length === 0 ? (
          <div className="documents-empty"><span className="empty-icon"><AudioLines size={25} /></span><h3>No audio files yet</h3><p>Save a recording with a document to see it here.</p><Link className="primary-button audio-connect-link" to="/drive">Open Drive settings</Link></div>
        ) : (
          <div className={"fs-audio-records fs-"+layout}>{visible.map((item) => {
            const expired = getStorageStatus(item) === 'expired'
            const isPlaying = playing === item.id
            return (
              <article className="fs-audio-card" key={item.id}>
                <div className="fs-file-heading"><span className="recording-file-icon"><AudioLines size={18} /></span>
                <div className="recording-file-details"><strong>{item.file_name}</strong><span>{formatBytes(item.file_size)} · {item.created_at ? new Date(item.created_at).toLocaleString() : 'Date unavailable'}</span></div></div>
                {layout==='grid'&&<div className={'fs-wave'+(isPlaying?' fs-playing':'')} aria-hidden="true">{Array.from({length:28},(_,i)=><i key={i} style={{height:(8+i*19%29)+'px',animationDelay:(i%5)*.08+'s'}}/>)}</div>}
                <div className="storage-status-group">
                  <StorageStatus item={item} label="Audio"/>
                  {item.transcript_backup_status && item.transcript_backup_status !== 'none' && <StorageStatus label="Transcript" item={{backup_status:item.transcript_backup_status,storage_status:item.transcript_unavailable?'unavailable':undefined,content_expired_at:item.transcript_expired_at,fallback_created_at:item.transcript_fallback_created_at}}/>}
                </div>
                <div className="recording-actions" style={{flexWrap:'wrap'}}>
                  {!expired && needsBackup(item) && <button className="secondary-button" type="button" onClick={() => void backup(item)} disabled={Boolean(busy)}>Back up audio</button>}
                  {item.transcript_backup_status === 'not_backed_up' && !item.transcript_expired_at && <button className="secondary-button" type="button" onClick={() => void backup(item, true)} disabled={Boolean(busy)}>Back up transcript</button>}
                  <button className="icon-button" type="button" onClick={() => void play(item)} disabled={Boolean(busy) || expired} title={isPlaying?'Stop':'Play'} aria-label={isPlaying?'Stop recording':'Play recording'}>{isPlaying?<Square size={16}/>:<Play size={16}/>}</button>
                  <button className="icon-button" type="button" onClick={() => void download(item)} disabled={Boolean(busy) || expired} title="Download" aria-label="Download recording"><Download size={16} /></button>
                  <button className="icon-button recording-delete" type="button" onClick={() => setConfirm(item)} disabled={Boolean(busy)} title="Move to Trash" aria-label="Move recording to Trash"><Trash2 size={16} /></button>
                  {busy === item.id && <LoaderCircle className="spin-icon" size={15} aria-label="Working" />}
                </div>
                {!item.transcript_expired_at && <RecordingTranscript key={item.id + ':' + item.transcript_backup_status + ':' + String(item.transcript_available)} item={item}/>}
              </article>
            )
          })}{!visible.length&&<div className="fs-empty">No matching recordings on this page.</div>}</div>
        )}
        {!loading&&<Pager profileLayout page={page} pagination={pagination} recordCount={items.length} disabled={Boolean(busy)} change={changePage}/>}
      </section>
      <div className="fs-note"><Mic size={18}/><div>To record or upload audio, use the existing document workspace. <Link to="/documents/new">Open document workspace</Link></div></div>
      {confirm&&<StorageConfirm title="Move to Trash?" message={'Move “'+confirm.file_name+'” to Trash? It can be restored within 30 days.'} confirmLabel="Move to Trash" onCancel={()=>setConfirm(null)} onConfirm={()=>{const item=confirm;setConfirm(null);void remove(item)}}/>}
    </ClientsWorkspace>
  )
}
