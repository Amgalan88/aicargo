'use client'
// Сургалтад бүртгүүлэх: утас → SMS баталгаажуулалт → QPay. Төлсөн хүнд сургалтын линк 18:40-д SMS-ээр очно.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarDays, CheckCircle2, Clock, Loader2, MessageSquareText, QrCode } from 'lucide-react'
import NavLogo from '@/app/components/NavLogo'
import PhoneVerify from '@/app/components/PhoneVerify'
import { TRAINING, trainingRegistrationOpen } from '@/lib/training-info'

type Pay = { id: number; secret: string }
const KEY = `aicargo-training-${TRAINING.key}`
const tg = (n: number) => '₮' + n.toLocaleString('en-US')

export default function TrainingSignupClient() {
  const [phone, setPhone] = useState('')
  const [vid, setVid] = useState<string | null>(null)
  const [pay, setPay] = useState<Pay | null>(null)
  const [state, setState] = useState<'form' | 'waiting' | 'paid'>('form')
  const [url, setUrl] = useState<string | null>(null)
  const [paidPhone, setPaidPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const open = trainingRegistrationOpen()

  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s?.id && s.secret) { setPay(s); setState('waiting') } } catch {}
  }, [])

  // Төлбөрийн хуудаснаас буцаж ирэхэд (эсвэл 4 сек тутам) шалгана
  useEffect(() => {
    if (!pay || state === 'paid') return
    let stop = false
    const check = async () => {
      const r = await fetch(`/api/training/status?id=${pay.id}&secret=${pay.secret}`, { cache: 'no-store' }).catch(() => null)
      if (stop || !r) return
      if (r.status === 404) { try { localStorage.removeItem(KEY) } catch {}; setPay(null); setState('form'); return }
      const d = await r.json().catch(() => null)
      if (!d) return
      setUrl(d.url); setPaidPhone(d.phone)
      if (d.status === 'PAID') setState('paid')
    }
    check()
    const t = setInterval(() => { if (!document.hidden) check() }, 4000)
    const vis = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', vis)
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [pay, state])

  async function submit() {
    if (!vid || busy) return
    setBusy(true); setError('')
    const r = await fetch('/api/training/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, verificationId: vid }) }).catch(() => null)
    const d = await r?.json().catch(() => null)
    setBusy(false)
    if (!r?.ok || !d) { setError(d?.error || 'Алдаа гарлаа. Дахин оролдоно уу'); return }
    const p = { id: d.id, secret: d.secret }
    try { localStorage.setItem(KEY, JSON.stringify(p)) } catch {}
    setPay(p); setPaidPhone(phone)
    if (d.status === 'PAID') { setState('paid'); return }
    setUrl(d.url); setState('waiting')
    window.location.href = d.url
  }

  function again() { try { localStorage.removeItem(KEY) } catch {}; setPay(null); setVid(null); setState('form'); setUrl(null) }

  return (
    <>
      <nav className="nav"><Link href="/"><NavLogo /></Link><div className="nav-links"><Link href="/" className="link-tap">Нүүр</Link></div></nav>
      <div className="page tr-page">
        <div className="tr-hero">
          <span className="tr-kick">🎓 Онлайн сургалт · {TRAINING.platform}</span>
          <h1>{TRAINING.title}</h1>
          <p className="tr-slogan">«{TRAINING.slogan}»</p>
          <div className="tr-meta">
            <span><CalendarDays size={16} />{TRAINING.dateLabel}</span>
            <span><Clock size={16} />{TRAINING.timeLabel} · {TRAINING.hours} цаг</span>
            <span className="tr-price">{tg(TRAINING.price)}</span>
          </div>
        </div>

        {state === 'paid' ? (
          <div className="card tr-done">
            <CheckCircle2 size={44} />
            <h2>Бүртгэгдлээ!</h2>
            <p>{TRAINING.platform}-ийн линк <b>{TRAINING.dateLabel}, {TRAINING.linkAt}</b>-д таны <b>{paidPhone}</b> дугаарт SMS-ээр очно.</p>
            <button type="button" className="btn-ghost btn-sm" onClick={again}>Өөр дугаар бүртгүүлэх</button>
          </div>
        ) : state === 'waiting' ? (
          <div className="card tr-box">
            <h2><Loader2 size={20} className="spin" />Төлбөр хүлээж байна</h2>
            <p>QPay-ээр <b>{tg(TRAINING.price)}</b> төлмөгц энд «Бүртгэгдлээ» гэж гарна.</p>
            {url && <a className="btn tr-go" href={url}><QrCode size={18} />QPay-ээр төлөх</a>}
            <button type="button" className="btn-ghost btn-sm" onClick={again}>Буцах</button>
          </div>
        ) : !open ? (
          <div className="card tr-box"><h2>Бүртгэл хаагдсан</h2><p>Дараагийн сургалтыг манай хуудаснаас хүлээгээрэй.</p></div>
        ) : (
          <div className="card tr-box">
            <h2>Бүртгүүлэх</h2>
            <p className="tr-sub">Утсаа баталгаажуулаад QPay-ээр төлнө. Сургалт {TRAINING.platform}-ээр болно, линк нь {TRAINING.linkAt}-д таны утсанд SMS-ээр очно.</p>
            <PhoneVerify purpose="training" phone={phone} onPhone={setPhone} onVerified={setVid} />
            {error && <p className="msg-error">{error}</p>}
            <button type="button" className="btn tr-go" disabled={!vid || busy} onClick={submit}>
              {busy ? <Loader2 size={18} className="spin" /> : <QrCode size={18} />}QPay-ээр {tg(TRAINING.price)} төлөх
            </button>
          </div>
        )}

        <div className="card tr-box">
          <h2>Юу үзэх вэ?</h2>
          <ol className="tr-agenda">
            {TRAINING.agenda.map(([t, d], i) => <li key={t}><b>{i + 1}</b><span>{t}<small>{d}</small></span></li>)}
          </ol>
          <p className="tr-sub"><MessageSquareText size={15} style={{ verticalAlign: '-3px' }} /> Төгсгөлд асуулт хариулт. Өөрийн бизнесийн асуудлаа асууж болно.</p>
        </div>
      </div>
    </>
  )
}
