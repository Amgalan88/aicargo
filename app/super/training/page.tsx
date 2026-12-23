'use client'
// Super admin: сургалтад бүртгүүлэгчид. Цаг бүрээр; төлсөн утсуудыг хуулж мэдээлэл явуулна.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Copy, RefreshCw } from 'lucide-react'
import { PAST_TRAININGS, TRAINING, shortDate } from '@/lib/training-info'

type Item = { id: number; phone: string; status: string; amount: number; paidAt: string | null; createdAt: string }
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

const TABS = [...TRAINING.sessions.map(s => ({ key: s.key, label: `${shortDate(s)} ${s.timeLabel} ${s.mode === 'online' ? 'онлайн' : 'танхим'}`, seats: s.seats })), ...PAST_TRAININGS.map(p => ({ ...p, seats: null }))]

export default function TrainingAdmin() {
  const [event, setEvent] = useState(TABS[0].key)
  const tab = TABS.find(t => t.key === event)!
  const [items, setItems] = useState<Item[] | null>(null)
  const [loading, setLoading] = useState(false)
  const load = (ev = event) => { setLoading(true); return fetch(`/api/super/training?event=${ev}`).then(r => r.json()).then(d => { if (d.event === ev) setItems(d.items ?? []) }).catch(() => {}).finally(() => setLoading(false)) }
  useEffect(() => {
    let on = true
    const run = () => fetch(`/api/super/training?event=${event}`).then(r => r.json()).then(d => { if (on) setItems(d.items ?? []) }).catch(() => {})
    setItems(null); void run()
    const t = setInterval(run, 30_000)
    return () => { on = false; clearInterval(t) }
  }, [event])
  const paid = (items ?? []).filter(i => i.status === 'PAID')
  const pending = (items ?? []).filter(i => i.status !== 'PAID')
  const copy = (list: Item[]) => navigator.clipboard.writeText(list.map(i => i.phone).join(', ')).then(() => toast.success(`${list.length} дугаар хуулагдлаа`)).catch(() => toast.error('Хуулж чадсангүй'))

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <h1 className="section-title" style={{ margin: 0 }}>Сургалт: {TRAINING.title}</h1>
        <button type="button" className="btn-ghost btn-sm" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Шинэчлэх</button>
      </div>
      <p style={{ color: 'var(--muted)', marginBottom: '1rem' }}>{TRAINING.format} · онлайн сургалтын линкийг {TRAINING.linkAt}-д SMS-ээр · бүртгэл: <b>aicargo.mn/surgalt-burtgel</b></p>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        {TABS.map(t => <button key={t.key} type="button" aria-pressed={t.key === event} className={`${t.key === event ? 'btn' : 'btn-ghost'} btn-sm`} onClick={() => setEvent(t.key)}>{t.label}</button>)}
      </div>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        <div className="card" style={{ padding: '0.9rem 1.2rem' }}><small style={{ color: 'var(--muted)' }}>Төлсөн</small><div style={{ fontSize: '1.6rem', fontWeight: 800 }}>{paid.length}{tab.seats != null && <small style={{ fontSize: '0.9rem', color: 'var(--muted)' }}> / {tab.seats}</small>}</div></div>
        <div className="card" style={{ padding: '0.9rem 1.2rem' }}><small style={{ color: 'var(--muted)' }}>Орлого</small><div style={{ fontSize: '1.6rem', fontWeight: 800 }}>₮{paid.reduce((s, i) => s + i.amount, 0).toLocaleString('en-US')}</div></div>
        <div className="card" style={{ padding: '0.9rem 1.2rem' }}><small style={{ color: 'var(--muted)' }}>Төлөөгүй</small><div style={{ fontSize: '1.6rem', fontWeight: 800 }}>{pending.length}</div></div>
      </div>
      <button type="button" className="btn" disabled={!paid.length} onClick={() => copy(paid)} style={{ marginBottom: '1rem' }}><Copy size={16} />Төлсөн {paid.length} дугаарыг хуулах</button>
      {items === null ? <p className="empty">Ачаалж байна…</p> : !items.length ? <p className="empty">Одоогоор бүртгүүлэгч алга.</p> : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {[...paid, ...pending].map(i => (
            <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.7rem 1rem', borderBottom: '1px solid var(--border)' }}>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{i.phone}</b>
              <span style={{ fontSize: '0.82rem', color: 'var(--muted)', flex: 1 }}>{when(i.paidAt ?? i.createdAt)}</span>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '0.2rem 0.6rem', borderRadius: 20, background: i.status === 'PAID' ? 'color-mix(in srgb, var(--green) 14%, transparent)' : 'var(--surface2)', color: i.status === 'PAID' ? 'var(--green)' : 'var(--muted)' }}>{i.status === 'PAID' ? 'Төлсөн' : 'Төлөөгүй'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
