import { getApiErrorMessage } from '../lib/api'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AudioLines, Mic, MicOff, Square, Upload, LoaderCircle } from 'lucide-react'
import { transcribeUploadedAudioWithSpeechRecognition } from '../features/documents/browserTranscription'
import { SUPPORTED_LANGUAGES } from '../features/current-user/languages'

import './voiceIndicator.css'

const SPEECH_LOCALES = {
  en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN',
  kn: 'kn-IN', ml: 'ml-IN', pa: 'pa-IN', ta: 'ta-IN', te: 'te-IN',
  ur: 'ur-PK', as: 'as-IN', or: 'or-IN', ne: 'ne-NP', sa: 'sa-IN',
  ar: 'ar-SA', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT',
  ja: 'ja-JP', ko: 'ko-KR', pt: 'pt-BR', ru: 'ru-RU', zh: 'zh-CN',
  tr: 'tr-TR', vi: 'vi-VN', th: 'th-TH', id: 'id-ID', nl: 'nl-NL',
  pl: 'pl-PL', uk: 'uk-UA', sw: 'sw-KE',
}

function getErrorMessage(requestError) {
  return getApiErrorMessage(requestError, { fallback: 'Could not process this audio. Please try again.' })
}

export default function VoiceDictation({ onTranscript, onLiveTranscript, onActivityChange, defaultLanguage = 'en', disabled = false, editorRef }) {
  const [language, setLanguage] = useState(defaultLanguage || 'en')
  const [englishLocale, setEnglishLocale] = useState('en-IN')
  const [previousDefaultLanguage, setPreviousDefaultLanguage] = useState(defaultLanguage)
  const [mode, setMode] = useState('live')
  const [isRecording, setIsRecording] = useState(false)
  const [indicatorTarget, setIndicatorTarget] = useState(null)
  const [muted, setMuted] = useState(false)
  const mutedRef = useRef(false)
  const recognitionRunningRef = useRef(false)
  const stopTimerRef = useRef(null)
  const startRecognitionRef = useRef(null)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [, setPreview] = useState('')
  const [error, setError] = useState('')
  const activityRef = useRef(false)
  function setActivity(active) {
    activityRef.current = active
    onActivityChange?.(active)
  }
  const recorderRef = useRef(null)
  const recognitionRef = useRef(null)
  const uploadInputRef = useRef(null)
  const streamRef = useRef(null)
  const indicatorRef = useRef(null)
  useEffect(() => {
    if (!isRecording || !indicatorTarget) return
    const position = () => {
      const rect = indicatorTarget.getBoundingClientRect()
      const indicator = indicatorRef.current
      if (!indicator) return
      indicator.style.left = `${rect.left + indicatorTarget.clientWidth / 2}px`
      indicator.style.top = `${Math.min(rect.bottom, window.innerHeight) - 20}px`
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(indicatorTarget)
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [isRecording, indicatorTarget])
  useEffect(() => {
    if (!isRecording || muted || !streamRef.current) return
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return
    let context, source, analyser, frame
    let disposed = false
    let level = 0
    function cleanup() {
      disposed = true
      if (frame != null) cancelAnimationFrame(frame)
      source?.disconnect()
      analyser?.disconnect()
      if (context && context.state !== 'closed') void context.close().catch(() => {})
      indicatorRef.current?.style.setProperty('--voice-level', '0')
    }
    try {
      context = new AudioContext()
      source = context.createMediaStreamSource(streamRef.current)
      analyser = context.createAnalyser()
      analyser.fftSize = 512
      source.connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      function measure() {
        if (disposed) return
        analyser.getFloatTimeDomainData(samples)
        let sum = 0
        for (const sample of samples) sum += sample * sample
        const rms = Math.sqrt(sum / samples.length)
        const target = Math.min(1, Math.max(0, (rms - 0.003) * 22))
        level += (target - level) * (target > level ? 0.35 : 0.14)
        if (level < 0.005) level = 0
        const indicator = indicatorRef.current
        indicator?.style.setProperty('--voice-level', level.toFixed(3))
        indicator?.style.setProperty('--voice-scale', (0.85 + level * 0.85).toFixed(3))
        indicator?.style.setProperty('--voice-rotation', `${level * 90}deg`)
        indicator?.style.setProperty('--voice-opacity', level.toFixed(3))
        frame = requestAnimationFrame(measure)
      }
      void context.resume().then(() => { if (!disposed) measure() }).catch(cleanup)
    } catch { cleanup() }
    return cleanup
  }, [isRecording, muted, indicatorTarget])
  const chunksRef = useRef([])
  const pendingLiveRef = useRef('')
  const finalTranscriptRef = useRef('')
  const interimTranscriptRef = useRef('')
  const startedAtRef = useRef(0)
  const stoppingRef = useRef(false)
  const languageRef = useRef(language)
  const englishLocaleRef = useRef('en-IN')
  const modeRef = useRef(mode)
  const recognitionRestartTimerRef = useRef(null)
  const recognitionRestartCountRef = useRef(0)

  // React's conditional render-time state adjustment keeps a changed account default
  // in sync without scheduling a cascading update from an effect.
  if (defaultLanguage !== previousDefaultLanguage) {
    setPreviousDefaultLanguage(defaultLanguage)
    setLanguage(defaultLanguage || 'en')
  }
  useEffect(() => { languageRef.current = language }, [language])
  useEffect(() => { modeRef.current = mode }, [mode])

  useEffect(() => () => {
    stoppingRef.current = true
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current)
    try { recognitionRef.current?.abort() } catch { /* browser may already have stopped */ }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
    if (recognitionRestartTimerRef.current) clearTimeout(recognitionRestartTimerRef.current)
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  function currentTranscript() {
    return [finalTranscriptRef.current.trim(), interimTranscriptRef.current.trim()].filter(Boolean).join(' ').trim()
  }

  async function finishRecording(selectedMode, recorder, stream) {
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current)
    stoppingRef.current = true
    if (recognitionRestartTimerRef.current) clearTimeout(recognitionRestartTimerRef.current)
    const recognition = recognitionRef.current
    recognitionRef.current = null
    try { recognition?.abort() } catch { /* already ended */ }
    setIsRecording(false)
    setIndicatorTarget(null)
    mutedRef.current = false
    setMuted(false)
    stream.getTracks().forEach((track) => track.stop())
    streamRef.current = null

    try {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
      const duration = Math.max(0, (Date.now() - startedAtRef.current) / 1000)
      setIsTranscribing(true)

      // Both microphone modes use the browser's Web Speech API. Keep the
      // captured audio with the draft so it can be backed up when the document is saved.
      const transcript = finalTranscriptRef.current.trim() || interimTranscriptRef.current.trim()
      const remaining = selectedMode === 'live' ? (finalTranscriptRef.current.trim() ? pendingLiveRef.current.trim() : transcript) : transcript
      setPreview(transcript)
      if (transcript) {
        const mimeType = recorder.mimeType || blob.type || 'audio/webm'
        const extension = mimeType.includes('ogg') ? 'ogg'
          : mimeType.includes('mp4') ? 'm4a'
            : mimeType.includes('wav') ? 'wav'
              : 'webm'
        onTranscript(transcript, blob.size ? {
          blob,
          filename: selectedMode === 'live' ? `live-dictation.${extension}` : `recording.${extension}`,
          mimeType,
          duration,
          language: languageRef.current,
          transcript,
        } : null, { alreadyInserted: selectedMode === 'live' && !remaining, remainingTranscript: remaining })
      } else {
        setError('No speech was recognized in this recording.')
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsTranscribing(false)
      recorderRef.current = null
      recognitionRef.current = null
      setActivity(false)
    }
  }

  async function startRecording(selectedMode) {
    if (activityRef.current) return
    setError('')
    setPreview('')
    setMode(selectedMode)
    modeRef.current = selectedMode
    chunksRef.current = []
    pendingLiveRef.current = ''
    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    stoppingRef.current = false
    mutedRef.current = false
    setMuted(false)
    recognitionRunningRef.current = false
    recognitionRestartCountRef.current = 0
    if (recognitionRestartTimerRef.current) clearTimeout(recognitionRestartTimerRef.current)

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError('Audio recording is not supported. Use a recent Chrome or Edge browser over HTTPS or localhost.')
      return
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setError('Live dictation is not supported in this browser. Use a recent Chrome or Edge browser.')
      return
    }

    setActivity(true)
    setIsTranscribing(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      streamRef.current = stream
      startedAtRef.current = Date.now()
      const recorder = new MediaRecorder(stream)
      recorderRef.current = recorder
      recorder.ondataavailable = (event) => { if (event.data?.size) chunksRef.current.push(event.data) }
      recorder.onstop = () => { void finishRecording(selectedMode, recorder, stream) }

      startRecognitionRef.current = () => {
        const recognition = new SpeechRecognition()
        recognition.lang = languageRef.current === 'en' ? englishLocaleRef.current : (SPEECH_LOCALES[languageRef.current] || languageRef.current)
        recognition.continuous = true
        recognition.interimResults = true
        recognition.onstart = () => { if (recognitionRef.current !== recognition || mutedRef.current || stoppingRef.current) { recognition.abort(); return } recognitionRunningRef.current = true }
        recognition.onresult = (event) => {
          if (recognitionRef.current !== recognition || mutedRef.current) return
          let interim = ''
          recognitionRestartCountRef.current = 0
          for (let index = event.resultIndex; index < event.results.length; index += 1) {
            const phrase = event.results[index][0]?.transcript || ''
            if (event.results[index].isFinal) {
              finalTranscriptRef.current += (finalTranscriptRef.current ? ' ' : '') + phrase.trim()
            } else {
              interim += phrase
            }
          }
          interimTranscriptRef.current = interim
          if (modeRef.current === 'live') {
            const latestFinal = Array.from(event.results)
              .slice(event.resultIndex)
              .filter((result) => result.isFinal)
              .map((result) => result[0]?.transcript?.trim())
              .filter(Boolean)
              .join(' ')
            if (latestFinal) {
              pendingLiveRef.current = [pendingLiveRef.current, latestFinal].filter(Boolean).join(' ')
              try {
                if (onLiveTranscript?.(pendingLiveRef.current) === true) pendingLiveRef.current = ''
              } catch { /* Retry uninserted text when recording finishes. */ }
            }
          }
          setPreview(currentTranscript())
        }
        recognition.onerror = (event) => {
          if (mutedRef.current) return
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture' || event.error === 'language-not-supported') {
            setError(`Live dictation stopped: ${event.error}. Check microphone permission and the selected language.`)
            stoppingRef.current = true
          } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
            setError(`Live dictation warning: ${event.error}. Voice recognition will try to reconnect.`)
          }
        }
        recognition.onend = () => {
          if (recognitionRef.current !== recognition) return
          recognitionRunningRef.current = false
          if (stoppingRef.current) {
            if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
            return
          }
          if (mutedRef.current) return
          // Chrome may end a continuous recognition session after a short interval.
          // Restart the same locale while the microphone recording is still active.
          if (recorderRef.current?.state === 'recording' && recognitionRestartCountRef.current < 8) {
            recognitionRestartCountRef.current += 1
            recognitionRestartTimerRef.current = setTimeout(() => {
              if (!stoppingRef.current && !mutedRef.current && recorderRef.current?.state === 'recording') {
                try { startRecognitionRef.current?.() } catch (restartError) {
                  setError(getApiErrorMessage(restartError, { fallback: 'Could not resume voice recognition. Please stop and start again.' }))
                  recognitionRunningRef.current = false
                }
              }
            }, 300)
          } else if (recorderRef.current?.state === 'recording') {
            setError('Voice recognition paused repeatedly. Stop and start dictation again; your captured audio is retained.')
            stoppingRef.current = true
            recorderRef.current.stop()
          }
        }
        recognitionRef.current = recognition
        recognitionRunningRef.current = true
        try { recognition.start() } catch (error) { recognitionRunningRef.current = false; throw error }
      }

      setIndicatorTarget(editorRef?.current?.view?.dom?.closest('.tiptap-canvas') ?? null)
      recorder.start(1000)
      setIsRecording(true)
      setIsTranscribing(false)
      startRecognitionRef.current()
    } catch (requestError) {
      stoppingRef.current = true
      if (recognitionRestartTimerRef.current) clearTimeout(recognitionRestartTimerRef.current)
      try { recognitionRef.current?.abort() } catch { /* recognition may not have started */ }
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      recorderRef.current = null
      recognitionRef.current = null
      setIsRecording(false)
      setIndicatorTarget(null)
      setIsTranscribing(false)
      setActivity(false)
      setError(requestError.name === 'NotAllowedError'
        ? 'Microphone permission was denied. Allow microphone access and try again.'
        : getApiErrorMessage(requestError, { fallback: 'Could not access the microphone. Check your device settings.' }))
    }
  }

  function toggleMute() {
    if (stoppingRef.current || !recorderRef.current) return
    const next = !mutedRef.current
    mutedRef.current = next
    setMuted(next)
    if (recognitionRestartTimerRef.current) clearTimeout(recognitionRestartTimerRef.current)
    streamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next })
    if (next) {
      interimTranscriptRef.current = ''
      if (recorderRef.current.state === 'recording') recorderRef.current.pause()
      const recognition = recognitionRef.current
      recognitionRef.current = null
      recognitionRunningRef.current = false
      try { recognition?.abort() } catch { /* already ended */ }
    } else {
      if (recorderRef.current.state === 'paused') recorderRef.current.resume()
      recognitionRestartCountRef.current = 0
      if (!recognitionRunningRef.current) {
        try { startRecognitionRef.current?.() }
        catch { recognitionRunningRef.current = false; setError('Could not resume dictation. Please stop and start again.') }
      }
    }
  }

  function stopRecording() {
    stoppingRef.current = true
    if (recognitionRestartTimerRef.current) clearTimeout(recognitionRestartTimerRef.current)
    if (recognitionRef.current && recognitionRunningRef.current && !mutedRef.current) {
      try {
        recognitionRef.current.stop()
        stopTimerRef.current = setTimeout(() => {
          if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
        }, 800)
        return
      } catch { /* finalize below */ }
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
  }

  async function handleAudioUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || activityRef.current) return
    if (file.size > 25 * 1024 * 1024) {
      setError('Audio files must be 25 MB or smaller.')
      return
    }
    setError('')
    setPreview('')
    setActivity(true)
    setIsTranscribing(true)
    try {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
      if (!SpeechRecognition) {
        throw new Error('Uploaded-audio transcription is not supported in this browser. Use a recent desktop Chrome or Edge version.')
      }
      const transcript = await transcribeUploadedAudioWithSpeechRecognition(
        file,
        SpeechRecognition,
        languageRef.current === 'en' ? englishLocaleRef.current : (SPEECH_LOCALES[languageRef.current] || languageRef.current),
        setPreview,
      )
      setPreview(transcript)
      if (transcript) onTranscript(transcript, {
        blob: file,
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        duration: null,
        language: languageRef.current,
        transcript,
      })
      else setError('No speech was detected in this audio file.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsTranscribing(false)
      setActivity(false)
    }
  }



  const indicator = isRecording && <button ref={indicatorRef} type="button" className={`voice-reactive-mic${indicatorTarget ? ' voice-viewport-mic' : ''}${muted ? ' is-muted' : ''}`} onMouseDown={event => event.preventDefault()} onClick={event => { event.stopPropagation(); toggleMute() }} aria-label={muted ? 'Unmute microphone' : 'Mute microphone'} aria-pressed={muted}><span className="voice-reactive-wave" aria-hidden="true"/><span className="voice-reactive-wave" aria-hidden="true"/>{muted ? <MicOff size={28} aria-hidden="true"/> : <Mic size={28} aria-hidden="true"/>}</button>

  return (
    <section className="voice-dictation" aria-label="Voice to text">
      <div className="voice-dictation-heading">
        <div><AudioLines size={18} /><strong>Voice to text</strong></div>
      </div>
      <div className="voice-dictation-controls">
        <label className="voice-language-field">
          <span>Document language</span>
          <select value={language} onChange={(event) => { languageRef.current = event.target.value; setLanguage(event.target.value) }} disabled={disabled || isRecording || isTranscribing}>
            {SUPPORTED_LANGUAGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        {language === 'en' && (
          <label className="voice-language-field">
            <span>English accent</span>
            <select
              value={englishLocale}
              onChange={(event) => {
                englishLocaleRef.current = event.target.value
                setEnglishLocale(event.target.value)
              }}
              disabled={disabled || isRecording || isTranscribing}
            >
              <option value="en-IN">Indian English</option>
              <option value="en-US">US English</option>
              <option value="en-GB">UK English</option>
              <option value="en-AU">Australian English</option>
            </select>
          </label>
        )}
        {!isRecording ? (
          <div className="voice-start-actions">
            <button type="button" className="voice-action-button" onClick={() => startRecording('live')} disabled={disabled || isTranscribing}><Mic size={15} /> Live dictation</button>
            <button type="button" className="voice-action-button voice-action-secondary" onClick={() => uploadInputRef.current?.click()} disabled={disabled || isTranscribing}><Upload size={15} /> Upload audio</button>
            <input ref={uploadInputRef} className="voice-file-input" type="file" accept="audio/*,.webm,.wav,.mp3,.m4a,.mp4,.ogg,.aac,.flac" onChange={handleAudioUpload} disabled={disabled || isTranscribing} aria-label="Choose an audio file to transcribe" />
          </div>
        ) : (
          <><button type="button" className="voice-action-button voice-stop-button" onClick={event => { event.stopPropagation(); stopRecording() }}><Square size={14}/> Stop recording</button>{indicatorTarget ? createPortal(indicator, document.body) : indicator}</>
        )}
      </div>
      {isTranscribing && (
        <div className="voice-transcription-loading" role="status" aria-live="polite">
          <LoaderCircle className="app-loading-spinner" size={18} />
          <span>Transcribing your audio… This may take a little while.</span>
        </div>
      )}
      {error && <p className="voice-error" role="alert">{error}</p>}
    </section>
  )
}
