'use client'
// Туслахын камер: шошгоны зургийг тэр дор нь дараалан авна (утсан дээр). Гарахгүйгээр хэд хэдийг дарж болно.
// Камер нээгдэхгүй бол (зөвшөөрөөгүй, дэмждэггүй) утасны өөрийн камер, галерей руу орно.
import { useEffect, useRef, useState } from 'react'
import { Images, X } from 'lucide-react'

export default function AssistantCamera({ count, max, last, onShot, onFiles, onClose }: {
  count: number; max: number; last?: string
  onShot: (f: File) => Promise<void>; onFiles: (f: FileList) => void; onClose: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'wait' | 'ready' | 'fail'>('wait')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(0)
  const full = count >= max

  useEffect(() => {
    let stream: MediaStream | null = null, dead = false
    const start = async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } } })
        if (dead) { s.getTracks().forEach(t => t.stop()); return }
        stream = s
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}) }
      } catch { if (!dead) setState('fail') }
    }
    void start()
    // Өөр апп руу гараад буцахад зарим утас камерыг унтраачихдаг
    const back = () => { if (!document.hidden && stream?.getVideoTracks()[0]?.readyState === 'ended') void start() }
    document.addEventListener('visibilitychange', back)
    return () => { dead = true; document.removeEventListener('visibilitychange', back); stream?.getTracks().forEach(t => t.stop()) }
  }, [])

  async function shoot() {
    const v = video.current
    if (!v?.videoWidth || busy || full) return
    setBusy(true); setFlash(n => n + 1)
    navigator.vibrate?.(30)
    try {
      const c = document.createElement('canvas')
      c.width = v.videoWidth; c.height = v.videoHeight
      c.getContext('2d')!.drawImage(v, 0, 0)
      const blob = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/jpeg', 0.92))
      if (blob) await onShot(new File([blob], 'label.jpg', { type: 'image/jpeg' }))
    } finally { setBusy(false) }
  }
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.length) { onFiles(e.target.files); onClose() } }

  return (
    <div className="asst-camera" role="dialog" aria-modal="true" aria-label="Шошгоны зураг авах" onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <video ref={video} playsInline muted autoPlay onLoadedData={() => setState('ready')} />
      {flash > 0 && <i key={flash} className="asst-camera-flash" aria-hidden="true" />}
      <button type="button" className="asst-camera-x" onClick={onClose} aria-label="Хаах"><X size={22} /></button>
      {state === 'fail' ? (
        <div className="asst-camera-fail">
          <p>Камер нээгдсэнгүй. Хөтчийн тохиргооноос камерыг зөвшөөрнө үү.</p>
          <label className="btn">Утасны камераар авах<input type="file" accept="image/*" capture="environment" hidden onChange={pick} /></label>
        </div>
      ) : <p className="asst-camera-tip">{full ? `${max} зураг авлаа` : 'Шошгыг ойроос, тод авна уу'}</p>}
      <div className="asst-camera-bar">
        <label className="asst-camera-side" aria-label="Галерейгаас сонгох">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {last ? <img src={last} alt="Сүүлийн зураг" /> : <Images size={24} />}
          <input type="file" accept="image/*" multiple hidden onChange={pick} />
        </label>
        <button type="button" className="asst-camera-shot" onClick={() => void shoot()} disabled={state !== 'ready' || busy || full} aria-label="Зураг авах" />
        <button type="button" className="asst-camera-done" onClick={onClose} disabled={!count}>Болсон{count ? ` (${count})` : ''}</button>
      </div>
    </div>
  )
}
