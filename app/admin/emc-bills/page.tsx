'use client'
// Группийн каргоны админ: EMC (Эрээн) ачилтын тооцоо — м³ / кг, дэвтэр ба ачааны зураг, хугацаа, QPay-ээр төлөх
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, X } from 'lucide-react'

type Bill = {
  id: number; date: string; volumeM3: string | null; weightKg: string | null; rateM3: number; rateKg: number; amountMnt: number; note: string | null
  ledgerPhotos: string[]; goodsPhotos: string[]; dueAt: string; paidAt: string | null; paidBy: string | null; status: 'paid' | 'overdue' | 'unpaid'
}
const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
const STATUS = { unpaid: 'Төлөөгүй', overdue: 'Хоцорсон', paid: 'Төлсөн' } as const

export default function CargoEmcBills() {
  const [data, setData] = useState<{ bills: Bill[]; notices?: { id: number; body: string; createdAt: string }[]; qpay: boolean; totals: { unpaid: number; overdue: number; openCount: number } } | null>(null)
  const [error, setError] = useState('')
  const [pay, setPay] = useState<Bill | 'all' | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)

  const load = () => fetch('/api/admin/emc-bills').then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setData(j) }).catch(e => setError(e.message || 'Алдаа'))
  useEffect(() => { void load() }, [])
  // Шинэ тооцоо / төлөлт refresh-гүйгээр
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load() }, 15000)
    const onShow = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onShow)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onShow) }
  }, [])

  // Цэсний «EMC тооцоо» дээрх тоог төлөгдсөн / шинэ тооцоотой зэрэг шинэчилнэ
  const openCount = data?.totals.openCount
  useEffect(() => { if (openCount != null) window.dispatchEvent(new CustomEvent('emc-bills-count', { detail: openCount })) }, [openCount])

  async function readNotice(id: number) {
    setData(d => d && { ...d, notices: d.notices?.filter(n => n.id !== id) })
    await fetch(`/api/admin/notifications/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ read: true }) }).catch(() => {})
  }

  const open = (data?.bills ?? []).filter(b => b.status !== 'paid'), paid = (data?.bills ?? []).filter(b => b.status === 'paid')
  const card = (b: Bill) => (
    <article key={b.id} className={`cb-card s-${b.status}`}>
      <header>
        <b>{b.date.replace(/-/g, '.')} ачилт</b>
        <span className={`cb-badge s-${b.status}`}>{STATUS[b.status]}</span>
      </header>
      <div className="cb-meta">
        {b.volumeM3 && <span>{Number(b.volumeM3)} м³{b.rateM3 ? ` × ${mnt(b.rateM3)}` : ''}</span>}
        {b.weightKg && <span>{Number(b.weightKg)} кг{b.rateKg ? ` × ${mnt(b.rateKg)}` : ''}</span>}
      </div>
      {b.note && <div>{b.note}</div>}
      {(b.ledgerPhotos.length > 0 || b.goodsPhotos.length > 0) && (
        <div className="cb-photos">
          {[...b.ledgerPhotos.map(u => [u, 'Дэвтэр']), ...b.goodsPhotos.map(u => [u, 'Ачаа'])].map(([u, l]) => (
            <button key={u} type="button" onClick={() => setPhoto(u)} aria-label={l}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt={l} loading="lazy" /><i>{l}</i>
            </button>
          ))}
        </div>
      )}
      <footer>
        <b className="cb-amt">{mnt(b.amountMnt)}</b>
        {b.paidAt
          ? <span className="cb-paid"><CheckCircle2 size={14} /> {b.paidBy === 'QPay' ? 'QPay' : 'Төлсөн'} · {when(b.paidAt)}</span>
          : <span className="cb-act"><small>{b.status === 'overdue' ? 'Хугацаа хэтэрсэн' : `${when(b.dueAt)} хүртэл`}</small>{data?.qpay && <button type="button" className="btn btn-sm" onClick={() => setPay(b)}>QPay-ээр төлөх</button>}</span>}
      </footer>
    </article>
  )

  return (
    <main className="container" style={{ maxWidth: 1000, margin: '0 auto', padding: '1.25rem 1rem 4rem' }}>
      <style>{CSS}</style>
      <h1 className="section-title">EMC тооцоо</h1>
      <p style={{ color: 'var(--muted)', marginTop: '-0.5rem' }}>Эрээнд ачилт, баглаа хийсний тооцоо. Тооцоо гарснаас хойш 24 цагийн дотор төлнө.</p>
      {error && <p className="msg-error">{error}</p>}
      {data?.notices?.map(n => (
        <div key={n.id} className="cb-notice">
          <div><small>EMC-ээс · {when(n.createdAt)}</small><p>{n.body}</p></div>
          <button type="button" className="btn-ghost btn-sm" onClick={() => void readNotice(n.id)}>Уншсан</button>
        </div>
      ))}
      {data && (
        <div className="cb-sum">
          <div><small>Төлөх</small><b>{mnt(data.totals.unpaid)}</b><span>{data.totals.openCount} тооцоо</span></div>
          <div className={data.totals.overdue ? 'bad' : ''}><small>Хоцорсон</small><b>{mnt(data.totals.overdue)}</b></div>
        </div>
      )}
      {data?.qpay && open.length > 1 && (
        <button type="button" className="btn cb-all" onClick={() => setPay('all')}><span>Бүгдийг нэг дор төлөх · {mnt(data.totals.unpaid)}</span><small>{open.length} тооцоо · нэг QPay</small></button>
      )}
      {data && !data.qpay && open.length > 0 && <p className="cb-info">QPay хараахан холбогдоогүй — EMC-ийн дансанд шилжүүлээд мэдэгдэнэ үү.</p>}
      {!data && !error ? <p className="empty">Ачаалж байна…</p> : data && !data.bills.length ? <p className="empty">Одоогоор тооцоо алга.</p> : data && (
        <>
          {open.length > 0 && <><h2 className="cb-h">Төлөх ({open.length})</h2><div className="cb-grid">{open.map(card)}</div></>}
          {paid.length > 0 && <><h2 className="cb-h">Төлсөн ({paid.length})</h2><div className="cb-grid">{paid.map(card)}</div></>}
        </>
      )}
      {pay && <PayModal b={pay} onClose={() => setPay(null)} onPaid={() => { setPay(null); void load() }} />}
      {photo && (
        <div className="cb-modal dark" onClick={() => setPhoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }} />
        </div>
      )}
    </main>
  )
}

// b === 'all' — төлөөгүй бүх тооцоо нэг QPay нэхэмжлэхээр
function PayModal({ b, onClose, onPaid }: { b: Bill | 'all'; onClose: () => void; onPaid: () => void }) {
  const all = b === 'all'
  const key = all ? 'all' : b.id
  const [st, setSt] = useState<{ url?: string; error?: string; payId?: number; count?: number; amount?: number } | null>(null)
  const paidRef = useRef(onPaid)
  paidRef.current = onPaid
  useEffect(() => {
    let dead = false
    fetch('/api/admin/emc-bills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(all ? { all: true } : { id: (b as Bill).id }) })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!dead) setSt(r.ok ? j : { error: j.error || 'Алдаа' }) })
      .catch(() => { if (!dead) setSt({ error: 'Холболтын алдаа' }) })
    return () => { dead = true }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!st?.url) return
    let stop = false
    const tick = async () => {
      const r = await fetch(all ? `/api/admin/emc-bills?refreshAll=${st.payId}` : `/api/admin/emc-bills?refresh=${(b as Bill).id}`).then(x => x.json()).catch(() => null)
      if (stop) return
      if (r?.paid) { toast.success('Төлөгдлөө'); paidRef.current(); return }
      setTimeout(tick, 4000)
    }
    const t = setTimeout(tick, 4000)
    return () => { stop = true; clearTimeout(t) }
  }, [st?.url, st?.payId, key]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="cb-modal" role="dialog" aria-modal="true">
      <div className="card" style={{ width: '100%', maxWidth: 360, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Хаах"><X size={16} /></button></div>
        <b>{all ? `EMC ачилт · ${st?.count ?? '…'} тооцоо нэг дор` : `EMC ачилт · ${(b as Bill).date.replace(/-/g, '.')}`}</b>
        <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>{all ? (st?.amount != null ? mnt(st.amount) : '…') : mnt((b as Bill).amountMnt)}</div>
        {!st ? <p className="empty">Нэхэмжлэх үүсгэж байна…</p> : st.error ? <p className="msg-error">{st.error}</p> : (
          <>
            <a className="btn" href={st.url} target="_blank" rel="noreferrer">QPay-ээр төлөх</a>
            <small style={{ color: 'var(--muted)' }}>Банкны аппаараа төлсний дараа автоматаар «Төлсөн» болно.</small>
          </>
        )}
      </div>
    </div>
  )
}

const CSS = `
.cb-sum{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin:.8rem 0}
.cb-sum div{display:flex;flex-direction:column;padding:.7rem .9rem;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.cb-sum small,.cb-sum span{color:var(--muted);font-size:.78rem}.cb-sum b{font-size:1.3rem}
.cb-sum .bad{border-color:var(--danger)}.cb-sum .bad b{color:var(--danger)}
.cb-notice{display:flex;justify-content:space-between;align-items:flex-start;gap:.7rem;margin-top:.7rem;padding:.65rem .85rem;border-radius:12px;background:var(--accent-light)}
.cb-notice small{color:var(--muted);font-size:.76rem}.cb-notice p{margin:.1rem 0 0;white-space:pre-line;overflow-wrap:anywhere}
.cb-all{width:100%;padding:.7rem .8rem;font-size:1rem;margin-bottom:.6rem;display:flex;flex-direction:column;align-items:center;gap:.1rem;white-space:normal;line-height:1.25}
.cb-all small{font-size:.78rem;font-weight:500;opacity:.9}
.cb-info{padding:.6rem .8rem;border-radius:10px;background:var(--surface2);font-size:.88rem}
.cb-h{font-size:1rem;margin:1rem 0 .5rem}
.cb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:.7rem}
.cb-card{display:flex;flex-direction:column;gap:.45rem;padding:.8rem;border:1px solid var(--border);border-radius:14px;background:var(--surface)}
.cb-card.s-overdue{border-color:var(--danger)}
.cb-card header,.cb-card footer{display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap}
.cb-card footer{border-top:1px solid var(--border);padding-top:.55rem;margin-top:auto}
.cb-badge{padding:.12rem .55rem;border-radius:999px;font-size:.72rem;font-weight:700}
.cb-badge.s-unpaid{background:color-mix(in srgb,#d69e2e 18%,transparent);color:#975a16}
.cb-badge.s-overdue{background:color-mix(in srgb,var(--danger) 16%,transparent);color:var(--danger)}
.cb-badge.s-paid{background:color-mix(in srgb,var(--green) 16%,transparent);color:var(--green)}
.cb-meta{display:flex;flex-wrap:wrap;gap:.15rem .8rem;color:var(--muted);font-size:.85rem}
.cb-photos{display:flex;gap:.35rem;overflow-x:auto}
.cb-photos button{position:relative;flex-shrink:0;width:68px;height:68px;padding:0;border:0;border-radius:8px;overflow:hidden;cursor:zoom-in}
.cb-photos img{width:100%;height:100%;object-fit:cover;display:block}
.cb-photos i{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.55);color:#fff;font-style:normal;font-size:.62rem;text-align:center}
.cb-amt{font-size:1.15rem;color:var(--accent)}
.cb-act{display:inline-flex;align-items:center;gap:.4rem}.cb-act small{color:var(--muted);font-size:.74rem}
.cb-paid{display:inline-flex;align-items:center;gap:.25rem;color:var(--green);font-weight:700;font-size:.82rem}
.cb-modal{position:fixed;inset:0;z-index:2500;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px}
.cb-modal.dark{background:rgba(0,0,0,.88)}
@media (max-width:640px){.cb-grid{grid-template-columns:1fr}}
`
