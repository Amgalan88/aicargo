'use client'
// Танхимын сургалтад суудал баталгаажуулах: цаг сонгох → утас → QPay.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarDays, CheckCircle2, Clock, Loader2, MapPin, MessageSquareText, QrCode, Video } from 'lucide-react'
import NavLogo from '@/app/components/NavLogo'
import { TRAINING, modeLabel, openSessions, sessionOpen, trainingSession, type TrainingSession } from '@/lib/training-info'

type Pay = { id: number; secret: string }
const KEY = `aicargo-training-${TRAINING.sessions[0].key}`
const tg = (n: number) => '₮' + n.toLocaleString('en-US')

const Where = ({ s }: { s: TrainingSession }) => s.mode === 'online'
  ? <><Video size={15} style={{ verticalAlign: '-3px' }} /> {TRAINING.platform}-ээр онлайн. Линк нь тухайн өдрийн {TRAINING.linkAt}-д таны утсанд SMS-ээр очно.</>
  : <Place />
const Place = () => TRAINING.place
  ? <><MapPin size={15} style={{ verticalAlign: '-3px' }} /> {TRAINING.place}</>
  : <><MapPin size={15} style={{ verticalAlign: '-3px' }} /> Байршлыг <a href={`tel:${TRAINING.phone}`} style={{ fontWeight: 700, textDecoration: 'underline' }}>{TRAINING.phone}</a> дугаараас лавлаарай.</>

export default function TrainingSignupClient({ full }: { full: string[] }) {
  const [session, setSession] = useState(() => openSessions().find(s => !full.includes(s.key))?.key ?? '')
  const [phone, setPhone] = useState('')
  const [pay, setPay] = useState<Pay | null>(null)
  const [state, setState] = useState<'form' | 'waiting' | 'paid'>('form')
  const [url, setUrl] = useState<string | null>(null)
  const [paidPhone, setPaidPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const open = openSessions().length > 0
  const chosen = trainingSession(session)
  const phoneOk = /^\d{8}$/.test(phone)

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
      setUrl(d.url); setPaidPhone(d.phone); if (d.session) setSession(d.session)
      if (d.status === 'PAID') setState('paid')
    }
    check()
    const t = setInterval(() => { if (!document.hidden) check() }, 4000)
    const vis = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', vis)
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [pay, state])

  async function submit() {
    if (!phoneOk || !session || busy) return
    setBusy(true); setError('')
    const r = await fetch('/api/training/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, session }) }).catch(() => null)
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

  function again() { try { localStorage.removeItem(KEY) } catch {}; setPay(null); setState('form'); setUrl(null); setSession(openSessions().find(s => !full.includes(s.key))?.key ?? '') }

  return (
    <>
      <nav className="nav"><Link href="/"><NavLogo /></Link><div className="nav-links"><Link href="/" className="link-tap">Нүүр</Link></div></nav>
      <div className="page tr-page">
        <div className="tr-hero">
          <span className="tr-kick">🎓 {TRAINING.format}</span>
          <h1>{TRAINING.title}</h1>
          <p className="tr-slogan">{TRAINING.slogan}. {TRAINING.intro}.</p>
          <div className="tr-meta">
            {TRAINING.sessions.map(s => <span key={s.key}>{s.mode === 'online' ? <Video size={16} /> : <MapPin size={16} />}{s.dateLabel} · {s.timeLabel} · {s.mode === 'online' ? 'онлайн' : 'танхим'}</span>)}
            <span className="tr-price">{tg(TRAINING.price)}</span>
          </div>
        </div>

        {state === 'paid' ? (
          <div className="card tr-done">
            <CheckCircle2 size={44} />
            <h2>{chosen?.mode === 'online' ? 'Бүртгэгдлээ!' : 'Суудал баталгаажлаа!'}</h2>
            <p><b>{chosen?.dateLabel}, {chosen?.timeLabel}</b> · {chosen && modeLabel(chosen)} · {paidPhone}</p>
            {chosen && <p><Where s={chosen} /></p>}
            <p className="tr-sub">{chosen?.mode === 'online' ? 'Линк ирээгүй бол ' + TRAINING.phone + ' дугаарт залгаарай.' : 'Ирэхдээ энэ утасны дугаараа хэлээрэй. Хаяг, цагаа мартахгүйн тулд дэлгэцийн зургийг нь аваарай.'}</p>
            <button type="button" className="btn-ghost btn-sm" onClick={again}>Өөр дугаар бүртгүүлэх</button>
          </div>
        ) : state === 'waiting' ? (
          <div className="card tr-box">
            <h2><Loader2 size={20} className="spin" />Төлбөр хүлээж байна</h2>
            <p>{chosen?.dateLabel}, <b>{chosen?.timeLabel}</b> · {chosen && modeLabel(chosen)}{paidPhone ? ` · ${paidPhone}` : ''}. QPay-ээр <b>{tg(TRAINING.price)}</b> төлмөгц энд «Бүртгэгдлээ» гэж гарна.</p>
            {url && <a className="btn tr-go" href={url}><QrCode size={18} />QPay-ээр төлөх</a>}
            <button type="button" className="btn-ghost btn-sm" onClick={again}>Буцах</button>
          </div>
        ) : !open ? (
          <div className="card tr-box"><h2>Бүртгэл хаагдсан</h2><p>Дараагийн сургалтыг манай хуудаснаас хүлээгээрэй.</p></div>
        ) : (
          <div className="card tr-box">
            <h2>Бүртгүүлэх</h2>
            <p className="tr-sub">Онлайн эсвэл танхимаа сонгож, утсаа бичээд {tg(TRAINING.price)} төлөхөд бүртгэл баталгаажна.</p>
            <div className="tr-times" role="radiogroup" aria-label="Сургалтын цаг">
              {TRAINING.sessions.map(s => {
                const closed = !sessionOpen(s), no = closed || full.includes(s.key)
                return (
                  <button key={s.key} type="button" role="radio" aria-checked={session === s.key} disabled={no} className={session === s.key ? 'on' : ''} onClick={() => setSession(s.key)}>
                    <small className="md">{s.mode === 'online' ? 'ОНЛАЙН' : 'ТАНХИМ'}</small><b>{s.timeLabel}</b><small>{closed ? 'Хаагдсан' : full.includes(s.key) ? 'Дүүрсэн' : s.dateLabel}</small>
                  </button>
                )
              })}
            </div>
            <div className="form-group">
              <label htmlFor="tr-phone">Утасны дугаар</label>
              <input id="tr-phone" className="input" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="99000000" maxLength={8} value={phone}
                onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 8))} onKeyDown={e => { if (e.key === 'Enter') void submit() }} />
              <small style={{ color: 'var(--muted)' }}>{chosen?.mode === 'online' ? 'Сургалтын линк энэ дугаарт SMS-ээр очно, зөв бичээрэй.' : 'Сургалтад ирэхдээ энэ дугаараа хэлнэ, зөв бичээрэй.'}</small>
            </div>
            {error && <p className="msg-error">{error}</p>}
            <button type="button" className="btn tr-go" disabled={!phoneOk || !session || busy} onClick={submit}>
              {busy ? <Loader2 size={18} className="spin" /> : <QrCode size={18} />}QPay-ээр {tg(TRAINING.price)} төлөх
            </button>
          </div>
        )}

        {state !== 'paid' && <div className="card tr-box"><h2>Хаана болох вэ?</h2>{TRAINING.sessions.filter(s => sessionOpen(s)).map(s => <p key={s.key} style={{ margin: 0 }}><b>{s.dateLabel}, {s.timeLabel}:</b> <Where s={s} /></p>)}</div>}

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
