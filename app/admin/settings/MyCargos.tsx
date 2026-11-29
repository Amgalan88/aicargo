'use client'
// Тохиргоо → «Миний каргонууд»: эзэмшигч өөр карго нээнэ (нэг дугаар, нэг нууц үгээр бүгдийг удирдана).
// Нээх төлбөр ₮770,000 (эхний сар багтсан): QPay — төлмөгц автоматаар нээгдэнэ; данс — «Төлбөр төлсөн» → баталгаажуулсны дараа нээгдэнэ.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { cargoHostUrl } from '@/lib/cargo-url'
import { confirmAsync } from '@/app/components/ConfirmDialog'

type Owned = { id: number; name: string; slug: string; home: boolean }
type Purchase = { id: number; method: 'QPAY' | 'BANK'; status: string; slug: string; name: string; url: string | null; reference: string; note: string | null }
type Info = {
  cargos: Owned[]; currentId: number; max: number; pricePerMonth: number; openPrice: number; days: number
  bank: { name: string; account: string; holder: string }; qpay: boolean; purchases: Purchase[]
}

const tg = (n: number) => '₮' + n.toLocaleString('en-US')
const STATUS: Record<string, string> = {
  PENDING: 'Төлбөр хүлээж байна', AWAITING_APPROVAL: 'Баталгаажуулалт хүлээж байна',
  EXPIRED: 'Хугацаа дууссан', REJECTED: 'Татгалзсан', CONFLICT: 'Төлбөр орсон — бид холбогдоно',
}

export default function MyCargos() {
  const [info, setInfo] = useState<Info | null>(null)
  const [host, setHost] = useState('')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugMsg, setSlugMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [copy, setCopy] = useState(true)
  const [method, setMethod] = useState<'QPAY' | 'BANK'>('QPAY')
  const [password, setPassword] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => fetch('/api/admin/cargos').then(r => (r.ok ? r.json() : null)).then((d: Info | null) => {
    setInfo(prev => {
      // QPay төлбөр орж шинэ карго нээгдсэн бол мэдэгдэнэ
      if (prev && d && d.cargos.length > prev.cargos.length) toast.success('Төлбөр орлоо — шинэ карго нээгдлээ')
      return d
    })
  }).catch(() => {}), [])
  useEffect(() => { setHost(window.location.host); load() }, [load])

  // QPay төлбөр хүлээж буй хүсэлт байвал 5 сек тутам шалгана
  const waitingQpay = !!info?.purchases.some(p => p.method === 'QPAY' && p.status === 'PENDING')
  useEffect(() => {
    if (!waitingQpay) return
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [waitingQpay, load])

  // Хаяг сул эсэхийг бичих зуур шалгана
  useEffect(() => {
    const s = slug.trim().toLowerCase()
    if (!s) { setSlugMsg(null); return }
    const t = setTimeout(async () => {
      const r = await fetch(`/api/signup-cargo/check-slug?slug=${encodeURIComponent(s)}`).then(x => x.json()).catch(() => null)
      if (r) setSlugMsg(r.available ? { ok: true, text: 'Сул байна' } : { ok: false, text: r.error })
    }, 350)
    return () => clearTimeout(t)
  }, [slug])

  if (!info) return <p className="st-muted">Ачаалж байна…</p>
  const openCount = info.purchases.filter(p => p.status === 'PENDING' || p.status === 'AWAITING_APPROVAL').length
  const full = info.cargos.length + openCount >= info.max

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const res = await fetch('/api/admin/cargos', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, slug: slug.trim().toLowerCase(), copySettings: copy, password, method, agree }),
    }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    setBusy(false)
    if (!res?.ok) { setError(data?.error || 'Алдаа гарлаа. Дахин оролдоно уу.'); return }
    setOpen(false); setName(''); setSlug(''); setPassword(''); setAgree(false)
    if (data.purchase?.url) window.open(data.purchase.url, '_blank', 'noopener')
    toast.success(method === 'QPAY' ? 'Нэхэмжлэх үүслээ — QPay-ээр төлнө үү' : 'Дансаар шилжүүлээд «Төлбөр төлсөн» дарна уу')
    load()
  }

  async function act(p: Purchase, action: 'paid' | 'cancel') {
    if (action === 'paid' && !await confirmAsync({ title: 'Төлбөр шилжүүлсэн үү?', message: `${tg(info!.openPrice)}-ийг ${info!.bank.name} ${info!.bank.account} дансанд «${p.reference}» утгатай шилжүүлсэн бол баталгаажуулах хүсэлт илгээнэ.`, confirmLabel: 'Тийм, шилжүүлсэн' })) return
    if (action === 'cancel' && !await confirmAsync({ title: 'Хүсэлтийг цуцлах уу?', message: `${p.name} (${p.slug}) — төлбөр хийгээгүй бол цуцална.`, confirmLabel: 'Цуцлах', danger: true })) return
    const res = await fetch('/api/admin/cargos', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, action }) }).catch(() => null)
    const d = await res?.json().catch(() => ({}))
    if (!res?.ok) { toast.error(d?.error || 'Алдаа гарлаа'); return }
    toast.success(action === 'paid' ? 'Хүсэлт илгээгдлээ — баталгаажмагц карго нээгдэнэ' : 'Цуцаллаа')
    load()
  }

  return (
    <div className="mc">
      <ul className="mc-list">
        {info.cargos.map(c => (
          <li key={c.id}>
            <span><b>{c.name}</b> <small>{c.slug}.aicargo.mn{c.home ? ' · үндсэн' : ''}</small></span>
            {c.id === info.currentId ? <em>Одоо энд байна</em> : host && <a className="btn-ghost btn-sm" href={cargoHostUrl(c.slug, host)}>Нээх</a>}
          </li>
        ))}
      </ul>

      {info.purchases.length > 0 && (
        <div className="mc-pending">
          {info.purchases.map(p => (
            <div key={p.id} className={`mc-pay mc-pay-${p.status.toLowerCase()}`}>
              <div className="mc-pay-head">
                <b>{p.name}</b> <small>{p.slug}.aicargo.mn · {p.method === 'QPAY' ? 'QPay' : 'Данс'}</small>
                <em>{STATUS[p.status] ?? p.status}</em>
              </div>
              {p.status === 'PENDING' && p.method === 'QPAY' && p.url && (
                <div className="mc-actions">
                  <a className="btn btn-sm" href={p.url} target="_blank" rel="noopener noreferrer">QPay-ээр төлөх — {tg(info.openPrice)}</a>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => act(p, 'cancel')}>Цуцлах</button>
                </div>
              )}
              {p.status === 'PENDING' && p.method === 'BANK' && (
                <>
                  <div className="mc-bank">
                    <span>Банк</span><b>{info.bank.name}</b>
                    <span>Данс</span><b>{info.bank.account}</b>
                    <span>Хүлээн авагч</span><b>{info.bank.holder}</b>
                    <span>Дүн</span><b>{tg(info.openPrice)}</b>
                    <span>Гүйлгээний утга</span><b>{p.reference}</b>
                  </div>
                  <div className="mc-actions">
                    <button type="button" className="btn btn-sm" onClick={() => act(p, 'paid')}>Төлбөр төлсөн</button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => act(p, 'cancel')}>Цуцлах</button>
                  </div>
                </>
              )}
              {p.status === 'AWAITING_APPROVAL' && <p className="st-muted">Төлбөрийг шалгаад баталгаажуулмагц карго автоматаар нээгдэнэ.</p>}
              {p.status === 'CONFLICT' && <p className="st-muted">{p.note || 'Хаяг давхацсан'} — бид тантай холбогдож өөр хаяг сонгуулна.</p>}
            </div>
          ))}
        </div>
      )}

      {!open ? (
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(true)} disabled={full}>
          + Шинэ карго нээх
        </button>
      ) : (
        <form className="mc-form" onSubmit={submit}>
          <div className="form-group">
            <label htmlFor="mc-name">Каргоны нэр</label>
            <input id="mc-name" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="жш: Шинэ Эрээн карго" maxLength={60} required />
          </div>
          <div className="form-group">
            <label htmlFor="mc-slug">Хаяг</label>
            <div className="mc-slug">
              <input id="mc-slug" className="input" value={slug} onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} placeholder="shinecargo" maxLength={30} required />
              <span>.aicargo.mn</span>
            </div>
            {slugMsg && <small className={slugMsg.ok ? 'mc-ok' : 'mc-bad'}>{slugMsg.text}</small>}
          </div>
          <label className="mc-check">
            <input type="checkbox" checked={copy} onChange={e => setCopy(e.target.checked)} />
            Одоогийн каргоны тохиргоог хуулах (тариф, үнэ бодогч, Эрээний хаяг, данс, холбоо барих, FAQ)
          </label>
          <div className="form-group">
            <label>Төлбөрийн хэлбэр</label>
            <div className="mc-methods">
              <label className={`mc-method${method === 'QPAY' ? ' on' : ''}`}>
                <input type="radio" name="mc-method" checked={method === 'QPAY'} onChange={() => setMethod('QPAY')} disabled={!info.qpay} />
                <span><b>QPay</b><small>Төлмөгц шууд нээгдэнэ</small></span>
              </label>
              <label className={`mc-method${method === 'BANK' ? ' on' : ''}`}>
                <input type="radio" name="mc-method" checked={method === 'BANK'} onChange={() => setMethod('BANK')} />
                <span><b>Дансаар</b><small>Шалгаж баталгаажуулсны дараа нээгдэнэ</small></span>
              </label>
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="mc-pass">Нууц үгээ оруулж баталгаажуулна уу</label>
            <input id="mc-pass" className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <label className="mc-check">
            <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} />
            Нээх төлбөр {tg(info.openPrice)} (эхний {info.days} хоногийн ашиглалт багтсан) буцаагдахгүй, цаашид сар бүр {tg(info.pricePerMonth)} төлөхийг зөвшөөрч байна
          </label>
          {error && <p className="mc-bad">{error}</p>}
          <div className="mc-actions">
            <button type="submit" className="btn btn-sm" disabled={busy || !agree || !slugMsg?.ok || name.trim().length < 2 || !password}>
              {busy ? 'Түр хүлээнэ үү…' : method === 'QPAY' ? `QPay-ээр төлөх — ${tg(info.openPrice)}` : 'Дансны мэдээлэл авах'}
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setOpen(false); setError('') }}>Болих</button>
          </div>
        </form>
      )}
      <p className="st-muted">Нэг хүн {info.max} хүртэл карго эзэмшинэ{full ? ' — дээд хэмжээндээ хүрсэн' : ''}. Карго бүр өөрийн хаягтай; нээх төлбөр {tg(info.openPrice)}, дараа нь сар бүр {tg(info.pricePerMonth)}.</p>
    </div>
  )
}
