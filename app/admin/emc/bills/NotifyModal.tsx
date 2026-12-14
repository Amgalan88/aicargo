'use client'
// EMC: группийн каргонуудад мэдэгдэл илгээх — төлөөгүй тооцоотой, бүгд эсвэл сонгосон каргонууд
import { useState } from 'react'
import { toast } from 'sonner'
import { BellOff, X } from 'lucide-react'

export type ReachCargo = { id: number; name: string; group: string; reach?: { push: boolean; email: boolean } }
export const unreachable = (c?: ReachCargo) => !!c?.reach && !c.reach.push && !c.reach.email

export default function NotifyModal({ cargos, debts, onClose }: { cargos: ReachCargo[]; debts: Record<number, { count: number; unpaid: number }>; onClose: () => void }) {
  const owing = cargos.filter(c => debts[c.id])
  const [picked, setPicked] = useState<Set<number>>(() => new Set(owing.map(c => c.id)))
  const [q, setQ] = useState('')
  const [text, setText] = useState(owing.length ? 'EMC ачилтын төлөөгүй тооцоогоо төлнө үү.' : '')
  const [withDebt, setWithDebt] = useState(true)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ sent: number; reached: number; unreached: string[] } | null>(null)

  const shown = cargos.filter(c => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()))
  const same = (list: ReachCargo[]) => list.length === picked.size && list.every(c => picked.has(c.id))
  const toggle = (id: number) => setPicked(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const silent = cargos.filter(c => picked.has(c.id) && unreachable(c)).length

  async function send() {
    if (busy) return
    if (!picked.size) { toast.error('Каргогоо сонгоно уу'); return }
    setBusy(true)
    try {
      const r = await fetch('/api/emc/admin/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cargoIds: [...picked], text, withDebt }) })
      const j = await r.json().catch(() => ({}))
      if (r.ok) setDone(j); else toast.error(j.error || 'Алдаа')
    } catch { toast.error('Холболтын алдаа') } finally { setBusy(false) }
  }

  return (
    <div className="eb-modal" role="dialog" aria-modal="true" aria-label="Мэдэгдэл илгээх">
      <div className="card eb-form">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <b style={{ fontSize: '1.1rem' }}>Каргонуудад мэдэгдэл илгээх</b>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Хаах"><X size={16} /></button>
        </div>
        {done ? (
          <>
            <p style={{ margin: 0 }}><b>{done.sent}</b> каргод илгээлээ. <b>{done.reached}</b> каргоны утас эсвэл имэйлд очсон.</p>
            {done.unreached.length > 0 && (
              <div className="eb-missing">
                <small>Утас, имэйлд нь очоогүй — AiCargo-гоо нээхэд харагдана. Утсаар холбогдоорой:</small>
                <p>{done.unreached.join(' · ')}</p>
              </div>
            )}
            <button type="button" className="btn" onClick={onClose}>Болсон</button>
          </>
        ) : (
          <>
            <div className="eb-2">
              <button type="button" className={`${same(owing) && owing.length ? 'btn' : 'btn-ghost'} btn-sm`} disabled={!owing.length} onClick={() => setPicked(new Set(owing.map(c => c.id)))}>Төлөөгүй ({owing.length})</button>
              <button type="button" className={`${same(cargos) ? 'btn' : 'btn-ghost'} btn-sm`} onClick={() => setPicked(new Set(cargos.map(c => c.id)))}>Бүгд ({cargos.length})</button>
            </div>
            <div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input className="input" placeholder="Карго хайх…" value={q} onChange={e => setQ(e.target.value)} />
                {picked.size > 0 && <button type="button" className="btn-ghost btn-sm" style={{ whiteSpace: 'nowrap' }} onClick={() => setPicked(new Set())}>Цуцлах</button>}
              </div>
              <div className="eb-cargos eb-pick">
                {shown.map(c => (
                  <label key={c.id}>
                    <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                    <span>{c.name}<em>{c.group}</em></span>
                    {unreachable(c) && <BellOff size={14} aria-label="Мэдэгдэл хүрэхгүй" />}
                    {debts[c.id] && <small>{debts[c.id].count} · ₮{debts[c.id].unpaid.toLocaleString('en-US')}</small>}
                  </label>
                ))}
                {!shown.length && <small style={{ color: 'var(--muted)', padding: '0.5rem' }}>Олдсонгүй</small>}
              </div>
              {silent > 0 && <small style={{ color: 'var(--muted)', display: 'inline-flex', gap: '0.3rem', marginTop: '0.35rem' }}><BellOff size={14} /> {silent} карго мэдэгдлээ асаагаагүй, имэйлгүй — AiCargo-гоо нээхэд л харна.</small>}
            </div>
            <label>Мэдэгдэл<textarea className="input" rows={3} maxLength={500} value={text} onChange={e => setText(e.target.value)} /></label>
            <label className="eb-check"><input type="checkbox" checked={withDebt} onChange={e => setWithDebt(e.target.checked)} /> Карго бүрийн төлөөгүй дүнг нь хамт бичих</label>
            <button type="button" className="btn" disabled={busy || !picked.size} onClick={() => void send()}>{busy ? 'Илгээж байна…' : `${picked.size} каргод илгээх`}</button>
          </>
        )}
      </div>
    </div>
  )
}
