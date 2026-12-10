'use client'
// emc.aicargo.mn харилцагч: ачааны явц (Хүлээн авсан → Ачигдсан → УБ-д буусан), зураг, жин, м³, машин,
// төлбөр (хүлээгдэж буй нэхэмжлэх, төлсөн түүх). Header, footer нь админы тохиргооноос.
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Bell, LogOut, Package, Truck, MapPin, Wallet, Receipt, CheckCircle2, X } from 'lucide-react'
import NavLogo from '@/app/components/NavLogo'
import SiteFooter from '@/app/components/SiteFooter'
import { usePush } from '@/lib/pwa-client'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import type { EreenAddress } from '@/lib/ereen-address'

type Parcel = {
  id: number; no: string; status: string; description: string | null; photos: string[]; weightKg: string | null; volumeM3: string | null
  priceMnt: number; paidAt: string | null; createdAt: string; truck: { name: string; loadedAt: string; arrivedAt: string | null } | null
}
type Cargo = {
  name: string; logoUrl: string; ereemReceiver: string; ereemPhone: string; ereemRegion: string; ereemAddress: string; addresses?: EreenAddress[]
  tariff: string | null; announcement: string | null; contactInfo: string | null
  bankName: string | null; bankAccountHolder: string | null; bankAccountNumber: string | null; bankTransferNote: string | null
}

const STATUS: Record<string, { label: string; tone: string }> = {
  RECEIVED: { label: 'Ачигдахаар хүлээж байна', tone: 'wait' },
  LOADED: { label: 'Замд яваа', tone: 'road' },
  ARRIVED: { label: 'УБ-д буусан', tone: 'done' },
}
const ORDER = ['RECEIVED', 'LOADED', 'ARRIVED']
const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
const num = (v: string | null, unit: string) => (v ? `${Number(v).toLocaleString('en-US')} ${unit}` : '—')

export default function EmcClient({ cargo }: { cargo: Cargo }) {
  const [data, setData] = useState<{ user: { name: string; phone: string } | null; parcels: Parcel[] } | null>(null)
  const [view, setView] = useState<'parcels' | 'pay'>('parcels')
  const [filter, setFilter] = useState<string>('all')
  const [pay, setPay] = useState<Parcel | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const push = usePush()

  const load = () => fetch('/api/emc/my').then(r => (r.status === 401 ? (location.href = '/login', null) : r.json())).then(j => j && setData(j)).catch(() => {})
  useEffect(() => { void load() }, [])

  async function logout() {
    if (!await confirmAsync('Гарах уу?')) return
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    location.href = '/login'
  }

  const parcels = useMemo(() => data?.parcels ?? [], [data])
  const count = (s: string) => parcels.filter(p => p.status === s).length
  const unpaid = parcels.filter(p => !p.paidAt && p.priceMnt > 0)
  const paid = parcels.filter(p => p.paidAt).sort((a, b) => +new Date(b.paidAt!) - +new Date(a.paidAt!))
  const due = unpaid.reduce((a, p) => a + p.priceMnt, 0)
  const shown = filter === 'all' ? parcels : parcels.filter(p => p.status === filter)

  // Замд яваа машинууд — аль ачаа аль машинд
  const onRoad = useMemo(() => {
    const m = new Map<string, { loadedAt: string; nos: string[] }>()
    for (const p of parcels) if (p.status === 'LOADED' && p.truck) {
      const e = m.get(p.truck.name) ?? { loadedAt: p.truck.loadedAt, nos: [] }
      e.nos.push(p.no); m.set(p.truck.name, e)
    }
    return [...m]
  }, [parcels])

  return (
    <div className="emc">
      <style>{CSS}</style>
      <nav className="nav">
        <Link href="/emc" style={{ minWidth: 0, overflow: 'hidden' }}><NavLogo name={cargo.name || undefined} logoUrl={cargo.logoUrl || undefined} /></Link>
        <div className="emc-nav-r">
          {data?.user && <span className="emc-who"><b>{data.user.name}</b><small>{data.user.phone}</small></span>}
          <button type="button" className="btn-ghost btn-sm" onClick={() => void logout()}><LogOut size={15} /><span className="emc-hide-sm">Гарах</span></button>
        </div>
      </nav>

      <main className="emc-main">
        {push.state === 'off' && (
          <button type="button" className="emc-push" onClick={() => void push.enable().then(() => toast.success('Мэдэгдэл асаалаа'))}>
            <Bell size={18} /> <span><b>Мэдэгдэл асаах</b> — ачаа хүлээн авах, ачигдах, УБ-д буух үед утсанд тань мэдэгдэнэ</span>
          </button>
        )}
        {push.state === 'needs-install' && (
          <p className="emc-push"><Bell size={18} /> <span>Мэдэгдэл авахын тулд энэ хуудсыг «Нүүр дэлгэцэнд нэмэх»-ээр апп болгож суулгаад тэндээсээ нээнэ үү.</span></p>
        )}

        {/* Тойм */}
        <section className="emc-stats">
          {ORDER.map(s => (
            <button key={s} type="button" className={`emc-stat t-${STATUS[s].tone}${view === 'parcels' && filter === s ? ' on' : ''}`} onClick={() => { setView('parcels'); setFilter(filter === s ? 'all' : s) }}>
              <span className="emc-stat-ic">{s === 'RECEIVED' ? <Package size={18} /> : s === 'LOADED' ? <Truck size={18} /> : <MapPin size={18} />}</span>
              <b>{count(s)}</b><small>{STATUS[s].label}</small>
            </button>
          ))}
          <button type="button" className={`emc-stat t-pay${view === 'pay' ? ' on' : ''}`} onClick={() => setView('pay')}>
            <span className="emc-stat-ic"><Wallet size={18} /></span>
            <b>{mnt(due)}</b><small>Төлөх дүн · {unpaid.length} нэхэмжлэх</small>
          </button>
        </section>

        {onRoad.length > 0 && view === 'parcels' && (
          <section className="emc-road">
            {onRoad.map(([name, t]) => (
              <div key={name}><Truck size={16} /> <b>{name}</b> машинд таны {t.nos.join(', ')} ачаа хамт ачигдаж УБ руу явж байна · {when(t.loadedAt)}</div>
            ))}
          </section>
        )}

        <div className="emc-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={view === 'parcels'} className={view === 'parcels' ? 'on' : ''} onClick={() => setView('parcels')}><Package size={16} /> Ачаа</button>
          <button type="button" role="tab" aria-selected={view === 'pay'} className={view === 'pay' ? 'on' : ''} onClick={() => setView('pay')}><Receipt size={16} /> Төлбөр</button>
        </div>

        {data === null ? <p className="empty">Ачаалж байна…</p> : view === 'parcels' ? (
          <>
            <div className="emc-chips">
              {[['all', `Бүгд (${parcels.length})`], ...ORDER.map(s => [s, `${STATUS[s].label} (${count(s)})`])].map(([k, l]) => (
                <button key={k} type="button" className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
            {!shown.length ? <p className="empty">Ачаа алга</p> : (
              <div className="emc-grid">
                {shown.map(p => <ParcelCard key={p.id} p={p} onPhoto={setPhoto} onPay={() => setPay(p)} />)}
              </div>
            )}
          </>
        ) : (
          <div className="emc-pay">
            <section>
              <h2>Хүлээгдэж буй нэхэмжлэх <span>{mnt(due)}</span></h2>
              {!unpaid.length ? <p className="empty">Төлөх нэхэмжлэх алга</p> : unpaid.map(p => (
                <div key={p.id} className="emc-row">
                  <div><b>{p.no}</b> <span className={`emc-badge t-${STATUS[p.status].tone}`}>{STATUS[p.status].label}</span><small>{p.description || '—'} · {num(p.weightKg, 'кг')} · {num(p.volumeM3, 'м³')}</small></div>
                  <div className="emc-row-r"><b>{mnt(p.priceMnt)}</b><button type="button" className="btn btn-sm" onClick={() => setPay(p)}>Төлөх</button></div>
                </div>
              ))}
            </section>
            <section>
              <h2>Төлсөн түүх <span>{mnt(paid.reduce((a, p) => a + p.priceMnt, 0))}</span></h2>
              {!paid.length ? <p className="empty">Одоогоор төлбөр хийгээгүй</p> : paid.map(p => (
                <div key={p.id} className="emc-row">
                  <div><b>{p.no}</b><small>{p.description || '—'} · {when(p.paidAt!)}</small></div>
                  <div className="emc-row-r"><b>{mnt(p.priceMnt)}</b><span className="emc-paid"><CheckCircle2 size={15} /> Төлсөн</span></div>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>

      <SiteFooter cargoName={cargo.name} ereemReceiver={cargo.ereemReceiver} ereemPhone={cargo.ereemPhone} ereemRegion={cargo.ereemRegion} ereemAddress={cargo.ereemAddress} addresses={cargo.addresses}
        tariff={cargo.tariff} announcement={cargo.announcement} contactInfo={cargo.contactInfo} bankName={cargo.bankName} bankAccountHolder={cargo.bankAccountHolder} bankAccountNumber={cargo.bankAccountNumber} bankTransferNote={cargo.bankTransferNote} />

      {pay && <MockPay p={pay} onClose={() => setPay(null)} onPaid={() => { setPay(null); void load() }} />}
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

// Ачааны карт: дугаар, төлөв, явцын шат (огноотой), зураг, дэлгэрэнгүй, төлбөр
function ParcelCard({ p, onPhoto, onPay }: { p: Parcel; onPhoto: (u: string) => void; onPay: () => void }) {
  const st = STATUS[p.status] ?? STATUS.RECEIVED
  const at = ORDER.indexOf(p.status)
  const steps: [string, string | null][] = [
    ['Хүлээн авсан', p.createdAt],
    ['Ачигдсан', p.truck?.loadedAt ?? null],
    ['УБ-д буусан', p.truck?.arrivedAt ?? null],
  ]
  return (
    <article className="emc-card">
      <header>
        <b className="emc-no">{p.no}</b>
        <span className={`emc-badge t-${st.tone}`}>{st.label}</span>
      </header>

      <ol className="emc-steps">
        {steps.map(([label, d], i) => (
          <li key={label} className={i <= at ? 'done' : ''}>
            <i />
            <span>{label}</span>
            <small>{i <= at && d ? when(d) : '—'}</small>
          </li>
        ))}
      </ol>

      {p.photos.length > 0 && (
        <div className={`emc-photos${p.photos.length === 1 ? " one" : ""}`}>
          {p.photos.map((u, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt={`${p.no} зураг ${i + 1}`} loading="lazy" onClick={() => onPhoto(u)} className={i === 0 ? 'main' : ''} />
          ))}
        </div>
      )}

      <dl className="emc-dl">
        {p.description && <><dt>Тайлбар</dt><dd>{p.description}</dd></>}
        <dt>Жин</dt><dd>{num(p.weightKg, 'кг')}</dd>
        <dt>Эзлэхүүн</dt><dd>{num(p.volumeM3, 'м³')}</dd>
        {p.truck && <><dt>Машин</dt><dd><Truck size={14} /> {p.truck.name}</dd></>}
      </dl>

      <footer>
        <b className="emc-price">{p.priceMnt ? mnt(p.priceMnt) : 'Төлбөр тооцогдоогүй'}</b>
        {p.paidAt ? <span className="emc-paid"><CheckCircle2 size={16} /> Төлсөн · {when(p.paidAt)}</span>
          : p.priceMnt > 0 ? <button type="button" className="btn" onClick={onPay}>QPay-ээр төлөх</button> : null}
      </footer>
    </article>
  )
}

// ТУРШИЛТЫН QPay — бодит мөнгө авахгүй. Byl холбогдмогц жинхэнэ нэхэмжлэх, банкны апп руу шилжүүлнэ
function MockPay({ p, onClose, onPaid }: { p: Parcel; onClose: () => void; onPaid: () => void }) {
  const [busy, setBusy] = useState(false)
  async function confirm() {
    setBusy(true)
    const r = await fetch('/api/emc/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, confirm: true }) })
    setBusy(false)
    if (r.ok) { toast.success(`${p.no} төлөгдлөө (туршилт)`); onPaid() }
    else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }
  return (
    <div className="emc-modal" role="dialog" aria-modal="true">
      <div className="card">
        <span className="emc-test">ТУРШИЛТ · бодит төлбөр биш</span>
        <b style={{ fontSize: '1.1rem' }}>{p.no} · QPay</b>
        <div style={{ fontSize: '1.9rem', fontWeight: 800 }}>{mnt(p.priceMnt)}</div>
        <div className="emc-qr" aria-hidden="true" />
        <small style={{ color: 'var(--muted)' }}>Жинхэнэ QPay удахгүй холбогдоно. Одоохондоо доорх товчоор туршина.</small>
        <button type="button" className="btn" disabled={busy} onClick={() => void confirm()}>{busy ? '…' : 'Төлсөн (туршилт)'}</button>
        <button type="button" className="btn-ghost" onClick={onClose}>Болих</button>
      </div>
    </div>
  )
}

const CSS = `
.emc{min-height:100vh;display:flex;flex-direction:column;background:var(--bg)}
.emc-main{width:100%;max-width:1120px;margin:0 auto;padding:1.25rem 16px 3rem;flex:1}
.emc-nav-r{display:flex;align-items:center;gap:.75rem;min-width:0}
.emc-who{display:flex;flex-direction:column;align-items:flex-end;line-height:1.2;min-width:0}
.emc-who b{font-size:.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px}
.emc-who small{color:var(--muted);font-size:.75rem}
.emc-push{width:100%;display:flex;align-items:center;gap:.6rem;text-align:left;padding:.75rem 1rem;margin:0 0 1rem;border:1px dashed var(--accent);border-radius:12px;background:var(--surface);color:var(--text);cursor:pointer;font:inherit;font-size:.9rem}
.emc-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:.75rem;margin-bottom:1rem}
.emc-stat{display:flex;flex-direction:column;align-items:flex-start;gap:.2rem;padding:.9rem 1rem;border:1px solid var(--border);border-radius:14px;background:var(--surface);color:var(--text);cursor:pointer;font:inherit;text-align:left}
.emc-stat b{font-size:1.6rem;line-height:1.1;font-variant-numeric:tabular-nums}
.emc-stat small{color:var(--muted);font-size:.8rem}
.emc-stat.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.emc-stat-ic{display:inline-flex;width:32px;height:32px;align-items:center;justify-content:center;border-radius:9px;background:var(--surface2);margin-bottom:.25rem}
.t-wait .emc-stat-ic{color:#b7791f}.t-road .emc-stat-ic{color:#2b6cb0}.t-done .emc-stat-ic{color:var(--green)}.t-pay .emc-stat-ic{color:var(--accent)}
.emc-road{display:flex;flex-direction:column;gap:.4rem;margin-bottom:1rem}
.emc-road div{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap;padding:.65rem .9rem;border-radius:12px;background:color-mix(in srgb,#2b6cb0 10%,var(--surface));font-size:.9rem}
.emc-tabs{display:flex;gap:.25rem;border-bottom:1px solid var(--border);margin-bottom:1rem}
.emc-tabs button{display:inline-flex;align-items:center;gap:.4rem;padding:.65rem 1rem;border:0;border-bottom:2px solid transparent;background:none;color:var(--muted);font:inherit;font-weight:600;cursor:pointer}
.emc-tabs button.on{color:var(--text);border-bottom-color:var(--accent)}
.emc-chips{display:flex;gap:.4rem;overflow-x:auto;padding-bottom:.25rem;margin-bottom:1rem}
.emc-chips button{flex-shrink:0;padding:.4rem .8rem;border-radius:999px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit;font-size:.85rem;cursor:pointer}
.emc-chips button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.emc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
.emc-card{display:flex;flex-direction:column;gap:.9rem;padding:1.1rem;border:1px solid var(--border);border-radius:16px;background:var(--surface)}
.emc-card header,.emc-card footer{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap}
.emc-no{font-size:1.4rem;letter-spacing:.02em}
.emc-badge{display:inline-flex;align-items:center;padding:.25rem .65rem;border-radius:999px;font-size:.78rem;font-weight:700;margin-left:.4rem}
.emc-badge.t-wait{background:color-mix(in srgb,#d69e2e 16%,transparent);color:#975a16}
.emc-badge.t-road{background:color-mix(in srgb,#3182ce 15%,transparent);color:#2b6cb0}
.emc-badge.t-done{background:color-mix(in srgb,var(--green) 15%,transparent);color:var(--green)}
.emc-steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);position:relative}
.emc-steps li{display:flex;flex-direction:column;align-items:center;text-align:center;gap:.2rem;position:relative}
.emc-steps li i{width:14px;height:14px;border-radius:50%;background:var(--surface);border:2px solid var(--border);z-index:1}
.emc-steps li:not(:first-child)::before{content:'';position:absolute;top:6px;right:50%;width:100%;height:2px;background:var(--border)}
.emc-steps li.done i{background:var(--accent);border-color:var(--accent)}
.emc-steps li.done:not(:first-child)::before{background:var(--accent)}
.emc-steps span{font-size:.8rem;font-weight:600}
.emc-steps small{font-size:.72rem;color:var(--muted)}
.emc-photos{display:grid;grid-template-columns:2fr 1fr 1fr;gap:.4rem}
.emc-photos img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;cursor:zoom-in;background:var(--surface2)}
.emc-photos img.main{grid-row:span 2;aspect-ratio:auto;height:100%}
.emc-photos.one{grid-template-columns:1fr}.emc-photos.one img.main{grid-row:auto;aspect-ratio:16/10}
.emc-dl{display:grid;grid-template-columns:auto 1fr;gap:.35rem 1rem;margin:0;font-size:.92rem}
.emc-dl dt{color:var(--muted)}.emc-dl dd{margin:0;display:flex;align-items:center;gap:.3rem;min-width:0;overflow-wrap:anywhere}
.emc-card footer{border-top:1px solid var(--border);padding-top:.8rem;margin-top:auto}
.emc-price{font-size:1.3rem;color:var(--accent)}
.emc-paid{display:inline-flex;align-items:center;gap:.3rem;color:var(--green);font-weight:700;font-size:.9rem}
.emc-pay{display:grid;grid-template-columns:1fr 1fr;gap:1.25rem;align-items:start}
.emc-pay h2{display:flex;justify-content:space-between;font-size:1.05rem;margin:0 0 .6rem}
.emc-pay h2 span{color:var(--accent)}
.emc-row{display:flex;justify-content:space-between;align-items:center;gap:.75rem;padding:.8rem 1rem;border:1px solid var(--border);border-radius:12px;background:var(--surface);margin-bottom:.5rem}
.emc-row small{display:block;color:var(--muted);font-size:.8rem;margin-top:.15rem}
.emc-row-r{display:flex;align-items:center;gap:.6rem;flex-shrink:0}
.emc-modal{position:fixed;inset:0;z-index:2500;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px}
.emc-modal .card{width:100%;max-width:360px;text-align:center;display:flex;flex-direction:column;gap:.6rem}
.emc-test{align-self:center;font-size:.75rem;font-weight:800;padding:.2rem .6rem;border-radius:20px;background:var(--surface2);color:var(--danger)}
.emc-qr{width:180px;height:180px;margin:0 auto;border-radius:8px;background:repeating-conic-gradient(var(--text) 0% 25%,transparent 0% 50%) 0 0/24px 24px;opacity:.25}
.emc-lightbox{position:fixed;inset:0;z-index:3000;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:16px}
.emc-lightbox img{max-width:100%;max-height:100%;border-radius:8px}
.emc-lightbox button{position:absolute;top:12px;right:12px;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.15);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center}
@media (max-width:900px){.emc-stats{grid-template-columns:repeat(2,1fr)}.emc-pay{grid-template-columns:1fr}}
@media (max-width:640px){.emc-grid{grid-template-columns:1fr}.emc-who{display:none}.emc-hide-sm{display:none}.emc-stats{gap:.5rem}.emc-stat{padding:.65rem .75rem}.emc-stat-ic{display:none}.emc-stat b{font-size:1.25rem}.emc-stat small{font-size:.74rem}.emc-card{padding:.9rem}.emc-steps span{font-size:.74rem}}
`
