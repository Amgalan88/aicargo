'use client'
// EMC (emc.aicargo.mn): Эрээний агуулахад хүлээн авсан том багц ачаа — зураг, жин, м³, төлбөр.
// Хүлээж буйг сонгож нэг машинд ачна. Трак кодгүй, #001 … дугаартай.
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Camera, Plus, Truck, Trash2, X } from 'lucide-react'
import { compressImage, type AttachedImage } from '@/app/admin/assistant/media'
import AssistantCamera from '@/app/admin/assistant/AssistantCamera'
import { confirmAsync } from '@/app/components/ConfirmDialog'

type Customer = { id: number; name: string; phone: string; active: boolean }
type Parcel = {
  id: number; no: string; status: string; description: string | null; photos: string[]; weightKg: string | null; volumeM3: string | null
  priceMnt: number; paidAt: string | null; createdAt: string; customer: { name: string; phone: string } | null; truck: string | null
}
const TABS: [string, string][] = [['RECEIVED', 'Ачигдахаар хүлээж байна'], ['LOADED', 'Ачигдсан'], ['ARRIVED', 'УБ-д буусан']]
const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`
const day = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function EmcParcels() {
  const [tab, setTab] = useState('RECEIVED')
  const [parcels, setParcels] = useState<Parcel[] | null>(null)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [form, setForm] = useState(false)
  const [busy, setBusy] = useState('')

  const load = (t = tab) => { setParcels(null); return fetch(`/api/emc/admin/parcels?status=${t}`).then(r => r.json()).then(j => setParcels(j.parcels ?? [])).catch(() => setParcels([])) }
  useEffect(() => { void load(tab); setPicked(new Set()) }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fetch('/api/emc/admin/customers').then(r => r.json()).then(j => setCustomers(j.customers ?? [])).catch(() => {}) }, [])

  async function loadTruck() {
    const name = window.prompt(`${picked.size} ачааг ачих машины дугаар / нэр:`)?.trim()
    if (!name) return
    setBusy('Машинд ачиж байна…')
    try {
      const r = await fetch('/api/emc/admin/trucks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parcelIds: [...picked] }) })
      const j = await r.json().catch(() => ({}))
      if (r.ok) { toast.success(`${j.count} ачаа «${name}» машинд ачигдлаа · харилцагчдад мэдэгдэл явлаа`); setPicked(new Set()); void load() }
      else toast.error(j.error || 'Алдаа')
    } finally { setBusy('') }
  }

  async function editPrice(p: Parcel) {
    const v = window.prompt(`${p.no} төлбөр (₮):`, String(p.priceMnt || ''))
    if (v == null) return
    const r = await fetch(`/api/emc/admin/parcels/${p.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ priceMnt: Number(v.replace(/[^\d]/g, '')) }) })
    if (r.ok) void load(); else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }

  async function remove(p: Parcel) {
    if (!await confirmAsync(`${p.no} ачааг устгах уу?`)) return
    const r = await fetch(`/api/emc/admin/parcels/${p.id}`, { method: 'DELETE' })
    if (r.ok) void load(); else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }

  return (
    <main className="container" style={{ maxWidth: 1000, padding: '1.5rem 1rem 4rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <h1 className="section-title" style={{ margin: 0 }}>Ачаа</h1>
        <button type="button" className="btn" onClick={() => setForm(true)} disabled={!customers.length}><Plus size={16} /> Шинэ ачаа хүлээн авах</button>
      </div>
      {!customers.length && <p style={{ color: 'var(--muted)' }}>Эхлээд «Харилцагчид» хэсэгт УБ-ын харилцагчаа бүртгэнэ үү.</p>}

      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', margin: '1rem 0' }}>
        {TABS.map(([k, label]) => <button key={k} type="button" className={tab === k ? 'btn btn-sm' : 'btn-ghost btn-sm'} onClick={() => setTab(k)}>{label}</button>)}
      </div>

      {tab === 'RECEIVED' && picked.size > 0 && (
        <div className="card" style={{ position: 'sticky', top: '0.5rem', zIndex: 5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <b>{picked.size} ачаа сонгосон</b>
          <button type="button" className="btn" onClick={() => void loadTruck()}><Truck size={16} /> Нэг машинд ачих</button>
        </div>
      )}

      {parcels === null ? <p className="empty">Ачаалж байна…</p> : !parcels.length ? <p className="empty">Ачаа алга</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem' }}>
          {parcels.map(p => (
            <div key={p.id} className="card" style={{ padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', outline: picked.has(p.id) ? '2px solid var(--accent)' : undefined }}>
              {p.photos[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <a href={p.photos[0]} target="_blank" rel="noreferrer"><img src={p.photos[0]} alt={p.no} loading="lazy" style={{ width: '100%', height: 170, objectFit: 'cover', borderRadius: 6 }} /></a>
              )}
              {p.photos.length > 1 && <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>+{p.photos.length - 1} зураг</span>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b style={{ fontSize: '1.15rem' }}>{p.no}</b>
                {tab === 'RECEIVED' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.85rem' }}>
                    <input type="checkbox" checked={picked.has(p.id)} onChange={e => setPicked(s => { const n = new Set(s); if (e.target.checked) n.add(p.id); else n.delete(p.id); return n })} /> Ачих
                  </label>
                )}
              </div>
              <span><b>{p.customer?.name}</b> · {p.customer?.phone}</span>
              {p.description && <span style={{ fontSize: '0.88rem' }}>{p.description}</span>}
              <span style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
                {p.weightKg ? `${Number(p.weightKg)} кг` : '— кг'} · {p.volumeM3 ? `${Number(p.volumeM3)} м³` : '— м³'} · {day(p.createdAt)}
              </span>
              {p.truck && <span style={{ fontSize: '0.85rem' }}>🚚 {p.truck}</span>}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <button type="button" onClick={() => void editPrice(p)} style={{ all: 'unset', cursor: 'pointer', fontWeight: 800, color: 'var(--accent)' }} title="Төлбөр засах">{p.priceMnt ? mnt(p.priceMnt) : '₮ тавих'}</button>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: p.paidAt ? 'var(--green)' : 'var(--muted)' }}>{p.paidAt ? '✓ Төлсөн' : 'Төлөөгүй'}</span>
                {p.status === 'RECEIVED' && !p.paidAt && <button type="button" className="btn-ghost btn-sm" onClick={() => void remove(p)} aria-label="Устгах"><Trash2 size={14} /></button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {form && <NewParcel customers={customers} onClose={() => setForm(false)} onSaved={() => { setForm(false); if (tab === 'RECEIVED') void load(); else setTab('RECEIVED') }} setBusy={setBusy} />}

      {busy && (
        <div role="alertdialog" aria-live="assertive" style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.15rem', fontWeight: 700 }}>
          {busy}
        </div>
      )}
    </main>
  )
}

function NewParcel({ customers, onClose, onSaved, setBusy }: { customers: Customer[]; onClose: () => void; onSaved: () => void; setBusy: (s: string) => void }) {
  const [userId, setUserId] = useState('')
  const [imgs, setImgs] = useState<AttachedImage[]>([])
  const [description, setDescription] = useState('')
  const [weightKg, setWeight] = useState('')
  const [volumeM3, setVolume] = useState('')
  const [price, setPrice] = useState('')
  const [camera, setCamera] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function add(files: FileList | File[]) {
    const list = Array.from(files).filter(f => f.type.startsWith('image/')).slice(0, 8 - imgs.length)
    const out = await Promise.all(list.map(f => compressImage(f).catch(() => null)))
    setImgs(s => [...s, ...out.filter((x): x is AttachedImage => !!x)].slice(0, 8))
  }

  function openCamera() {
    if (!matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia) { fileRef.current?.click(); return }
    setCamera(true)
  }

  async function save() {
    if (!userId) { toast.error('Харилцагчаа сонгоно уу'); return }
    if (!imgs.length) { toast.error('Барааны зураг оруулна уу'); return }
    setBusy('Хадгалж байна…')
    try {
      const r = await fetch('/api/emc/admin/parcels', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: Number(userId), description, weightKg, volumeM3, priceMnt: Number(price.replace(/[^\d]/g, '')) || 0, images: imgs.map(i => ({ mediaType: i.mediaType, data: i.data })) }),
      })
      const j = await r.json().catch(() => ({}))
      if (r.ok) { toast.success(`${j.no} хадгалагдлаа · харилцагчид мэдэгдэл явлаа`); onSaved() }
      else toast.error(j.error || 'Алдаа')
    } catch { toast.error('Холболтын алдаа') } finally { setBusy('') }
  }

  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', overflowY: 'auto', padding: '1rem' }}>
      <div className="card" style={{ width: '100%', maxWidth: 520, display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <b style={{ fontSize: '1.1rem' }}>Ачаа хүлээн авах</b>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Хаах"><X size={16} /></button>
        </div>
        <label>Харилцагч
          <select className="input" value={userId} onChange={e => setUserId(e.target.value)}>
            <option value="">— сонгох —</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
          </select>
        </label>
        <div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {imgs.map((im, i) => (
              <span key={im.url} style={{ position: 'relative' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.url} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6 }} />
                <button type="button" onClick={() => setImgs(s => s.filter((_, j) => j !== i))} aria-label="Хасах"
                  style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: '50%', border: 0, background: 'var(--danger)', color: '#fff', cursor: 'pointer' }}>×</button>
              </span>
            ))}
            {imgs.length < 8 && (
              <button type="button" className="btn-ghost" onClick={openCamera} style={{ width: 72, height: 72, display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-label="Зураг нэмэх"><Camera size={22} /></button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => { if (e.target.files) void add(e.target.files); e.target.value = '' }} />
          <small style={{ color: 'var(--muted)' }}>Барааны зураг · 8 хүртэл</small>
        </div>
        <label>Тайлбар (бараа, хайрцагны тоо г.м)<input className="input" value={description} onChange={e => setDescription(e.target.value)} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
          <label>Жин (кг)<input className="input" inputMode="decimal" value={weightKg} onChange={e => setWeight(e.target.value)} /></label>
          <label>Эзлэхүүн (м³)<input className="input" inputMode="decimal" value={volumeM3} onChange={e => setVolume(e.target.value)} /></label>
        </div>
        <label>Төлбөр (₮)<input className="input" inputMode="numeric" value={price} onChange={e => setPrice(e.target.value)} placeholder="жш 250000" /></label>
        <button type="button" className="btn" onClick={() => void save()}>Хадгалах · харилцагчид мэдэгдэх</button>
      </div>
      {camera && <AssistantCamera count={imgs.length} max={8} last={imgs[imgs.length - 1]?.url} onShot={f => add([f])} onFiles={f => void add(f)} onClose={() => setCamera(false)} />}
    </div>
  )
}
