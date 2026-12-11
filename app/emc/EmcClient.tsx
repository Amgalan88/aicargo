'use client'
// emc.aicargo.mn харилцагч: ачааны явц, зураг, жин, м³, машин, төлбөр (хүлээгдэж буй, төлсөн түүх).
// Карт / Өдрөөр харах, өдөр / шөнө / нүд ээлтэй горим. Footer: Facebook, WeChat QR, данс (админы тохиргооноос)
import { useEmcLive } from './useLive'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Bell, LogOut, Truck, Package, Receipt, CheckCircle2, X, Copy, MessageCircle, Landmark, Mail } from 'lucide-react'
import NavLogo from '@/app/components/NavLogo'
import ThemeToggle from '@/app/components/ThemeToggle'
import { usePush } from '@/lib/pwa-client'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import { EmcCard, EmcDayList, EmcDayRow, StatusChips, ViewToggle, EMC_CSS, STATUS, ORDER, mnt, when, type EmcParcelView } from './ui'
import { EMC_STAGE_LABEL, type EmcStage } from '@/lib/emc-slug'

type Cargo = {
  name: string; logoUrl: string; facebookUrl: string | null; wechatQrUrl: string | null
  bankName: string | null; bankAccountHolder: string | null; bankAccountNumber: string | null; bankTransferNote: string | null
}

export default function EmcClient({ cargo }: { cargo: Cargo }) {
  const [data, setData] = useState<{ user: { name: string; phone: string; email: string | null } | null; parcels: EmcParcelView[] } | null>(null)
  const [tab, setTab] = useState<'parcels' | 'pay'>('parcels')
  const [filter, setFilter] = useState('all')
  const [view, setView] = useState<'card' | 'day'>('card')
  const [pay, setPay] = useState<EmcParcelView | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const push = usePush()

  useEffect(() => { try { const v = localStorage.getItem('emc-view'); if (v === 'day' || v === 'card') setView(v) } catch {} }, [])
  const pickView = (v: 'card' | 'day') => { setView(v); try { localStorage.setItem('emc-view', v) } catch {} }

  const load = () => fetch('/api/emc/my').then(r => (r.status === 401 ? (location.href = '/login', null) : r.json())).then(j => j && setData(j)).catch(() => {})
  useEffect(() => { void load() }, [])
  // Нөгөө талын өөрчлөлт refresh-гүйгээр хэдэн секундэд харагдана
  useEmcLive('my', () => { void load() })

  async function logout() {
    if (!await confirmAsync('Гарах уу?')) return
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    location.href = '/login'
  }

  const parcels = useMemo(() => data?.parcels ?? [], [data])
  const counts = Object.fromEntries(ORDER.map(s => [s, parcels.filter(p => p.status === s).length]))
  const unpaid = parcels.filter(p => !p.paidAt && p.priceMnt > 0)
  const paid = parcels.filter(p => p.paidAt).sort((a, b) => +new Date(b.paidAt!) - +new Date(a.paidAt!))
  const due = unpaid.reduce((a, p) => a + p.priceMnt, 0)
  const shown = filter === 'all' ? parcels : parcels.filter(p => p.status === filter)

  // Замд яваа машин бүр — аль ачаа
  const onRoad = useMemo(() => {
    const m = new Map<string, { at?: string; stage?: string | null; nos: string[] }>()
    for (const p of parcels) if (p.status === 'LOADED' && p.truck) {
      const e = m.get(p.truck.name) ?? { at: p.truck.stageAt ?? p.truck.loadedAt, stage: p.truck.stage, nos: [] }
      e.nos.push(p.no); m.set(p.truck.name, e)
    }
    return [...m]
  }, [parcels])

  const payBtn = (p: EmcParcelView) => p.paidAt
    ? <span className="emc-paid"><CheckCircle2 size={14} /> Төлсөн</span>
    : p.priceMnt > 0 ? <button type="button" className="btn btn-sm" onClick={() => setPay(p)}>Төлөх</button> : null

  return (
    <div className="emc">
      <style>{EMC_CSS + CSS}</style>
      <nav className="nav">
        <Link href="/emc" style={{ minWidth: 0, overflow: 'hidden' }}><NavLogo name={cargo.name || undefined} logoUrl={cargo.logoUrl || undefined} /></Link>
        <div className="emc-nav-r">
          <ThemeToggle />
          {data?.user && <span className="emc-who"><b>{data.user.name}</b><small>{data.user.phone}</small></span>}
          <button type="button" className="btn-ghost btn-sm" onClick={() => void logout()} aria-label="Гарах"><LogOut size={15} /></button>
        </div>
      </nav>

      <main className="emc-main">
        {push.state === 'off' && (
          <button type="button" className="emc-push" onClick={() => void push.enable().then(() => toast.success('Мэдэгдэл асаалаа'))}>
            <Bell size={16} /> <span><b>Мэдэгдэл асаах</b> — ачаа ачигдах, буух үед мэдэгдэнэ</span>
          </button>
        )}
        {push.state === 'needs-install' && (
          <p className="emc-push"><Bell size={16} /> <span>Мэдэгдэл авахын тулд «Нүүр дэлгэцэнд нэмэх»-ээр апп болгож суулгана уу.</span></p>
        )}

        {data?.user && <EmailRow email={data.user.email} onSaved={email => setData(d => d && d.user ? { ...d, user: { ...d.user, email } } : d)} />}

        {/* Тойм — нэг мөрөнд */}
        <section className="emc-stats">
          {ORDER.map(s => (
            <button key={s} type="button" className={`t-${STATUS[s].tone}${tab === 'parcels' && filter === s ? ' on' : ''}`} onClick={() => { setTab('parcels'); setFilter(filter === s ? 'all' : s) }}>
              <b>{counts[s]}</b><small>{STATUS[s].short}</small>
            </button>
          ))}
          <button type="button" className={`t-pay${tab === 'pay' ? ' on' : ''}`} onClick={() => setTab('pay')}>
            <b>{due >= 1_000_000 ? `₮${(due / 1_000_000).toFixed(due % 1_000_000 ? 1 : 0)}сая` : mnt(due)}</b><small>Төлөх</small>
          </button>
        </section>

        {onRoad.length > 0 && tab === 'parcels' && (
          <section className="emc-road">
            {onRoad.map(([name, t]) => (
              <div key={name}><Truck size={15} /><b>{name}</b><span>{t.nos.join(', ')}</span>{t.stage && <em>{EMC_STAGE_LABEL[t.stage as EmcStage]}</em>}{t.at && <small>{when(t.at)}</small>}</div>
            ))}
          </section>
        )}

        <div className="emc-bar">
          <div className="emc-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'parcels'} className={tab === 'parcels' ? 'on' : ''} onClick={() => setTab('parcels')}><Package size={15} /> Ачаа</button>
            <button type="button" role="tab" aria-selected={tab === 'pay'} className={tab === 'pay' ? 'on' : ''} onClick={() => setTab('pay')}><Receipt size={15} /> Төлбөр{unpaid.length > 0 && <sup>{unpaid.length}</sup>}</button>
          </div>
          {tab === 'parcels' && <ViewToggle value={view} onChange={pickView} />}
        </div>

        {data === null ? <p className="empty">Ачаалж байна…</p> : tab === 'parcels' ? (
          <>
            <StatusChips value={filter} onChange={setFilter} counts={counts} total={parcels.length} />
            {!shown.length ? <p className="empty">Ачаа алга</p> : view === 'card' ? (
              <div className="ec-grid">{shown.map(p => <EmcCard key={p.id} p={p} onPhoto={setPhoto} actions={payBtn(p)} />)}</div>
            ) : (
              <EmcDayList parcels={shown} row={p => <EmcDayRow p={p} onPhoto={setPhoto} trailing={payBtn(p)} />} />
            )}
          </>
        ) : (
          <div className="emc-pay">
            <section>
              <h2>Хүлээгдэж буй <span>{mnt(due)}</span></h2>
              {!unpaid.length ? <p className="empty">Төлөх нэхэмжлэх алга</p> : unpaid.map(p => (
                <div key={p.id} className="emc-row">
                  <div><b>{p.no}</b> <span className={`ec-badge t-${STATUS[p.status].tone}`}>{STATUS[p.status].short}</span><small>{p.description || '—'}</small></div>
                  <div className="emc-row-r"><b>{mnt(p.priceMnt)}</b><button type="button" className="btn btn-sm" onClick={() => setPay(p)}>Төлөх</button></div>
                </div>
              ))}
            </section>
            <section>
              <h2>Төлсөн түүх <span>{mnt(paid.reduce((a, p) => a + p.priceMnt, 0))}</span></h2>
              {!paid.length ? <p className="empty">Одоогоор төлбөр хийгээгүй</p> : paid.map(p => (
                <div key={p.id} className="emc-row">
                  <div><b>{p.no}</b><small>{p.description || '—'} · {when(p.paidAt!)}</small></div>
                  <div className="emc-row-r"><b>{mnt(p.priceMnt)}</b><span className="emc-paid"><CheckCircle2 size={14} /></span></div>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>

      <EmcFooter cargo={cargo} />

      {pay && <PayModal p={pay} onClose={() => setPay(null)} onPaid={() => { setPay(null); void load() }} />}
      {photo && (
        <div className="emc-lightbox" onClick={() => setPhoto(null)}>
          <button type="button" aria-label="Хаах"><X size={22} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" />
        </div>
      )}
    </div>
  )
}

// И-мэйл: мэдэгдэл апп мэдэгдэлтэй давхар и-мэйлээр очно
function EmailRow({ email, onSaved }: { email: string | null; onSaved: (e: string | null) => void }) {
  const [edit, setEdit] = useState(!email)
  const [v, setV] = useState(email ?? '')
  const [busy, setBusy] = useState(false)
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true)
    const r = await fetch('/api/emc/me', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: v }) })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (r.ok) { onSaved(j.email ?? null); setEdit(!j.email); toast.success(j.email ? 'И-мэйл хадгалагдлаа' : 'И-мэйл арилгалаа') }
    else toast.error(j.error || 'Алдаа')
  }
  if (!edit && email) return (
    <p className="emc-mail-line"><Mail size={14} /> Мэдэгдэл и-мэйлээр ч очно: <b>{email}</b> <button type="button" onClick={() => setEdit(true)}>Солих</button></p>
  )
  return (
    <form className="emc-mail" onSubmit={save}>
      <Mail size={16} />
      <input type="email" inputMode="email" placeholder="И-мэйлээ оруулбал мэдэгдэл и-мэйлээр ч очно" value={v} onChange={e => setV(e.target.value)} />
      <button className="btn btn-sm" disabled={busy || (!v.trim() && !email)}>{busy ? '…' : 'Хадгалах'}</button>
      {email && <button type="button" className="btn-ghost btn-sm" onClick={() => { setV(email); setEdit(false) }}>Болих</button>}
    </form>
  )
}

// Footer: Facebook, WeChat QR, төлбөрийн данс — админ «Тохиргоо»-ноос
function EmcFooter({ cargo }: { cargo: Cargo }) {
  const [open, setOpen] = useState<'wechat' | 'bank' | null>(null)
  const bank = cargo.bankAccountNumber
  const copy = (v: string) => navigator.clipboard.writeText(v).then(() => toast.success('Хуулагдлаа')).catch(() => {})
  if (!cargo.facebookUrl && !cargo.wechatQrUrl && !bank) return null
  return (
    <footer className="emc-foot">
      <div className="emc-foot-row">
        {cargo.facebookUrl && <a href={cargo.facebookUrl} target="_blank" rel="noreferrer"><FbIcon /> Facebook</a>}
        {cargo.wechatQrUrl && <button type="button" className={open === 'wechat' ? 'on' : ''} onClick={() => setOpen(open === 'wechat' ? null : 'wechat')}><MessageCircle size={16} /> WeChat</button>}
        {bank && <button type="button" className={open === 'bank' ? 'on' : ''} onClick={() => setOpen(open === 'bank' ? null : 'bank')}><Landmark size={16} /> Төлбөр</button>}
      </div>
      {open === 'wechat' && cargo.wechatQrUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <div className="emc-foot-panel"><img src={cargo.wechatQrUrl} alt="WeChat QR" className="emc-qr-img" /><small>WeChat-аар уншуулж нэмнэ үү</small></div>
      )}
      {open === 'bank' && bank && (
        <div className="emc-foot-panel">
          {cargo.bankName && <span>{cargo.bankName}</span>}
          <button type="button" className="emc-acc" onClick={() => copy(bank)}><b>{bank}</b> <Copy size={14} /></button>
          {cargo.bankAccountHolder && <span>{cargo.bankAccountHolder}</span>}
          {cargo.bankTransferNote && <small>{cargo.bankTransferNote}</small>}
        </div>
      )}
    </footer>
  )
}

function FbIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4.1 1.5-4.1 4.2v2.3H7.6V14h2.7v8h3.2z" /></svg>
}

// Төлбөр: Byl тохируулсан бол жинхэнэ QPay нэхэмжлэх (холбоос нээгээд төлөгдөхийг хүлээнэ), үгүй бол ТУРШИЛТ
function PayModal({ p, onClose, onPaid }: { p: EmcParcelView; onClose: () => void; onPaid: () => void }) {
  const [state, setState] = useState<{ url?: string; mock?: boolean; error?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  // Эцэг компонент дахин зурагдахад polling дахин эхлэхгүй
  const paidRef = useRef(onPaid)
  paidRef.current = onPaid

  useEffect(() => {
    let dead = false
    fetch('/api/emc/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }) })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!dead) setState(r.ok ? j : { error: j.error || 'Алдаа' }) })
      .catch(() => { if (!dead) setState({ error: 'Холболтын алдаа' }) })
    return () => { dead = true }
  }, [p.id])

  // Жинхэнэ QPay: төлөгдсөн эсэхийг 4 секунд тутам шалгана (банкны аппаас буцаж ирэхэд ч)
  useEffect(() => {
    if (!state?.url) return
    let stop = false
    const tick = async () => {
      const r = await fetch(`/api/emc/pay?id=${p.id}`).then(x => x.json()).catch(() => null)
      if (stop) return
      if (r?.paid) { toast.success(`${p.no} төлөгдлөө`); paidRef.current(); return }
      setTimeout(tick, 4000)
    }
    const t = setTimeout(tick, 4000)
    return () => { stop = true; clearTimeout(t) }
  }, [state?.url, p.id, p.no])

  async function confirmMock() {
    setBusy(true)
    const r = await fetch('/api/emc/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, confirm: true }) })
    setBusy(false)
    if (r.ok) { toast.success(`${p.no} төлөгдлөө (туршилт)`); onPaid() }
    else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }

  return (
    <div className="emc-modal" role="dialog" aria-modal="true">
      <div className="card">
        {state?.mock && <span className="emc-test">ТУРШИЛТ · бодит төлбөр биш</span>}
        <b style={{ fontSize: '1.1rem' }}>{p.no} · QPay</b>
        <div style={{ fontSize: '1.9rem', fontWeight: 800 }}>{mnt(p.priceMnt)}</div>
        {!state ? <p className="empty">Нэхэмжлэх үүсгэж байна…</p>
          : state.error ? <p className="msg-error">{state.error}</p>
          : state.url ? (
            <>
              <a className="btn" href={state.url} target="_blank" rel="noreferrer">QPay-ээр төлөх</a>
              <small style={{ color: 'var(--muted)' }}>Банкны аппаараа төлсний дараа энэ цонх автоматаар «Төлсөн» болно.</small>
              <span className="emc-wait"><i /> Төлбөр хүлээж байна…</span>
            </>
          ) : (
            <>
              <div className="emc-qr" aria-hidden="true" />
              <small style={{ color: 'var(--muted)' }}>QPay хараахан холбогдоогүй. Одоохондоо доорх товчоор туршина.</small>
              <button type="button" className="btn" disabled={busy} onClick={() => void confirmMock()}>{busy ? '…' : 'Төлсөн (туршилт)'}</button>
            </>
          )}
        <button type="button" className="btn-ghost" onClick={onClose}>Хаах</button>
      </div>
    </div>
  )
}

const CSS = `
.emc{min-height:100vh;display:flex;flex-direction:column;background:var(--bg)}
.emc-main{width:100%;max-width:1120px;margin:0 auto;padding:1rem 16px 2.5rem;flex:1}
.emc-nav-r{display:flex;align-items:center;gap:.5rem;min-width:0}
.emc-who{display:flex;flex-direction:column;align-items:flex-end;line-height:1.2;min-width:0}
.emc-who b{font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px}
.emc-who small{color:var(--muted);font-size:.74rem}
.emc-push{width:100%;display:flex;align-items:center;gap:.5rem;text-align:left;padding:.55rem .8rem;margin:0 0 .8rem;border:1px dashed var(--accent);border-radius:10px;background:var(--surface);color:var(--text);cursor:pointer;font:inherit;font-size:.84rem}
.emc-mail{display:flex;align-items:center;gap:.5rem;padding:.45rem .5rem .45rem .8rem;margin:0 0 .8rem;border:1px solid var(--border);border-radius:10px;background:var(--surface)}
.emc-mail input{flex:1;min-width:0;border:0;background:none;color:var(--text);font:inherit;font-size:.86rem;outline:none}
.emc-mail-line{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap;margin:0 0 .8rem;color:var(--muted);font-size:.8rem}
.emc-mail-line b{color:var(--text);font-weight:600}
.emc-mail-line button{border:0;background:none;color:var(--accent);font:inherit;font-weight:600;cursor:pointer;padding:0}
.emc-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:.4rem;margin-bottom:.8rem}
.emc-stats button{display:flex;flex-direction:column;align-items:center;gap:.05rem;padding:.45rem .2rem;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--text);cursor:pointer;font:inherit;min-width:0}
.emc-stats b{font-size:1.1rem;line-height:1.2;font-variant-numeric:tabular-nums;white-space:nowrap}
.emc-stats small{color:var(--muted);font-size:.7rem;white-space:nowrap}
.emc-stats .t-wait b{color:#b7791f}.emc-stats .t-road b{color:#2b6cb0}.emc-stats .t-done b{color:var(--green)}.emc-stats .t-pay b{color:var(--accent)}
[data-theme="night"] .emc-stats .t-wait b{color:#f6c768}[data-theme="night"] .emc-stats .t-road b{color:#90cdf4}
.emc-stats button.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.emc-road{display:flex;flex-direction:column;gap:.3rem;margin-bottom:.8rem}
.emc-road div{display:flex;align-items:center;gap:.45rem;padding:.45rem .75rem;border-radius:10px;background:color-mix(in srgb,#3182ce 10%,var(--surface));font-size:.84rem;min-width:0}
.emc-road div b{white-space:nowrap;flex-shrink:0}
.emc-road div span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.emc-road div em{font-style:normal;font-weight:700;color:#2b6cb0;white-space:nowrap}
[data-theme="night"] .emc-road div em{color:#90cdf4}
.emc-road div small{margin-left:auto;color:var(--muted);white-space:nowrap}
.emc-bar{display:flex;align-items:center;justify-content:space-between;gap:.5rem;border-bottom:1px solid var(--border);margin-bottom:.8rem}
.emc-tabs{display:flex}
.emc-tabs button{position:relative;display:inline-flex;align-items:center;gap:.35rem;padding:.55rem .85rem;border:0;border-bottom:2px solid transparent;background:none;color:var(--muted);font:inherit;font-weight:600;cursor:pointer}
.emc-tabs button.on{color:var(--text);border-bottom-color:var(--accent)}
.emc-tabs sup{min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:var(--accent);color:#fff;font-size:.62rem;line-height:16px;text-align:center}
.emc-paid{display:inline-flex;align-items:center;gap:.25rem;color:var(--green);font-weight:700;font-size:.82rem;white-space:nowrap}
.emc-pay{display:grid;grid-template-columns:1fr 1fr;gap:1.25rem;align-items:start}
.emc-pay h2{display:flex;justify-content:space-between;font-size:1rem;margin:0 0 .5rem}
.emc-pay h2 span{color:var(--accent)}
.emc-row{display:flex;justify-content:space-between;align-items:center;gap:.75rem;padding:.65rem .85rem;border:1px solid var(--border);border-radius:12px;background:var(--surface);margin-bottom:.45rem}
.emc-row small{display:block;color:var(--muted);font-size:.78rem;margin-top:.1rem}
.emc-row-r{display:flex;align-items:center;gap:.5rem;flex-shrink:0}
.emc-foot{border-top:1px solid var(--border);background:var(--surface);padding:.75rem 16px calc(.75rem + env(safe-area-inset-bottom,0px))}
.emc-foot-row{max-width:1120px;margin:0 auto;display:flex;justify-content:center;gap:.5rem;flex-wrap:wrap}
.emc-foot-row a,.emc-foot-row button{display:inline-flex;align-items:center;gap:.35rem;padding:.5rem .9rem;border-radius:999px;border:1px solid var(--border);background:var(--bg);color:var(--text);font:inherit;font-size:.85rem;font-weight:600;text-decoration:none;cursor:pointer}
.emc-foot-row .on{border-color:var(--accent);color:var(--accent)}
.emc-foot-panel{max-width:420px;margin:.7rem auto 0;display:flex;flex-direction:column;align-items:center;gap:.3rem;text-align:center;font-size:.88rem}
.emc-foot-panel small{color:var(--muted)}
.emc-qr-img{width:180px;height:180px;object-fit:contain;background:#fff;border-radius:10px;padding:6px}
.emc-acc{display:inline-flex;align-items:center;gap:.4rem;padding:.35rem .7rem;border-radius:8px;border:1px dashed var(--border);background:none;color:var(--text);font:inherit;font-size:1.05rem;cursor:pointer}
.emc-modal{position:fixed;inset:0;z-index:2500;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px}
.emc-modal .card{width:100%;max-width:360px;text-align:center;display:flex;flex-direction:column;gap:.6rem}
.emc-wait{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;color:var(--muted);font-size:.85rem}
.emc-wait i{width:10px;height:10px;border-radius:50%;background:var(--accent);animation:emcpulse 1s ease-in-out infinite}
@keyframes emcpulse{50%{opacity:.25}}
.emc-test{align-self:center;font-size:.75rem;font-weight:800;padding:.2rem .6rem;border-radius:20px;background:var(--surface2);color:var(--danger)}
.emc-qr{width:180px;height:180px;margin:0 auto;border-radius:8px;background:repeating-conic-gradient(var(--text) 0% 25%,transparent 0% 50%) 0 0/24px 24px;opacity:.25}
.emc-lightbox{position:fixed;inset:0;z-index:3000;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:16px}
.emc-lightbox img{max-width:100%;max-height:100%;border-radius:8px}
.emc-lightbox button{position:absolute;top:12px;right:12px;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.15);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center}
@media (max-width:760px){.emc-pay{grid-template-columns:1fr}}
@media (max-width:640px){.emc-who{display:none}.emc-road div small{display:none}}
`
