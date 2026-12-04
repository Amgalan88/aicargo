'use client'
// Хэрэглэгчдийн QPay төлбөр: хүргэх ачаа, шалгах төлбөр, төлөгдсөн жагсаалт, тохиргоо.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Check, Truck, TriangleAlert } from 'lucide-react'

interface Payment {
  id: number; userName: string; phone: string; kind: string; status: string
  items: { id: number; trackCode: string; price: number }[]
  goodsMnt: number; deliveryMnt: number; amount: number; address: string | null; note: string | null
  paidAt: string | null; decidedAt: string | null; decidedByName: string | null
}
interface Data { canEdit: boolean; settings: { enabled: boolean; deliveryFee: number | null }; todo: Payment[]; done: Payment[] }

const tg = (n: number) => '₮' + n.toLocaleString('en-US')
const when = (iso: string | null) => { if (!iso) return ''; const d = new Date(new Date(iso).getTime() + 8 * 3600_000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}` }

export default function PaymentsPage() {
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [enabled, setEnabled] = useState(false)
  const [fee, setFee] = useState('')
  const [busy, setBusy] = useState<number | 'save' | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/payments')
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { setErr(d.error || 'Ачаалж чадсангүй'); return null }
    setData(d)
    return d as Data
  }, [])
  useEffect(() => {
    load().then(d => { if (d) { setEnabled(d.settings.enabled); setFee(d.settings.deliveryFee?.toString() ?? '') } })
    // Хуудас нээлттэй байхад шинэ төлбөр өөрөө гарч ирнэ
    const id = setInterval(() => { if (!document.hidden) load() }, 20_000)
    return () => clearInterval(id)
  }, [load])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy('save')
    const res = await fetch('/api/admin/payments', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, deliveryFee: fee === '' ? null : Number(fee) }) })
    setBusy(null)
    if (!res.ok) { toast.error((await res.json().catch(() => ({}))).error || 'Хадгалж чадсангүй'); return }
    toast.success('Хадгаллаа')
    load()
  }
  async function finish(p: Payment) {
    setBusy(p.id)
    const res = await fetch('/api/admin/payments', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }) })
    setBusy(null)
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error || 'Алдаа гарлаа')
    else toast.success(p.status === 'REVIEW' ? 'Шийдсэн' : 'Хүргэсэн')
    load()
    window.dispatchEvent(new Event('admin-counts-refresh'))
  }

  if (!data) return <p className="empty">{err || 'Ачаалж байна…'}</p>
  const needle = q.trim().toUpperCase()
  const done = data.done.filter(p => !needle || p.phone.includes(needle) || p.userName.toUpperCase().includes(needle) || p.items.some(i => i.trackCode.toUpperCase().includes(needle)))

  const card = (p: Payment) => (
    <div key={p.id} className={`card qa-card${p.status === 'REVIEW' ? ' warn' : ''}`}>
      <div className="qa-top">
        <b>{p.userName}</b><a href={`tel:${p.phone}`}>{p.phone}</a>
        <span className="qa-amt">{tg(p.amount)}</span>
      </div>
      {p.address && <p className="qa-addr"><Truck size={15} />{p.address}</p>}
      {p.note && <p className="qa-warn"><TriangleAlert size={15} />{p.note}. Ачааг нь олгох эсвэл мөнгийг нь буцаагаад «Шийдсэн» дарна уу.</p>}
      <p className="qa-codes">{p.items.map(i => i.trackCode).join(', ')}</p>
      <div className="qa-foot">
        <small>{when(p.paidAt)} төлсөн · {p.items.length} ачаа{p.deliveryMnt ? ` · хүргэлт ${tg(p.deliveryMnt)}` : p.status === 'DONE' ? ' · өөрөө авсан' : ''}{p.decidedByName ? ` · ${p.status === 'DELIVERED' ? 'хүргэсэн' : 'шийдсэн'}: ${p.decidedByName}` : ''}</small>
        {(p.status === 'TO_DELIVER' || p.status === 'REVIEW') && (
          <button type="button" className="btn btn-sm" disabled={busy === p.id} onClick={() => finish(p)}><Check size={15} />{p.status === 'REVIEW' ? 'Шийдсэн' : 'Хүргэсэн'}</button>
        )}
      </div>
    </div>
  )

  return (
    <div className="page-wide">
      <h1 className="section-title" style={{ marginBottom: '0.9rem' }}>QPay төлбөр</h1>
      {data.canEdit && (
        <form className="card qa-set" onSubmit={save}>
          <label className="qa-switch">Хэрэглэгч QPay-ээр төлөх
            <button type="button" role="switch" aria-checked={enabled} aria-label="Хэрэглэгч QPay-ээр төлөх" className={`switch${enabled ? ' on' : ''}`} onClick={() => setEnabled(v => !v)}><span /></button>
          </label>
          <label className="qa-fee">Нэг хүргэлтийн үнэ ₮
            <input className="input" inputMode="numeric" placeholder="хоосон бол хүргэлтгүй" value={fee} onChange={e => setFee(e.target.value.replace(/\D/g, '').slice(0, 7))} />
          </label>
          <button className="btn btn-sm" disabled={busy === 'save'}>Хадгалах</button>
        </form>
      )}
      <h2 className="qa-h">Хийх ажил{data.todo.length ? ` (${data.todo.length})` : ''}</h2>
      {data.todo.length ? <div className="qa-list">{data.todo.map(card)}</div> : <p className="qa-none">Хүргэх ачаа алга</p>}
      <h2 className="qa-h">Төлөгдсөн</h2>
      <input className="input qa-q" placeholder="Утас, нэр, трак кодоор хайх" value={q} onChange={e => setQ(e.target.value)} />
      {done.length ? <div className="qa-list">{done.map(card)}</div> : <p className="qa-none">{needle ? 'Олдсонгүй' : 'Төлбөр хараахан ороогүй'}</p>}
    </div>
  )
}
