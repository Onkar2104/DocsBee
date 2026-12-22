import { useEffect, useRef, useState } from 'react'
import { connectGoogleDrive, fetchGoogleDriveStatus } from '../features/recordings/recordingsApi'
import { getApiErrorMessage, getReadSessionKey } from '../lib/api'

export default function DriveReauthDialog() {
  const dialog = useRef(null)
  const popup = useRef(null)
  const session = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    function open() {
      if (!getReadSessionKey() || dialog.current?.open) return
      session.current = getReadSessionKey()
      setError('')
      dialog.current?.showModal()
    }
    window.addEventListener('docsbee:drive-reauth', open)
    return () => {
      window.removeEventListener('docsbee:drive-reauth', open)
      popup.current?.close()
    }
  }, [])
  useEffect(() => {
    if (!busy) return
    const timer = window.setInterval(async () => {
      const child = popup.current
      if (!child) return
      if (child.closed) {
        popup.current = null
        setBusy(false)
        setError('Authorization window closed. You can try reconnecting again.')
        return
      }
      try {
        const url = new URL(child.location.href)
        if (url.origin !== window.location.origin || url.pathname !== '/drive/reauth-complete') return
        const result = url.searchParams.get('google_drive')
        if (!result) return
        popup.current = null
        child.close()
        if (result !== 'connected') throw new Error('Google Drive reconnection failed.')
        if (session.current !== getReadSessionKey()) throw new Error('Your session changed. Please try again.')
        const status = await fetchGoogleDriveStatus({ fresh: true, verify: true })
        if (!status.connected) throw new Error('Google Drive is not connected.')
        window.dispatchEvent(new Event('docsbee:drive-reconnected'))
        dialog.current?.close()
        setBusy(false)
      } catch (err) {
        if (err.name === 'SecurityError') return
        setBusy(false)
        setError('Could not verify Google Drive reconnection. Please try again.')
      }
    }, 500)
    return () => window.clearInterval(timer)
  }, [busy])
  function cancel() {
    popup.current?.close()
    popup.current = null
    setBusy(false)
    dialog.current?.close()
  }
  async function reconnect() {
    const child = window.open('about:blank', '_blank', 'popup,width=520,height=720')
    if (!child) {
      setError('Allow popups for DocsBee and try again.')
      return
    }
    popup.current = child
    setBusy(true)
    setError('')
    try {
      const result = await connectGoogleDrive({ recovery: true })
      if (popup.current !== child || child.closed) return
      const url = new URL(result.authorization_url)
      if (url.origin !== 'https://accounts.google.com') throw new Error('Unexpected authorization URL')
      child.opener = null
      child.location.replace(url.href)
    } catch (err) {
      child.close()
      popup.current = null
      setBusy(false)
      setError(getApiErrorMessage(err))
    }
  }
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); cancel() }} style={{maxWidth:420,width:'calc(100% - 32px)',padding:24,borderRadius:14,border:'1px solid #8885',color:'CanvasText',background:'Canvas'}}>
    <h2>Reconnect Google Drive</h2>
    <p>Your Google Drive authorization has expired. Reconnect your original Google account to continue.</p>
    <p>Your current workspace will stay open. Retry the failed operation after reconnecting.</p>
    {error && <p role="alert">{error}</p>}
    <div style={{display:'flex',justifyContent:'flex-end',gap:12,marginTop:20}}>
      <button type="button" className="secondary-button" onClick={cancel}>Cancel</button>
      <button type="button" className="primary-button" disabled={busy} onClick={reconnect}>{busy?'Waiting for Google…':'Reconnect Google Drive'}</button>
    </div>
  </dialog>
}
