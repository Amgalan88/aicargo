'use client'
// emc.aicargo.mn харилцагч: ачааны төлөв (Ачигдахаар хүлээж байна → Ачигдсан → УБ-д буусан), зураг, жин, м³, төлбөр
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Bell, LogOut } from 'lucide-react'
import { usePush } from '@/lib/pwa-client'
import { confirmAsync } from '@/app/components/ConfirmDialog'

type Parcel = {
  id: number; no: string; status: string; description: string | null; photos: string[]; weightKg: string | null; volumeM3: string | null
  priceMnt: number; paidAt: string | null; createdAt: string; truck: { name: string; loadedAt: string; arrivedAt: string | null } | null
}
const STEPS: [string, string][] = [['RECEIVED', 'Ачигдахаар хүлээж байна'], ['LOADED', 'Ачигдсан'], ['ARRIVED', 'УБ-д буусан']]
const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`
const day = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function EmcClient() {
  const [data, setData] = useState<{ user: { name: string; phone: string } | null; parcels: Parcel[] } | null>(null)
  const [tab, setTab] = useState('RECEIVED')
  const [pay, setPay] = useState<Parcel | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const push = usePush()

  const load = () => fetch('/api/emc/my').then(r => (r.status === 401 ? (location.href = '/login', null) : r.json())).then(j => j && setData(j)).catch(() => {})
  useEffect(() => { void load() }, [])

  async function logout() {
    if (!await confirmAsync('Гарах уу?')) return
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    location.href = '/login'
  }

  const parcels = data?.parcels ?? []
  const count = (s: string) => parcels.filter(p => p.status === s).length
  const shown = parcels.filter(p => p.status === tab)
  const unpaid = parcels.filter(p => !p.paidAt && p.priceMnt > 0)

  return (
    <main className="container" style={{ maxWidth: 720, padding: '1.25rem 1rem 4rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div>
          <h1 className="section-title" style={{ margin: 0 }}>Миний ачаа</h1>
          {data?.user && <span style={{ color: 'var(--muted)' }}>{data.user.name} · {data.user.phone}</span>}
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={() => void logout()}><LogOut size={15} /> Гарах</button>
      </div>

      {push.state === 'off' && (
        <button type="button" className="btn-ghost" onClick={() => void push.enable().then(() => toast.success('Мэдэгдэл асаалаа'))} style={{ width: '100%', margin: '0.75rem 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
          <Bell size={16} /> Ачаа ачигдах, буух үед мэдэгдэл авах
        </button>
      )}
      {push.state === 'needs-install' && (
        <p className="card" style={{ fontSize: '0.88rem', margin: '0.75rem 0' }}>Мэдэгдэл авахын тулд энэ хуудсыг «Нүүр дэлгэцэнд нэмэх»-ээр апп болгож суулгаад тэндээсээ нээнэ үү.</p>
      )}

      {/* Төлөв бүрийн тоо — дарж шүүнэ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', margin: '1rem 0' }}>
        {STEPS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className="card"
            style={{ textAlign: 'center', padding: '0.7rem 0.4rem', cursor: 'pointer', outline: tab === k ? '2px solid var(--accent)' : undefined }}>
            <div style={{ fontSize: '1.6rem', fontWeight: 800 }}>{count(k)}</div>
            <small style={{ color: 'var(--muted)' }}>{label}</small>
          </button>
        ))}
      </div>
      {unpaid.length > 0 && (
        <p style={{ fontSize: '0.9rem' }}>Төлөөгүй: <b style={{ color: 'var(--accent)' }}>{mnt(unpaid.reduce((a, p) => a + p.priceMnt, 0))}</b> ({unpaid.length} ачаа)</p>
      )}

      {data === null ? <p className="empty">Ачаалж байна…</p> : !shown.length ? <p className="empty">Энэ төлөвт ачаа алга</p> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {shown.map(p => (
            <div key={p.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <b style={{ fontSize: '1.2rem' }}>{p.no}</b>
                <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>Хүлээн авсан {day(p.createdAt)}</span>
              </div>
              {p.photos.length > 0 && (
                <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto' }}>
                  {p.photos.map(u => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={u} src={u} alt={p.no} loading="lazy" onClick={() => setPhoto(u)} style={{ width: 110, height: 110, objectFit: 'cover', borderRadius: 6, cursor: 'zoom-in', flexShrink: 0 }} />
                  ))}
                </div>
              )}
              {p.description && <span>{p.description}</span>}
              <span style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>{p.weightKg ? `${Number(p.weightKg)} кг` : '— кг'} · {p.volumeM3 ? `${Number(p.volumeM3)} м³` : '— м³'}</span>
              {p.truck && (
                <span style={{ fontSize: '0.9rem' }}>🚚 {p.truck.name} · ачигдсан {day(p.truck.loadedAt)}{p.truck.arrivedAt ? ` · УБ-д буусан ${day(p.truck.arrivedAt)}` : ''}</span>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <b style={{ color: 'var(--accent)', fontSize: '1.1rem' }}>{p.priceMnt ? mnt(p.priceMnt) : 'Төлбөр тооцогдоогүй'}</b>
                {p.paidAt ? <span style={{ fontWeight: 700, color: 'var(--green)' }}>✓ Төлсөн</span>
                  : p.priceMnt > 0 ? <button type="button" className="btn btn-sm" onClick={() => setPay(p)}>QPay-ээр төлөх</button> : null}
              </div>
            </div>
          ))}
        </div>
      )}

      {pay && <MockPay p={pay} onClose={() => setPay(null)} onPaid={() => { setPay(null); void load() }} />}
      {photo && (
        <div onClick={() => setPhoto(null)} style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }} />
        </div>
      )}
    </main>
  )
}

// ТУРШИЛТЫН QPay — бодит мөнгө авахгүй. Byl холбогдмогц жинхэнэ нэхэмжлэх, банкны апп руу шилжүүлнэ
function MockPay({ p, onClose, onPaid }: { p: Parcel; onClose: () => void; onPaid: () => void }) {
  const [busy, setBusy] = useState(false)
  async function confirm() {
    setBusy(true)
    const r = await fetch('/api/emc/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, confirm: true }) })
    setBusy(false)
    if (r.ok) { toast.success(`${p.no} төлөгдлөө (туршилт)`); onPaid() }
    else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }
  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 2500, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div className="card" style={{ width: '100%', maxWidth: 360, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <span style={{ alignSelf: 'center', fontSize: '0.75rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: 20, background: 'var(--surface2)', color: 'var(--danger)' }}>ТУРШИЛТ · бодит төлбөр биш</span>
        <b style={{ fontSize: '1.1rem' }}>{p.no} · QPay</b>
        <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>{mnt(p.priceMnt)}</div>
        <div aria-hidden="true" style={{ width: 180, height: 180, margin: '0 auto', borderRadius: 8, background: 'repeating-conic-gradient(var(--text) 0% 25%, transparent 0% 50%) 0 0 / 24px 24px', opacity: 0.25 }} />
        <small style={{ color: 'var(--muted)' }}>Жинхэнэ QPay удахгүй холбогдоно. Одоохондоо доорх товчоор туршина.</small>
        <button type="button" className="btn" disabled={busy} onClick={() => void confirm()}>{busy ? '…' : 'Төлсөн (туршилт)'}</button>
        <button type="button" className="btn-ghost" onClick={onClose}>Болих</button>
      </div>
    </div>
  )
}
