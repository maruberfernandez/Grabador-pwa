import React, { useRef, useState } from 'react'
import { BACKEND_URL } from './config'

export default function App(){
  const [recording, setRecording] = useState(false)
  const [audioURL, setAudioURL] = useState(null)
  const [transcript, setTranscript] = useState('')
  const [summary, setSummary] = useState(null)
  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])

  const start = async ()=>{
    try{
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaRecorderRef.current = new MediaRecorder(stream)
      chunksRef.current = []
      mediaRecorderRef.current.ondataavailable = e => { if (e.data.size>0) chunksRef.current.push(e.data) }
      mediaRecorderRef.current.onstop = async ()=>{
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        setAudioURL(URL.createObjectURL(blob))
        setTranscript('Transcribiendo...')
        setSummary('Generando resumen...')
        const fd = new FormData()
        fd.append('file', blob, 'class.webm')
        try {
          const res = await fetch(`${BACKEND_URL}/api/transcribe`, { method:'POST', body: fd })
          const data = await res.json()
          if (res.ok) {
            setTranscript(data.transcript)
            setSummary(JSON.stringify(data.summary, null, 2))
          } else {
            setTranscript('Error: ' + (data.error || 'Error en servidor'))
            setSummary(null)
          }
        } catch(e){
          setTranscript('Error: ' + e.message)
          setSummary(null)
        }
      }
      mediaRecorderRef.current.start()
      setRecording(true)
    } catch(e){ alert('No se pudo acceder al micrófono: '+e.message) }
  }

  const stop = ()=> {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state!=='inactive') {
      mediaRecorderRef.current.stop()
      setRecording(false)
    }
  }

  const downloadNotes = ()=>{
    if (!summary) return alert('No hay apuntes para descargar')
    const content = `# Resumen\n\n${summary}\n\n## Transcripción\n\n${transcript}`
    const blob = new Blob([content], { type: 'text/markdown' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'apuntes.md'
    a.click()
  }

  return (
    <div className="app">
      <h1>Grabador de clases (PWA)</h1>
      <div className="controls">
        {!recording ? <button onClick={start}>Iniciar grabación</button> : <button onClick={stop}>Detener</button>}
        <button onClick={downloadNotes}>Descargar apuntes</button>
      </div>

      {audioURL && <div className="card"><audio controls src={audioURL}></audio></div>}

      <div className="card">
        <h3>Resumen / Apuntes</h3>
        <pre>{summary || 'Aquí aparecerán los apuntes'}</pre>
      </div>

      <div className="card">
        <h3>Transcripción</h3>
        <pre>{transcript || 'Aquí aparecerá la transcripción'}</pre>
      </div>
    </div>
  )
}
