'use client'
// EMC (emc.aicargo.mn): Эрээний агуулахад хүлээн авсан том багц ачаа — зураг, жин, м³, төлбөр.
// Хүлээж буйг сонгож нэг машинд ачна. Трак кодгүй, #001 … дугаартай.
import { useEmcLive } from '@/app/emc/useLive'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Camera, Plus, Truck, Trash2, X, CheckCircle2, Pencil } from 'lucide-react'
import { compressImage, type AttachedImage } from '@/app/admin/assistant/media'
import AssistantCamera from '@/app/admin/assistant/AssistantCamera'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import { EmcCard, EmcDayList, EmcDayRow, StatusChips, ViewToggle, EMC_CSS, ORDER, type EmcParcelView } from '@/app/emc/ui'
import { EMC_STAGES, EMC_STAGE_LABEL } from '@/lib/emc-slug'

type Customer = { id: number; name: string; phone: string; active: boolean }
type Parcel = EmcParcelView & { customer: { name: string; phone: string } | null }

export default function EmcParcels() {
  const [filter, setFilter] = useState('RECEIVED')
  const [view, setView] = useState<'card' | 'day'>('card')
  const [parcels, setParcels] = useState<Parcel[] | null>(null)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [form, setForm] = useState(false)
  const [busy, setBusy] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)

  const load = () => fetch('/api/emc/admin/parcels').then(r => r.json()).then(j => setParcels(j.parcels ?? [])).catch(() => setParcels([]))
  useEffect(() => { void load() }, [])
  // Нөгөө талын өөрчлөлт refresh-гүйгээр хэдэн секундэд харагдана
  useEmcLive('admin', () => { void load() })
  useEffect(() => { fetch('/api/emc/admin/customers').then(r => r.json()).then(j => setCustomers(j.customers ?? [])).catch(() => {}) }, [])
  useEffect(() => { try { const v = localStorage.getItem('emc-admin-view'); if (v === 'day' || v === 'card') setView(v) } catch {} }, [])
  const pickView = (v: 'card' | 'day') => { setView(v); try { localStorage.setItem('emc-admin-view', v) } catch {} }

  const all = parcels ?? []
  const counts = Object.fromEntries(ORDER.map(s => [s, all.filter(p => p.status === s).length]))
  const shown = filter === 'all' ? all : all.filter(p => p.status === filter)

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

  // Замд яваа машинууд: гаалийн дэд төлөв, УБ-д буусан
  const roadTrucks = (() => {
    const m = new Map<number, { id: number; name: string; stage: string | null; nos: string[] }>()
    for (const p of all) if (p.status === 'LOADED' && p.truck?.id) {
      const e = m.get(p.truck.id) ?? { id: p.truck.id, name: p.truck.name, stage: p.truck.stage ?? null, nos: [] }
      e.nos.push(p.no); m.set(p.truck.id, e)
    }
    return [...m.values()]
  })()
  async function truckAction(t: { id: number; name: string; nos: string[] }, body: object, ask: string, done: string) {
    if (!await confirmAsync(ask)) return
    setBusy('Хадгалж байна…')
    try {
      const r = await fetch(`/api/emc/admin/trucks/${t.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (r.ok) { toast.success(done); void load() } else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
    } finally { setBusy('') }
  }

  const toggle = (id: number, on: boolean) => setPicked(s => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })
  const select = (p: Parcel) => p.status === 'RECEIVED'
    ? <label className="emc-pick"><input type="checkbox" checked={picked.has(p.id)} onChange={e => toggle(p.id, e.target.checked)} /> Ачих</label>
    : null
  const actions = (p: Parcel) => (
    <span className="emc-acts">
      {p.paidAt ? <span className="emc-paid"><CheckCircle2 size={14} /> Төлсөн</span> : <span className="emc-unpaid">Төлөөгүй</span>}
      <button type="button" className="btn-ghost btn-sm" onClick={() => void editPrice(p)} aria-label="Төлбөр засах" title="Төлбөр засах"><Pencil size={13} /></button>
      {p.status === 'RECEIVED' && !p.paidAt && <button type="button" className="btn-ghost btn-sm" onClick={() => void remove(p)} aria-label="Устгах" title="Устгах"><Trash2 size={13} /></button>}
    </span>
  )

  return (
    <main className="container" style={{ maxWidth: 1120, padding: '1.25rem 1rem 4rem' }}>
      <style>{EMC_CSS + ADMIN_CSS}</style>
      <div className="emc-head">
        <h1 className="section-title" style={{ margin: 0 }}>Ачаа</h1>
        <ViewToggle value={view} onChange={pickView} />
        <button type="button" className="btn" onClick={() => setForm(true)} disabled={!customers.length}><Plus size={16} /> Хүлээн авах</button>
      </div>
      {!customers.length && <p style={{ color: 'var(--muted)' }}>Эхлээд «Харилцагчид» хэсэгт УБ-ын харилцагчаа бүртгэнэ үү.</p>}

      <StatusChips value={filter} onChange={v => { setFilter(v); setPicked(new Set()) }} counts={counts} total={all.length} />

      {filter === 'LOADED' && roadTrucks.map(t => (
        <div key={t.id} className="emc-truck">
          <div className="emc-truck-h"><Truck size={16} /> <b>{t.name}</b> <span>{t.nos.join(', ')}</span></div>
          <div className="emc-truck-a">
            {EMC_STAGES.map(st => (
              <button key={st} type="button" className={t.stage === st ? 'on' : ''} disabled={t.stage === st}
                onClick={() => void truckAction(t, { action: 'stage', stage: st }, `«${t.name}» → ${EMC_STAGE_LABEL[st]}?\n${t.nos.join(', ')} ачааны харилцагчдад мэдэгдэл явна.`, `${EMC_STAGE_LABEL[st]} · мэдэгдэл явлаа`)}>
                {EMC_STAGE_LABEL[st]}
              </button>
            ))}
            <button type="button" className="btn btn-sm" onClick={() => void truckAction(t, { action: 'arrive' }, `«${t.name}» УБ-д буусан уу?\n${t.nos.join(', ')} ачааны харилцагчдад мэдэгдэл явна.`, 'УБ-д буусан · мэдэгдэл явлаа')}>УБ-д буусан</button>
          </div>
        </div>
      ))}

      {picked.size > 0 && (
        <div className="emc-loadbar">
          <b>{picked.size} ачаа сонгосон</b>
          <button type="button" className="btn" onClick={() => void loadTruck()}><Truck size={16} /> Нэг машинд ачих</button>
        </div>
      )}

      {parcels === null ? <p className="empty">Ачаалж байна…</p> : !shown.length ? <p className="empty">Ачаа алга</p> : view === 'card' ? (
        <div className="ec-grid">{shown.map(p => <EmcCard key={p.id} p={p} onPhoto={setPhoto} select={select(p)} actions={actions(p)} />)}</div>
      ) : (
        <EmcDayList parcels={shown} row={p => <EmcDayRow p={p} onPhoto={setPhoto} trailing={<>{select(p as Parcel)}{actions(p as Parcel)}</>} />} />
      )}

      {form && <NewParcel customers={customers} onClose={() => setForm(false)} onSaved={() => { setForm(false); setFilter('RECEIVED'); void load() }} setBusy={setBusy} />}

      {photo && (
        <div onClick={() => setPhoto(null)} style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.88)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }} />
        </div>
      )}
      {busy && (
        <div role="alertdialog" aria-live="assertive" style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.15rem', fontWeight: 700 }}>
          {busy}
        </div>
      )}
    </main>
  )
}

const ADMIN_CSS = `
.emc-head{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin-bottom:.9rem}
.emc-head .section-title{margin-right:auto!important}
.emc-truck{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap;padding:.6rem .8rem;margin-bottom:.6rem;border:1px solid var(--border);border-radius:12px;background:color-mix(in srgb,#3182ce 7%,var(--surface))}
.emc-truck-h{display:flex;align-items:center;gap:.4rem;min-width:0}
.emc-truck-h span{color:var(--muted);font-size:.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.emc-truck-a{display:flex;gap:.35rem;flex-wrap:wrap}
.emc-truck-a button:not(.btn){padding:.35rem .65rem;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit;font-size:.8rem;cursor:pointer}
.emc-truck-a button.on{background:#2b6cb0;border-color:#2b6cb0;color:#fff;cursor:default}
.emc-loadbar{position:sticky;top:.5rem;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.6rem .9rem;margin-bottom:.75rem;border:1px solid var(--accent);border-radius:12px;background:var(--surface)}
.emc-pick{display:inline-flex;align-items:center;gap:.25rem;font-size:.8rem;cursor:pointer;white-space:nowrap}
.emc-acts{display:inline-flex;align-items:center;gap:.3rem}
.emc-paid{display:inline-flex;align-items:center;gap:.2rem;color:var(--green);font-weight:700;font-size:.78rem;white-space:nowrap}
.emc-unpaid{color:var(--muted);font-size:.78rem;white-space:nowrap}
`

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
