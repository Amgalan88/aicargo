'use client'
// Админы туслахын зураг, дуу: зургийг шахаж base64 болгох, микрофоноор бичих.

export type AttachedImage = { mediaType: 'image/jpeg'; data: string; url: string }

// Шошгоны бичиг уншигдахуйц, гэхдээ 8 зураг нэг хүсэлтэд багтах хэмжээ (~250KB тус бүр)
const MAX_SIDE = 1400
const QUALITY = 0.75

export async function compressImage(file: File): Promise<AttachedImage> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob(b => (b ? ok(b) : fail(new Error('toBlob'))), 'image/jpeg', QUALITY))
  const data = await new Promise<string>((ok, fail) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = () => fail(r.error)
    r.readAsDataURL(blob)
  })
  return { mediaType: 'image/jpeg', data, url: URL.createObjectURL(blob) }
}

const MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
const EXT: Record<string, string> = { webm: 'webm', mp4: 'mp4', ogg: 'ogg' }

export function micSupported(): boolean {
  return typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
}

export type Recording = { stop: () => Promise<{ file: File; seconds: number }>; cancel: () => void }

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  const mimeType = MIMES.find(m => MediaRecorder.isTypeSupported(m))
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
  const started = Date.now()
  rec.start()
  const release = () => stream.getTracks().forEach(t => t.stop())
  return {
    stop: () => new Promise((ok, fail) => {
      rec.onstop = () => {
        release()
        const type = rec.mimeType || mimeType || 'audio/webm'
        const ext = EXT[type.split('/')[1]?.split(';')[0] ?? 'webm'] ?? 'webm'
        const blob = new Blob(chunks, { type })
        ok({ file: new File([blob], `voice.${ext}`, { type }), seconds: Math.max(1, Math.round((Date.now() - started) / 1000)) })
      }
      rec.onerror = () => { release(); fail(new Error('recorder')) }
      if (rec.state === 'inactive') rec.onstop(new Event('stop'))
      else rec.stop()
    }),
    cancel: () => { try { rec.stop() } catch {} release() },
  }
}

// iOS Safari: дуу тоглуулахыг товч дарсан агшинд «нээх» хэрэгтэй (дараа нь fetch-ийн дараа тоглуулна)
export const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
