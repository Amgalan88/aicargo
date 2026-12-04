'use client'
// Хэрэглэгчдийн QPay төлбөр: хүргэх ачаа, шалгах төлбөр, төлөгдсөн жагсаалт, тохиргоо.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Check, ChevronDown, Clock, Phone, Plus, X, Truck, TriangleAlert } from 'lucide-react'
import { departParts, splitTimes } from '@/lib/delivery-time'

interface Payment {
  id: number; userName: string; phone: string; kind: string; status: string
  items: { id: number; trackCode: string; description?: string | null; price: number; deliveryFee?: number | null }[]
  goodsMnt: number; deliveryMnt: number; amount: number; address: string | null; note: string | null; bylInvoiceId: number | null
  paidAt: string | null; departAt: string | null; decidedAt: string | null; decidedByName: string | null
}
interface Data { canEdit: boolean; settings: { enabled: boolean; deliveryFee: number | null; deliveryPct: number; deliveryTimes: string }; todo: Payment[]; done: Payment[] }

const tg = (n: number) => '₮' + n.toLocaleString('en-US')
const when = (iso: string | null) => { if (!iso) return ''; const d = new Date(new Date(iso).getTime() + 8 * 3600_000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}` }
const departLabel = (iso: string) => { const d = departParts(iso); return `Гарах цаг: ${d.day === 0 ? 'өнөөдөр' : d.day === 1 ? 'маргааш' : d.date} ${d.time}` }

export default function PaymentsPage() {
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [enabled, setEnabled] = useState(false)
  const [fee, setFee] = useState('')
  const [pct, setPct] = useState('')
  const [times, setTimes] = useState<string[]>([])
  const [busy, setBusy] = useState<number | 'save' | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/payments')
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { setErr(d.error || 'Ачаалж чадсангүй'); return null }
    setData(d)
    return d as Data
  }, [])
  useEffect(() => {
    load().then(d => { if (d) { setEnabled(d.settings.enabled); setFee(d.settings.deliveryFee?.toString() ?? ''); setPct(d.settings.deliveryPct ? String(d.settings.deliveryPct) : ''); setTimes(splitTimes(d.settings.deliveryTimes)) } })
    // Хуудас нээлттэй байхад шинэ төлбөр өөрөө гарч ирнэ
    const id = setInterval(() => { if (!document.hidden) load() }, 20_000)
    return () => clearInterval(id)
  }, [load])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy('save')
    const res = await fetch('/api/admin/payments', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, deliveryFee: fee === '' ? null : Number(fee), deliveryPct: Number(pct), deliveryTimes: times }) })
    setBusy(null)
    if (!res.ok) { toast.error((await res.json().catch(() => ({}))).error || 'Хадгалж чадсангүй'); return }
    toast.success('Хадгаллаа')
    setTimes(splitTimes((await res.json()).settings.deliveryTimes))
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

  // Дарахад ачаа бүрийн тайлбар, үнэ, төлбөрийн бүх мэдээлэл дэлгэгдэнэ
  const card = (p: Payment) => {
    const discount = Math.round(p.items.reduce((n, i) => n + i.price, 0)) - p.goodsMnt
    const open = p.status === 'TO_DELIVER' || p.status === 'REVIEW'
    return (
      <div key={p.id} className={`card qa-card${p.status === 'REVIEW' ? ' warn' : ''}`}>
        <details>
          <summary>
            <span className="qa-top"><b>{p.userName}</b><span>{p.phone}</span><span className="qa-amt">{tg(p.amount)}</span></span>
            <span className="qa-sub"><ChevronDown size={15} />{p.items.length} ачаа · {p.kind === 'DELIVERY' ? 'хүргэлт' : 'өөрөө авах'} · {when(p.paidAt)}</span>
          </summary>
          <div className="qa-detail">
            {p.items.map(i => (
              <div key={i.id} className="qa-item"><span>{i.description || 'Тайлбаргүй'}<small>{i.trackCode}{p.kind === 'DELIVERY' && i.deliveryFee != null && ` · хүргэлт ${tg(i.deliveryFee)}`}</small></span><b>{tg(i.price)}</b></div>
            ))}
            <div><span>Ачааны дүн</span><span>{tg(p.goodsMnt + Math.max(0, discount))}</span></div>
            {discount > 0 && <div><span>Хөнгөлөлт</span><span>−{tg(discount)}</span></div>}
            {p.kind === 'DELIVERY' && <div><span>Хүргэлт</span><span>{tg(p.deliveryMnt)}</span></div>}
            <div className="qa-sum"><b>Нийт төлсөн</b><b>{tg(p.amount)}</b></div>
            <div><span>Төлсөн</span><span>{when(p.paidAt)}</span></div>
            <div><span>Төлбөрийн дугаар</span><span>№{p.id}{p.bylInvoiceId ? ` · Byl ${p.bylInvoiceId}` : ''}</span></div>
            {p.decidedAt && <div><span>{p.status === 'DELIVERED' ? 'Хүргэсэн' : 'Шийдсэн'}</span><span>{p.decidedByName} · {when(p.decidedAt)}</span></div>}
          </div>
        </details>
        {p.address && <p className="qa-addr"><Truck size={15} />{p.address}</p>}
        {p.status === 'TO_DELIVER' && p.departAt && <p className={`qa-addr${new Date(p.departAt) < new Date() ? ' late' : ''}`}><Clock size={15} />{departLabel(p.departAt)}</p>}
        {p.note && <p className="qa-warn"><TriangleAlert size={15} />{p.note}.{open && ' Ачааг нь олгох эсвэл мөнгийг нь буцаагаад «Шийдсэн» дарна уу.'}</p>}
        {open && (
          <div className="qa-foot">
            <a className="btn-ghost btn-sm" href={`tel:${p.phone}`}><Phone size={15} />Залгах</a>
            <button type="button" className="btn btn-sm" disabled={busy === p.id} onClick={() => finish(p)}><Check size={15} />{p.status === 'REVIEW' ? 'Шийдсэн' : 'Хүргэсэн'}</button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="page-wide">
      <h1 className="section-title" style={{ marginBottom: '0.9rem' }}>QPay төлбөр</h1>
      {data.canEdit && (
        <form className="card qa-set" onSubmit={save}>
          <label className="qa-switch">Хэрэглэгч QPay-ээр төлөх
            <button type="button" role="switch" aria-checked={enabled} aria-label="Хэрэглэгч QPay-ээр төлөх" className={`switch${enabled ? ' on' : ''}`} onClick={() => setEnabled(v => !v)}><span /></button>
          </label>
          <label className="qa-fee">Хүргэлт, ачааны дүнгийн %
            <input className="input" inputMode="numeric" placeholder="0" value={pct} onChange={e => setPct(e.target.value.replace(/\D/g, '').slice(0, 3))} />
          </label>
          <label className="qa-fee">Хүргэлтийн доод үнэ ₮
            <input className="input" inputMode="numeric" placeholder="хоосон бол хүргэлтгүй" value={fee} onChange={e => setFee(e.target.value.replace(/\D/g, '').slice(0, 7))} />
          </label>
          <fieldset className="qa-times">
            <legend>Хүргэлт гарах цаг{times.length > 0 && `, өдөрт ${times.length} удаа`}</legend>
            {times.map((t, i) => (
              <span key={i}>
                <input className="input" type="time" required aria-label={`${i + 1}-р хүргэлт гарах цаг`} value={t} onChange={e => setTimes(l => l.map((x, j) => (j === i ? e.target.value : x)))} />
                <button type="button" aria-label="Цаг хасах" onClick={() => setTimes(l => l.filter((_, j) => j !== i))}><X size={16} /></button>
              </span>
            ))}
            {times.length < 12 && <button type="button" className="btn-ghost btn-sm" onClick={() => setTimes(l => [...l, l.length ? '' : '17:00'])}><Plus size={15} />Цаг нэмэх</button>}
          </fieldset>
          <button className="btn btn-sm" disabled={busy === 'save'}>Хадгалах</button>
          <p className="qa-none">Том ачааны хүргэлтийн үнийг «Ирсэн» хэсэгт ачаагаа бүртгэх эсвэл засахдаа гараар бичнэ.</p>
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
