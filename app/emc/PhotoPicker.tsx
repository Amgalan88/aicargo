'use client'
// Зураг сонгох: утсан дээр апп доторх камер (олон зураг), компьютер дээр файл сонгох, хуулсан зургийг буулгах (Ctrl+V),
// чирж оруулах. Шахаж base64 болгоно
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Camera, ClipboardPaste, ImagePlus } from 'lucide-react'
import { compressImage, type AttachedImage } from '@/app/admin/assistant/media'
import AssistantCamera from '@/app/admin/assistant/AssistantCamera'

const clipImages = (d: DataTransfer | null) => Array.from(d?.files ?? []).filter(f => f.type.startsWith('image/'))

// existing: аль хэдийн хадгалсан зургийн URL (засах үед) — хасаж болно, нийт тоонд орно
// active: маягтын хаана ч Ctrl+V дарахад энэ хэсэгт орно (сүүлд дарсан хэсэг); onActive — энэ хэсгийг сонгоход
export default function PhotoPicker({ label, value, onChange, max = 6, existing = [], onExisting, active = false, onActive }: { label: string; value: AttachedImage[]; onChange: (v: AttachedImage[]) => void; max?: number; existing?: string[]; onExisting?: (v: string[]) => void; active?: boolean; onActive?: () => void }) {
  const [camera, setCamera] = useState(false)
  const [drag, setDrag] = useState(false)
  const [desk, setDesk] = useState(false)
  useEffect(() => { setDesk(matchMedia('(pointer: fine)').matches) }, [])
  const fileRef = useRef<HTMLInputElement>(null)
  const ref = useRef(value)
  ref.current = value

  async function add(files: FileList | File[]) {
    const list = Array.from(files).filter(f => f.type.startsWith('image/')).slice(0, max - existing.length - ref.current.length)
    const out = (await Promise.all(list.map(f => compressImage(f).catch(() => null)))).filter((x): x is AttachedImage => !!x)
    onChange([...ref.current, ...out].slice(0, max - existing.length))
    return out.length
  }
  const addRef = useRef(add)
  addRef.current = add
  async function take(files: File[]) {
    if (!files.length) return false
    if (existing.length + ref.current.length >= max) { toast.error(`${label}: дээд тал нь ${max} зураг`); return true }
    const n = await addRef.current(files)
    if (n) toast.success(`${label}: ${n} зураг нэмлээ`)
    return true
  }
  // Маягтын өөр газар (жш тоо бичих талбар дээр) буулгасан зураг — сонгосон хэсэгт
  useEffect(() => {
    if (!active) return
    const h = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return
      const files = clipImages(e.clipboardData)
      if (files.length) { e.preventDefault(); void take(files) }
    }
    window.addEventListener('paste', h)
    return () => window.removeEventListener('paste', h)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  // «Буулгах» товч — хуулсан зургийг clipboard-аас уншина (хөтөч зөвшөөрөл асууж магадгүй)
  async function fromClipboard() {
    onActive?.()
    try {
      const items = await navigator.clipboard.read()
      const files: File[] = []
      for (const it of items) for (const t of it.types) if (t.startsWith('image/')) files.push(new File([await it.getType(t)], 'paste.' + t.split('/')[1], { type: t }))
      if (!(await take(files))) toast.error('Хуулсан зураг алга. Зургаа хуулаад (Copy) дахин дарна уу')
    } catch { toast.error('Ctrl+V дарж буулгана уу') }
  }
  const openCamera = () => {
    if (!matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia) { fileRef.current?.click(); return }
    setCamera(true)
  }

  return (
    <div className={`phk${active ? ' on' : ''}${drag ? ' drag' : ''}`} tabIndex={-1} onPointerDown={onActive} onFocus={onActive}
      onPaste={e => { const f = clipImages(e.clipboardData); if (f.length) { e.preventDefault(); onActive?.(); void take(f) } }}
      onDragOver={e => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setDrag(true) } }} onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); onActive?.(); void take(clipImages(e.dataTransfer)) }}>
      <span className="phk-l">{label} <small>{existing.length + value.length}/{max}</small>{desk && active && <em>Ctrl+V дарж буулгана</em>}</span>
      <div className="phk-row">
        {existing.map(u => (
          <span key={u} className="phk-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt="" />
            <button type="button" onClick={() => onExisting?.(existing.filter(x => x !== u))} aria-label="Хасах">×</button>
          </span>
        ))}
        {value.map((im, i) => (
          <span key={im.url} className="phk-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.url} alt="" />
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Хасах">×</button>
          </span>
        ))}
        {existing.length + value.length < max && (
          <>
            <button type="button" className="phk-add" onClick={openCamera} aria-label="Зураг авах"><Camera size={20} /></button>
            <button type="button" className="phk-add" onClick={() => fileRef.current?.click()} aria-label="Галерейгаас"><ImagePlus size={20} /></button>
            {desk && <button type="button" className="phk-add" onClick={() => void fromClipboard()} aria-label="Хуулсан зургийг буулгах" title="Хуулсан зургийг буулгах (Ctrl+V)"><ClipboardPaste size={20} /></button>}
          </>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => { if (e.target.files) void add(e.target.files); e.target.value = '' }} />
      {camera && <AssistantCamera count={existing.length + value.length} max={max} last={value[value.length - 1]?.url} onShot={async f => { await add([f]) }} onFiles={f => void add(f)} onClose={() => setCamera(false)} />}
    </div>
  )
}

export const PHOTO_CSS = `
.phk{display:flex;flex-direction:column;gap:.35rem;padding:.45rem .5rem;margin:-.45rem -.5rem;border:1px dashed transparent;border-radius:10px;outline:none}
.phk.on{border-color:var(--border)}.phk.drag{border-color:var(--accent);background:var(--accent-light)}
.phk-l{font-size:.88rem}.phk-l small{color:var(--muted)}.phk-l em{margin-left:.5rem;font-style:normal;font-size:.75rem;color:var(--accent)}
.phk-row{display:flex;gap:.4rem;flex-wrap:wrap}
.phk-item{position:relative}
.phk-item img{width:64px;height:64px;object-fit:cover;border-radius:8px;display:block}
.phk-item button{position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:0;background:var(--danger);color:#fff;cursor:pointer;line-height:1}
.phk-add{width:64px;height:64px;display:flex;align-items:center;justify-content:center;border:1px dashed var(--border);border-radius:8px;background:var(--surface);color:var(--muted);cursor:pointer}
`
