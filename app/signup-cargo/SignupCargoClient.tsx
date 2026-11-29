'use client'
import { Sparkles, Smartphone, Bell, PartyPopper, QrCode, Loader2 } from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { AI_SUPPORT_ENABLED } from '@/lib/ai-feature-flag'
import NavLogo from '@/app/components/NavLogo'
import PhoneVerify from '@/app/components/PhoneVerify'
import PasswordInput from '@/app/components/PasswordInput'
import { SIGNUP_PRICE, PRICE_PER_PERIOD, PERIOD_DAYS, BILLING_PHONE } from '@/lib/billing'

const tg = (n: number) => '₮' + n.toLocaleString('en-US')
const PAY_KEY = 'aicargo-signup-pay'
type Pay = { id: number; secret: string; url: string }

const FEATURES = [
  {
    key: 'aiEnabled' as const,
    icon: <Sparkles size={16} strokeWidth={2.2} />,
    title: 'AI Туслах (нэмэлт үйлчилгээ)',
    desc: 'Хэрэглэгч тань чатаар ачааныхаа байдал, төлбөр, ажлын цагаа асууж AI-аас шууд хариулт авна. Танд ирэх дуудлага эрс багасна. Сонирхвол сонгоорой — бид тантай холбогдож идэвхжүүлнэ.',
  },
  {
    key: 'searchByPhone' as const,
    icon: <Smartphone size={16} strokeWidth={2.2} />,
    title: 'Утсаар ачаа шалгах',
    desc: 'Хэрэглэгч бүртгэл үүсгэлгүйгээр танай сайт дээр утасны дугаараа бичээд ирсэн ачаагаа шалгана. Бүртгэлгүй хэрэглэгчид ч үйлчилгээ авна.',
  },
  {
    key: 'notificationsEnabled' as const,
    icon: <Bell size={16} strokeWidth={2.2} />,
    title: 'Мэдэгдлийн систем',
    desc: 'Шинэ ачаа бүртгэгдэхэд танд мэдэгдэл очно. Хэрэглэгчдийн утсанд ачаа Эрээнд, Монголд ирэхэд автоматаар мэдэгдэл очно.',
  },
]

type Form = {
  cargoName: string; slug: string
  adminName: string; phone: string; password: string
  aiEnabled: boolean; searchByPhone: boolean; notificationsEnabled: boolean
}

export default function SignupCargoClient() {
  const [step, setStep] = useState<'form' | 'pay' | 'done'>('form')
  const [days, setDays] = useState(PERIOD_DAYS)
  const [agree, setAgree] = useState(false)
  // Төлбөр хүлээж буй хүсэлт — хуудсаа хаагаад буцаж ирсэн ч үргэлжилнэ
  const [pay, setPay] = useState<Pay | null>(null)
  const [payState, setPayState] = useState<'waiting' | 'expired' | 'conflict'>('waiting')
  const [form, setForm] = useState<Form>({
    cargoName: '', slug: '', adminName: '', phone: '', password: '',
    aiEnabled: AI_SUPPORT_ENABLED, searchByPhone: true, notificationsEnabled: true,
  })
  const [slugStatus, setSlugStatus] = useState<'idle' | 'checking' | 'ok' | 'taken'>('idle')
  const [slugMsg, setSlugMsg] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // Эзэмшигчийн утас SMS-ээр баталгаажсан id
  const [verificationId, setVerificationId] = useState<string | null>(null)
  const [doneSlug, setDoneSlug] = useState('')
  const [logoBase64, setLogoBase64] = useState<string | null>(null)
  const slugTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function handleLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 3 * 1024 * 1024) { setError('Лого 3MB-аас бага байх ёстой'); return }
    setError('')
    const reader = new FileReader()
    reader.onload = ev => setLogoBase64(ev.target?.result as string)
    reader.readAsDataURL(file)
  }

  function set<K extends keyof Form>(k: K, v: Form[K]) {
    setForm(f => ({ ...f, [k]: v }))
  }

  // Slug-ийг бодит цагт шалгана (debounce 400ms)
  useEffect(() => {
    const slug = form.slug.trim().toLowerCase()
    if (!slug) { setSlugStatus('idle'); setSlugMsg(''); return }
    setSlugStatus('checking')
    if (slugTimer.current) clearTimeout(slugTimer.current)
    slugTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/signup-cargo/check-slug?slug=${encodeURIComponent(slug)}`)
        const data = await res.json()
        if (data.available) { setSlugStatus('ok'); setSlugMsg('Боломжтой') }
        else { setSlugStatus('taken'); setSlugMsg(data.error || 'Боломжгүй') }
      } catch { setSlugStatus('idle') }
    }, 400)
    return () => { if (slugTimer.current) clearTimeout(slugTimer.current) }
  }, [form.slug])

  // Өмнө эхлүүлсэн төлбөр байвал түүнийг үргэлжлүүлнэ
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PAY_KEY) || 'null') as Pay | null
      if (saved?.id && saved.secret) { setPay(saved); setStep('pay') }
    } catch {}
  }, [])

  // Төлбөр орсон эсэхийг 4 сек тутам шалгана (Byl webhook хоцорсон ч сервер өөрөө шалгана)
  useEffect(() => {
    if (step !== 'pay' || !pay) return
    let stop = false
    const tick = async () => {
      try {
        const r = await fetch(`/api/signup-cargo/status?id=${pay.id}&secret=${pay.secret}`)
        if (r.status === 404) { try { localStorage.removeItem(PAY_KEY) } catch {} ; setPay(null); setStep('form'); return }
        const d = await r.json()
        if (stop) return
        if (d.status === 'DONE') {
          try { localStorage.removeItem(PAY_KEY) } catch {}
          setDoneSlug(d.slug); setDays(d.days || PERIOD_DAYS); setStep('done'); return
        }
        if (d.status === 'CONFLICT') { setPayState('conflict'); return }
        setPayState(d.expired ? 'expired' : 'waiting')
      } catch {}
    }
    tick()
    const t = setInterval(tick, 4000)
    return () => { stop = true; clearInterval(t) }
  }, [step, pay])

  function restart() {
    try { localStorage.removeItem(PAY_KEY) } catch {}
    setPay(null); setPayState('waiting'); setVerificationId(null); setStep('form')
  }

  const canSubmit =
    agree &&
    form.cargoName.trim().length >= 2 &&
    slugStatus === 'ok' &&
    !!logoBase64 &&
    form.adminName.trim().length >= 2 &&
    /^\d{8}$/.test(form.phone) &&
    !!verificationId &&
    form.password.length >= 6

  // Утас баталгаажсан бол QPay нэхэмжлэх үүсгэнэ — карго төлбөр орсны дараа үүснэ
  async function verify() {
    if (!canSubmit || loading) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/signup-cargo/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, verificationId, logoBase64, agree }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Алдаа гарлаа'); return }
      const p: Pay = { id: data.id, secret: data.secret, url: data.url }
      try { localStorage.setItem(PAY_KEY, JSON.stringify(p)) } catch {}
      setPay(p); setPayState('waiting'); setStep('pay')
    } catch { setError('Холболтын алдаа гарлаа') }
    finally { setLoading(false) }
  }

  return (
    <>
      <nav className="nav">
        <Link href="/"><NavLogo /></Link>
        <div className="nav-links">
          <Link href="/login" className="link-tap">Нэвтрэх</Link>
        </div>
      </nav>

      <div className="page" style={{ maxWidth: 480, paddingBottom: '3rem' }}>

        {step === 'form' && (
          <>
            <h1 className="section-title" style={{ marginBottom: '0.3rem' }}>Шинэ карго нээх</h1>
            <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
              Нээх төлбөр <b style={{ color: 'var(--text)' }}>{tg(SIGNUP_PRICE)}</b> — эхний {PERIOD_DAYS} хоногийн ашиглалт багтсан, цаашид сарын {tg(PRICE_PER_PERIOD)}. QPay-ээр төлмөгц систем тань шууд бэлэн болно.
            </p>

            <div className="form-group">
              <label>Каргоны нэр <span style={{ color: 'var(--danger)' }}>*</span></label>
              <input className="input" placeholder="жш: Дархан бүсийн карго"
                value={form.cargoName} onChange={e => set('cargoName', e.target.value)} />
            </div>

            <div className="form-group">
              <label>Вэб хаяг (subdomain) <span style={{ color: 'var(--danger)' }}>*</span></label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input className="input" placeholder="darkhan"
                  value={form.slug}
                  onChange={e => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  style={{ flex: 1 }} />
                <span style={{ color: 'var(--muted)', fontSize: '0.85rem', flexShrink: 0 }}>.aicargo.mn</span>
              </div>
              {form.slug && (
                <p style={{
                  fontSize: '0.75rem', marginTop: '0.3rem',
                  color: slugStatus === 'ok' ? 'var(--green)' : slugStatus === 'taken' ? 'var(--danger)' : 'var(--muted)',
                }}>
                  {slugStatus === 'checking' ? 'Шалгаж байна...' :
                   slugStatus === 'ok' ? `✓ ${form.slug}.aicargo.mn — ${slugMsg}` :
                   slugStatus === 'taken' ? `✗ ${slugMsg}` : ''}
                </p>
              )}
            </div>

            <div className="form-group">
              <label>Лого <span style={{ color: 'var(--danger)' }}>*</span></label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                {logoBase64 && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoBase64} alt="logo" style={{
                    width: 44, height: 44, borderRadius: 10, objectFit: 'cover',
                    border: '1px solid var(--border)', flexShrink: 0,
                  }} />
                )}
                <input type="file" accept="image/*" onChange={handleLogo} style={{ fontSize: '0.82rem' }} />
              </div>
              <p style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: '0.3rem' }}>
                Вэб хаяг, апп-ын икон болон нүүр хуудсанд харагдана
              </p>
            </div>

            <hr className="divider" />
            <p style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
              Админы бүртгэл
            </p>

            <div className="form-group">
              <label>Таны нэр <span style={{ color: 'var(--danger)' }}>*</span></label>
              <input className="input" placeholder="Нэр"
                value={form.adminName} onChange={e => set('adminName', e.target.value)} />
            </div>

            {/* Эзэмшигчийн жинхэнэ утас — 144773 руу SMS илгээж баталгаажуулна (нэвтрэх, нууц үг сэргээх дугаар) */}
            <PhoneVerify purpose="cargo" phone={form.phone}
              onPhone={v => set('phone', v)} onVerified={setVerificationId} />

            <div className="form-group">
              <label>Нууц үг <span style={{ color: 'var(--danger)' }}>*</span></label>
              <PasswordInput placeholder="6-аас дээш тэмдэгт" autoComplete="new-password"
                value={form.password} onChange={e => set('password', e.target.value)} />
            </div>

            <hr className="divider" />
            <p style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
              Нэмэлт боломжууд
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1.25rem' }}>
              {FEATURES.filter(f => f.key !== 'aiEnabled' || AI_SUPPORT_ENABLED).map(f => (
                <label key={f.key} style={{
                  display: 'flex', gap: '0.7rem', alignItems: 'flex-start',
                  padding: '0.8rem 0.9rem', cursor: 'pointer',
                  background: form[f.key] ? 'var(--accent-light)' : 'var(--surface)',
                  border: `1px solid ${form[f.key] ? 'var(--accent)' : 'var(--border)'}`,
                  borderRadius: 'var(--radius)', transition: 'border-color 0.12s, background 0.12s',
                }}>
                  <input type="checkbox" checked={form[f.key]}
                    onChange={e => set(f.key, e.target.checked)}
                    style={{ accentColor: 'var(--accent)', marginTop: 1, flexShrink: 0, width: 20, height: 20 }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.87rem', marginBottom: 2 }}>
                      {f.icon} {f.title}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)', lineHeight: 1.5 }}>
                      {f.desc}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <label style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', fontSize: '0.82rem', lineHeight: 1.5, marginBottom: '1rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)}
                style={{ accentColor: 'var(--accent)', width: 20, height: 20, flexShrink: 0, marginTop: 1 }} />
              <span>Нээх төлбөр {tg(SIGNUP_PRICE)} (эхний {PERIOD_DAYS} хоногийн ашиглалт багтсан) <b>буцаагдахгүй</b>, цаашид сар бүр {tg(PRICE_PER_PERIOD)} төлөхийг зөвшөөрч байна.</span>
            </label>

            {error && <p className="msg-error" style={{ marginBottom: '0.75rem' }}>{error}</p>}

            <button className="btn" onClick={verify} disabled={!canSubmit || loading} style={{ width: '100%' }}>
              {loading ? 'Нэхэмжлэх үүсгэж байна...' : !verificationId ? 'Эхлээд утсаа баталгаажуулна уу' : !agree ? 'Төлбөрийн нөхцөлийг зөвшөөрнө үү' : `QPay-ээр төлөх — ${tg(SIGNUP_PRICE)}`}
            </button>
            <p style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--muted)', marginTop: '0.75rem' }}>
              Төлбөр төлснөөр{' '}
              <Link href="/terms" style={{ color: 'var(--accent)' }}>Үйлчилгээний нөхцөлийг</Link> зөвшөөрсөнд тооцно
            </p>
          </>
        )}

        {step === 'pay' && pay && (
          <div style={{ textAlign: 'center', paddingTop: '1.5rem' }}>
            <div className="empty-state-icon" style={{ margin: '0 auto 0.9rem', width: 64, height: 64 }}><QrCode size={30} strokeWidth={2} /></div>
            <h1 className="section-title" style={{ marginBottom: '0.4rem' }}>Төлбөрөө төлнө үү</h1>
            <p style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0.2rem 0 0.4rem' }}>{tg(SIGNUP_PRICE)}</p>
            <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginBottom: '1.2rem', lineHeight: 1.6 }}>
              QPay эсвэл банкны апп-аараа төлнө. Төлбөр ормогц таны карго автоматаар нээгдэнэ.
            </p>
            {payState === 'waiting' && (
              <>
                <a href={pay.url} target="_blank" rel="noopener noreferrer" className="btn" style={{ textDecoration: 'none', width: '100%', justifyContent: 'center' }}>
                  QPay-ээр төлөх
                </a>
                <p style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: 'var(--muted)', fontSize: '0.8rem', marginTop: '1rem' }}>
                  <Loader2 size={14} className="spin" /> Төлбөр хүлээж байна… Энэ хуудсыг хааж болно — буцаж ороход үргэлжилнэ.
                </p>
              </>
            )}
            {payState === 'expired' && (
              <>
                <p className="msg-error" style={{ marginBottom: '0.9rem' }}>Төлбөрийн хугацаа дууссан. Хэрэв та төлсөн бол хэдэн минут хүлээнэ үү, бид шалгасаар байна.</p>
                <button type="button" className="btn-ghost" onClick={restart}>Дахин эхлэх</button>
              </>
            )}
            {payState === 'conflict' && (
              <p className="msg-error">Төлбөр орсон ч таны сонгосон хаяг эсвэл утас өөр бүртгэлд давхацсан байна. Бид тантай удахгүй холбогдоно ({BILLING_PHONE}).</p>
            )}
          </div>
        )}

        {step === 'done' && (
          <div style={{ textAlign: 'center', paddingTop: '2rem' }}>
            <div className="empty-state-icon" style={{ margin: '0 auto 0.9rem', width: 64, height: 64 }}><PartyPopper size={30} strokeWidth={2} /></div>
            <h1 className="section-title" style={{ marginBottom: '0.5rem' }}>Амжилттай нээгдлээ!</h1>
            <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginBottom: '0.5rem' }}>
              Таны карго хянах систем бэлэн боллоо:
            </p>
            <p style={{ marginBottom: '1.5rem' }}>
              <a href={`https://${doneSlug}.aicargo.mn/admin/import`} style={{
                color: 'var(--accent)', fontWeight: 700, fontSize: '1.05rem',
              }}>
                {doneSlug}.aicargo.mn
              </a>
            </p>
            <p style={{ color: 'var(--muted)', fontSize: '0.8rem', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              Төлбөр амжилттай — {days} хоногийн ашиглах эрх эхэллээ.<br />
              Тохиргоо хэсгээс Эрээний хаяг, тариф, банкны мэдээллээ бөглөөрэй.
            </p>
            <a href={`https://${doneSlug}.aicargo.mn/admin/settings`} className="btn" style={{ textDecoration: 'none' }}>
              Тохиргоо хийх →
            </a>
          </div>
        )}
      </div>
    </>
  )
}
