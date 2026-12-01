'use client'
// Super admin: карго нээх хүсэлтүүд — дансаар шилжүүлснийг шалгаж баталгаажуулах, хаяг давхацсаныг шинэ хаягаар нээх.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { confirmAsync } from '@/app/components/ConfirmDialog'

type Item = {
  id: number; reference: string; kind: 'SIGNUP' | 'EXTRA'; method: 'QPAY' | 'BANK'; status: string; amount: number
  slug: string; cargoName: string; person: { name: string | null; phone: string | null } | null
  fromCargo: { name: string; slug: string } | null; cargo: { name: string; slug: string } | null
  note: string | null; decidedByName: string | null; paidAt: string | null; createdAt: string
}

const tg = (n: number) => '₮' + n.toLocaleString('en-US')
const LABEL: Record<string, string> = {
  PENDING: 'Төлбөр хүлээж байна', AWAITING_APPROVAL: 'Баталгаажуулах', DONE: 'Нээгдсэн', EXPIRED: 'Хугацаа дууссан',
  REJECTED: 'Татгалзсан', CONFLICT: 'Төлсөн · хаяг давхацсан',
}
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function PurchaseRequests() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [slugs, setSlugs] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const load = useCallback(() => fetch('/api/super/purchases').then(r => (r.ok ? r.json() : null)).then(d => d && setItems(d.items)).catch(() => {}), [])
  useEffect(() => { load() }, [load])
  if (!items) return null

  const action = items.filter(i => i.status === 'AWAITING_APPROVAL' || i.status === 'CONFLICT' || (i.method === 'BANK' && i.status === 'PENDING'))
  const list = showAll ? items : action
  if (!items.length) return null

  async function decide(i: Item, act: 'approve' | 'reject') {
    const msg = act === 'approve'
      ? (i.status === 'CONFLICT'
        ? `${i.reference}: «${i.cargoName}»-г ${slugs[i.id] || i.slug}.aicargo.mn хаягаар нээх үү?`
        : i.method === 'QPAY'
          ? `${i.reference}: QPay төлбөр системд бүртгэгдээгүй байна. ${tg(i.amount)} орсныг өөрөө шалгасан уу? Баталгаажуулмагц «${i.cargoName}» (${i.slug}.aicargo.mn) нээгдэнэ.`
          : `${i.reference}: ${tg(i.amount)} дансанд орсныг шалгасан уу? Баталгаажуулмагц «${i.cargoName}» (${i.slug}.aicargo.mn) нээгдэнэ.`)
      : `${i.reference}: «${i.cargoName}» хүсэлтийг татгалзах уу? Хаяг чөлөөлөгдөнө.`
    if (!await confirmAsync({ title: act === 'approve' ? 'Баталгаажуулах' : 'Татгалзах', message: msg, confirmLabel: act === 'approve' ? 'Баталгаажуулах' : 'Татгалзах', danger: act === 'reject' })) return
    setBusy(i.id)
    const res = await fetch('/api/super/purchases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: i.id, action: act, slug: slugs[i.id] || undefined }) }).catch(() => null)
    const d = await res?.json().catch(() => ({}))
    setBusy(null)
    if (!res?.ok) { toast.error(d?.error || 'Алдаа гарлаа'); return }
    toast.success(act === 'approve' ? 'Карго нээгдлээ' : 'Татгалзлаа')
    load()
  }

  return (
    <section className="card" style={{ padding: '1rem 1.1rem', marginBottom: '1.5rem', display: 'grid', gap: '0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: '1rem' }}>Карго нээх хүсэлт {action.length > 0 && <span style={{ color: 'var(--accent)' }}>({action.length} хүлээгдэж байна)</span>}</h2>
        <button type="button" className="btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setShowAll(v => !v)}>{showAll ? 'Зөвхөн хүлээгдэж буй' : `Бүгд (${items.length})`}</button>
      </div>
      {list.length === 0 && <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.85rem' }}>Хүлээгдэж буй хүсэлт алга.</p>}
      {list.map(i => (
        <div key={i.id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '0.7rem 0.85rem', display: 'grid', gap: '0.45rem', fontSize: '0.85rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'baseline' }}>
            <b>{i.cargoName}</b>
            <span style={{ color: 'var(--muted)' }}>{i.slug}.aicargo.mn</span>
            <span style={{ marginLeft: 'auto', fontWeight: 700, color: i.status === 'DONE' ? 'var(--green)' : 'var(--accent)' }}>{LABEL[i.status] ?? i.status}</span>
          </div>
          <div style={{ color: 'var(--muted)', lineHeight: 1.6 }}>
            {i.reference} · {i.kind === 'SIGNUP' ? 'Шинэ бүртгэл' : `Нэмэлт карго${i.fromCargo ? ` (${i.fromCargo.name})` : ''}`} · {i.method === 'BANK' ? 'Данс' : 'QPay'} · <b style={{ color: 'var(--text)' }}>{tg(i.amount)}</b>
            <br />{i.person?.name ?? '—'} · {i.person?.phone ?? '—'} · {when(i.createdAt)}{i.decidedByName ? ` · ${i.decidedByName}` : ''}{i.note ? ` · ${i.note}` : ''}
          </div>
          {(i.status === 'AWAITING_APPROVAL' || i.status === 'CONFLICT' || i.status === 'PENDING' || i.status === 'EXPIRED') && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              {i.status === 'CONFLICT' && (
                <input className="input" style={{ maxWidth: 200, padding: '0.35rem 0.6rem' }} placeholder="шинэ хаяг" value={slugs[i.id] ?? ''}
                  onChange={e => setSlugs(s => ({ ...s, [i.id]: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))} />
              )}
              <button type="button" className="btn btn-sm" disabled={busy === i.id} onClick={() => decide(i, 'approve')}>{i.status === 'CONFLICT' ? 'Шинэ хаягаар нээх' : i.method === 'QPAY' ? 'Төлбөр орсон — нээх' : 'Баталгаажуулах'}</button>
              {i.status !== 'CONFLICT' && <button type="button" className="btn-ghost btn-sm" disabled={busy === i.id} onClick={() => decide(i, 'reject')}>{i.method === 'QPAY' ? 'Цуцлах' : 'Татгалзах'}</button>}
            </div>
          )}
        </div>
      ))}
    </section>
  )
}
