'use client'
// Ирсэн ачааны төлбөрөө QPay-ээр төлөх: өөрөө авах эсвэл хүргүүлэх. Каргод өөрийн Byl төсөл холбогдсон үед л гарна.
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Clock, Loader2, QrCode, Truck, X } from 'lucide-react'
import { toast } from 'sonner'
import type { UserLang } from '@/lib/user-i18n'
import { deliveryFeeFor, type DeliveryRate } from '@/lib/delivery-fee'
import { departParts, nextDeparture, splitTimes } from '@/lib/delivery-time'

export interface PayableShipment { id: number; trackCode: string; description: string | null; price: number; deliveryFee: number | null }
interface Payment { id: number; kind: string; status: string; amount: number; count: number; address: string | null; phone: string; departAt: string | null }
type Kind = 'PICKUP' | 'DELIVERY'

const TXT = {
  mn: {
    pay: 'QPay-ээр төлж авах', deliver: 'Хүргүүлэх', payHead: 'Ачаагаа төлж авах', deliverHead: 'Ачаагаа хүргүүлэх',
    goods: 'Ачаа', fee: 'Хүргэлт', min: 'багадаа', times: 'Хүргэлт өдөрт {n} удаа гарна', next: 'Одоо төлбөл {d} гарна', leaves: 'Хүргэлт {d} гарна', today: 'өнөөдөр {t}-д', tomorrow: 'маргааш {t}-д', total: 'Нийт', address: 'Хүргүүлэх хаяг', addressPh: 'Хороолол, байр, орц, тоот', phone: 'Холбогдох утас',
    warn: 'Карго дээр ачаагаа авах үедээ төлнө үү. Төлмөгц «Авсан» төлөвт орно.', submit: 'QPay-ээр төлөх', close: 'Хаах', pcs: 'ш',
    paid: 'Төлбөр орлоо', delivering: 'Хүргэлтэд бэлдэж байна', review: 'Төлбөр орсон, карго шалгаж байна', error: 'Алдаа гарлаа. Дахин оролдоно уу', noPrice: 'ачааны үнэ ороогүй тул жагсаалтад алга',
  },
  en: {
    pay: 'Pay with QPay', deliver: 'Get delivery', payHead: 'Pay and pick up', deliverHead: 'Get it delivered',
    goods: 'Parcels', fee: 'Delivery', min: 'min', times: 'Deliveries leave {n}× a day', next: 'Pay now and it leaves {d}', leaves: 'Leaves {d}', today: 'today at {t}', tomorrow: 'tomorrow at {t}', total: 'Total', address: 'Delivery address', addressPh: 'District, building, entrance, door', phone: 'Contact phone',
    warn: 'Pay when you are at the cargo to collect. Parcels are marked picked up once paid.', submit: 'Pay with QPay', close: 'Close', pcs: 'pcs',
    paid: 'Payment received', delivering: 'Preparing delivery', review: 'Paid, the cargo is checking it', error: 'Something went wrong. Try again', noPrice: 'parcels have no price yet and are not listed',
  },
  cn: {
    pay: 'QPay 付款取货', deliver: '送货上门', payHead: '付款取货', deliverHead: '送货上门',
    goods: '包裹', fee: '送货费', min: '最低', times: '每天送货 {n} 次', next: '现在付款，{d}发出', leaves: '{d}发出', today: '今天 {t} ', tomorrow: '明天 {t} ', total: '合计', address: '送货地址', addressPh: '小区、楼号、单元、门牌', phone: '联系电话',
    warn: '请在货运点取货时付款。付款后状态变为已取货。', submit: 'QPay 付款', close: '关闭', pcs: '件',
    paid: '付款成功', delivering: '正在准备送货', review: '已付款，货运正在核对', error: '出错了，请重试', noPrice: '个包裹尚无价格，未列出',
  },
} satisfies Record<UserLang, Record<string, string>>

const tg = (n: number) => `${Math.round(n).toLocaleString('en-US')}₮`
const PENDING_KEY = 'qpay-pending'

export default function PayPanel({ shipments, unpriced, rate, lang, userPhone, onPaid }: {
  shipments: PayableShipment[]; unpriced: number; rate: DeliveryRate & { deliveryTimes: string }; lang: UserLang; userPhone: string; onPaid: () => void
}) {
  const t = TXT[lang]
  const router = useRouter()
  const [kind, setKind] = useState<Kind | null>(null)
  const [off, setOff] = useState<Set<number>>(new Set())
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState(userPhone)
  const [busy, setBusy] = useState(false)
  // Сервер өөр дүн буцаавал (хөнгөлөлт, үнэ өөрчлөгдсөн) түүнийг харуулж, дахин дарахад л төлнө
  const [quoted, setQuoted] = useState<{ total: number; fee: number } | null>(null)
  const [payments, setPayments] = useState<Payment[]>([])

  // Төлбөрийн хуудаснаас буцаж ирэхэд төлбөр орсныг шалгана
  const check = useCallback(async () => {
    let pending: string | null = null
    try { pending = localStorage.getItem(PENDING_KEY) } catch {}
    const d = await fetch(`/api/pay${pending ? '?check=1' : ''}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null)
    if (!d) return
    const items: Payment[] = d.items
    setPayments(items)
    const last = items.find(p => p.address)
    if (last) setAddress(a => a || last.address!)
    if (pending && items.some(p => String(p.id) === pending && p.status !== 'PENDING' && p.status !== 'PAID')) {
      try { localStorage.removeItem(PENDING_KEY) } catch {}
      toast.success(TXT[lang].paid)
      setKind(null)
      onPaid()
      router.refresh()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, router])
  useEffect(() => {
    check()
    const again = () => { if (!document.hidden) { setBusy(false); check() } }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('pageshow', again)
    return () => { document.removeEventListener('visibilitychange', again); window.removeEventListener('pageshow', again) }
  }, [check])

  const chosen = shipments.filter(s => !off.has(s.id))
  const goods = Math.round(chosen.reduce((n, s) => n + s.price, 0))
  const fee = quoted?.fee ?? (kind === 'DELIVERY' && chosen.length ? deliveryFeeFor(chosen, rate) : 0)
  const total = quoted?.total ?? goods + fee
  const open = (k: Kind) => { setKind(k); setOff(new Set()); setQuoted(null) }
  const toggle = (id: number) => { setQuoted(null); setOff(o => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n }) }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await fetch('/api/pay', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, shipmentIds: chosen.map(s => s.id), address, phone, expectedTotal: total }),
    }).catch(() => null)
    const d = await res?.json().catch(() => null)
    if (res?.ok && d?.url) {
      try { localStorage.setItem(PENDING_KEY, String(d.id)) } catch {}
      window.location.href = d.url
      return
    }
    setBusy(false)
    if (typeof d?.total === 'number') setQuoted({ total: d.total, fee: d.fee ?? 0 })
    if (d?.paid || d?.stale) { setKind(null); onPaid(); check() }
    toast.error(d?.error || t.error)
  }

  const times = splitTimes(rate.deliveryTimes)
  const depart = (d: Date | string) => { const x = departParts(d); return x.day === 0 ? t.today.replace('{t}', x.time) : x.day === 1 ? t.tomorrow.replace('{t}', x.time) : `${x.date} ${x.time}` }
  const upcoming = kind === 'DELIVERY' ? nextDeparture(rate.deliveryTimes) : null

  const active = payments.filter(p => p.status === 'TO_DELIVER' || p.status === 'REVIEW')
  return (
    <>
      {active.map(p => (
        <div key={p.id} className={`qp-active${p.status === 'REVIEW' ? ' warn' : ''}`}>
          {p.status === 'REVIEW' ? <QrCode size={18} /> : <Truck size={18} />}
          <div><b>{p.status === 'REVIEW' ? t.review : t.delivering}</b><small>{p.count} {t.pcs} · {tg(p.amount)}{p.address ? ` · ${p.address}` : ''}</small>{p.status === 'TO_DELIVER' && p.departAt && new Date(p.departAt) > new Date() && <small>{t.leaves.replace('{d}', depart(p.departAt))}</small>}</div>
        </div>
      ))}
      {shipments.length > 0 && (
        <div className="qp-btns">
          <button type="button" className="btn" onClick={() => open('PICKUP')}><QrCode size={17} />{t.pay}</button>
          {rate.deliveryFee != null && <button type="button" className="btn-ghost" onClick={() => open('DELIVERY')}><Truck size={17} />{t.deliver}</button>}
        </div>
      )}
      {kind && (
        <div className="ins-bg" onClick={() => !busy && setKind(null)}>
          <form className="ins qp" role="dialog" aria-modal="true" aria-label={kind === 'DELIVERY' ? t.deliverHead : t.payHead} onClick={e => e.stopPropagation()} onSubmit={submit}>
            <div className="ins-head">
              <b>{kind === 'DELIVERY' ? t.deliverHead : t.payHead}</b>
              <button type="button" className="ins-x" aria-label={t.close} onClick={() => setKind(null)}><X size={18} /></button>
            </div>
            {upcoming && (
              <p className="qp-when"><Clock size={18} /><span><b>{t.next.replace('{d}', depart(upcoming))}</b><small>{t.times.replace('{n}', String(times.length))}: {times.join(', ')}</small></span></p>
            )}
            <div className="qp-list">
              {shipments.map(s => (
                <label key={s.id}>
                  <input type="checkbox" checked={!off.has(s.id)} onChange={() => toggle(s.id)} />
                  <span>{s.description?.trim() || s.trackCode}{s.description?.trim() && <small>{s.trackCode}</small>}{kind === 'DELIVERY' && s.deliveryFee != null && <small>{t.fee} {tg(s.deliveryFee)}</small>}</span>
                  <b>{tg(s.price)}</b>
                </label>
              ))}
            </div>
            {unpriced > 0 && <p className="qp-note">{unpriced} {t.noPrice}</p>}
            {kind === 'DELIVERY' && (
              <div className="qp-fields">
                <label>{t.address}<textarea className="input" rows={2} required minLength={5} maxLength={300} placeholder={t.addressPh} value={address} onChange={e => setAddress(e.target.value)} /></label>
                <label>{t.phone}<input className="input" inputMode="numeric" required pattern="\d{8}" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 8))} /></label>
              </div>
            )}
            <div className="qp-sum">
              <div><span>{t.goods} · {chosen.length} {t.pcs}</span><span>{tg(total - fee)}</span></div>
              {kind === 'DELIVERY' && <div><span>{t.fee}{rate.deliveryPct > 0 && chosen.every(s => s.deliveryFee == null) && ` · ${rate.deliveryPct}%${rate.deliveryFee ? `, ${t.min} ${tg(rate.deliveryFee)}` : ''}`}</span><span>{tg(fee)}</span></div>}
              <div className="qp-total"><span>{t.total}</span><b>{tg(total)}</b></div>
            </div>
            {kind === 'PICKUP' && <p className="qp-note">{t.warn}</p>}
            <button className="btn qp-go" disabled={busy || !chosen.length}>{busy ? <Loader2 size={17} className="spin" /> : <QrCode size={17} />}{t.submit}</button>
          </form>
        </div>
      )}
    </>
  )
}
