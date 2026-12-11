'use client'
// Зураг сонгох: утсан дээр апп доторх камер (олон зураг), компьютер дээр файл сонгох. Шахаж base64 болгоно
import { useRef, useState } from 'react'
import { Camera, ImagePlus } from 'lucide-react'
import { compressImage, type AttachedImage } from '@/app/admin/assistant/media'
import AssistantCamera from '@/app/admin/assistant/AssistantCamera'

// existing: аль хэдийн хадгалсан зургийн URL (засах үед) — хасаж болно, нийт тоонд орно
export default function PhotoPicker({ label, value, onChange, max = 6, existing = [], onExisting }: { label: string; value: AttachedImage[]; onChange: (v: AttachedImage[]) => void; max?: number; existing?: string[]; onExisting?: (v: string[]) => void }) {
  const [camera, setCamera] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const ref = useRef(value)
  ref.current = value

  async function add(files: FileList | File[]) {
    const list = Array.from(files).filter(f => f.type.startsWith('image/')).slice(0, max - existing.length - ref.current.length)
    const out = (await Promise.all(list.map(f => compressImage(f).catch(() => null)))).filter((x): x is AttachedImage => !!x)
    onChange([...ref.current, ...out].slice(0, max - existing.length))
  }
  const openCamera = () => {
    if (!matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia) { fileRef.current?.click(); return }
    setCamera(true)
  }

  return (
    <div className="pp">
      <span className="pp-l">{label} <small>{existing.length + value.length}/{max}</small></span>
      <div className="pp-row">
        {existing.map(u => (
          <span key={u} className="pp-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt="" />
            <button type="button" onClick={() => onExisting?.(existing.filter(x => x !== u))} aria-label="Хасах">×</button>
          </span>
        ))}
        {value.map((im, i) => (
          <span key={im.url} className="pp-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.url} alt="" />
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Хасах">×</button>
          </span>
        ))}
        {existing.length + value.length < max && (
          <>
            <button type="button" className="pp-add" onClick={openCamera} aria-label="Зураг авах"><Camera size={20} /></button>
            <button type="button" className="pp-add" onClick={() => fileRef.current?.click()} aria-label="Галерейгаас"><ImagePlus size={20} /></button>
          </>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => { if (e.target.files) void add(e.target.files); e.target.value = '' }} />
      {camera && <AssistantCamera count={existing.length + value.length} max={max} last={value[value.length - 1]?.url} onShot={f => add([f])} onFiles={f => void add(f)} onClose={() => setCamera(false)} />}
    </div>
  )
}

export const PHOTO_CSS = `
.pp{display:flex;flex-direction:column;gap:.35rem}
.pp-l{font-size:.88rem}.pp-l small{color:var(--muted)}
.pp-row{display:flex;gap:.4rem;flex-wrap:wrap}
.pp-item{position:relative}
.pp-item img{width:64px;height:64px;object-fit:cover;border-radius:8px;display:block}
.pp-item button{position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:0;background:var(--danger);color:#fff;cursor:pointer;line-height:1}
.pp-add{width:64px;height:64px;display:flex;align-items:center;justify-content:center;border:1px dashed var(--border);border-radius:8px;background:var(--surface);color:var(--muted);cursor:pointer}
`
