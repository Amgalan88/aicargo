'use client'
// EMC: админ, харилцагч хоёрт нийтлэг — нягт ачааны карт, өдрөөр бүлэглэсэн жагсаалт, шүүлтүүр, харах горим
import type { ReactNode } from 'react'
import { LayoutGrid, CalendarDays, Truck } from 'lucide-react'
import { EMC_STAGES, EMC_STAGE_LABEL, type EmcStage } from '@/lib/emc-slug'

export type EmcParcelView = {
  id: number; no: string; status: string; description: string | null; photos: string[]; weightKg: string | number | null; volumeM3: string | number | null
  priceMnt: number; paidAt: string | null; createdAt: string
  truck: { id?: number; name: string; loadedAt?: string; arrivedAt?: string | null; stage?: string | null; stageAt?: string | null } | null
  customer?: { name: string; phone: string } | null
}

export const STATUS: Record<string, { label: string; short: string; tone: string }> = {
  RECEIVED: { label: 'Ачигдахаар хүлээж байна', short: 'Хүлээж буй', tone: 'wait' },
  LOADED: { label: 'Замд яваа', short: 'Замд', tone: 'road' },
  ARRIVED: { label: 'УБ-д буусан', short: 'Буусан', tone: 'done' },
}
export const ORDER = ['RECEIVED', 'LOADED', 'ARRIVED']
export const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`
export const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
export const dayKey = (s: string) => new Date(s).toLocaleDateString('en-CA', { timeZone: 'Asia/Ulaanbaatar' })
/** Төлөвийн нэр: замд яваа бол гаалийн дэд төлөвтэй («Замд · Хятадын гааль») */
export function statusText(p: EmcParcelView, short = true): string {
  const base = STATUS[p.status] ?? STATUS.RECEIVED
  const st = p.status === 'LOADED' && p.truck?.stage ? EMC_STAGE_LABEL[p.truck.stage as EmcStage] : null
  return st ? (short ? st : `${base.label} · ${st}`) : (short ? base.short : base.label)
}
/** Явц 0..5: хүлээн авсан → ачигдсан → Хятадын гааль → Монголын гааль → гаалиас гарсан → буусан */
export function progress(p: EmcParcelView): number {
  if (p.status === 'ARRIVED') return 5
  if (p.status === 'LOADED') return 1 + (p.truck?.stage ? EMC_STAGES.indexOf(p.truck.stage as EmcStage) + 1 : 0)
  return 0
}
const num = (v: string | number | null, unit: string) => (v != null && v !== '' ? `${Number(v).toLocaleString('en-US')} ${unit}` : null)

/** Шүүлтүүр: нэг мөрөнд багтана, тоо нь баруун дээд буланд */
export function StatusChips({ value, onChange, counts, total }: { value: string; onChange: (v: string) => void; counts: Record<string, number>; total: number }) {
  const items: [string, string, number][] = [['all', 'Бүгд', total], ...ORDER.map(s => [s, STATUS[s].short, counts[s] ?? 0] as [string, string, number])]
  return (
    <div className="ec-chips" role="tablist">
      {items.map(([k, l, n]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {l}{n > 0 && <sup>{n}</sup>}
        </button>
      ))}
    </div>
  )
}

/** Карт / Өдрөөр */
export function ViewToggle({ value, onChange }: { value: 'card' | 'day'; onChange: (v: 'card' | 'day') => void }) {
  return (
    <div className="ec-view" role="group" aria-label="Харах хэлбэр">
      <button type="button" className={value === 'card' ? 'on' : ''} onClick={() => onChange('card')} aria-label="Картаар"><LayoutGrid size={15} /><span>Карт</span></button>
      <button type="button" className={value === 'day' ? 'on' : ''} onClick={() => onChange('day')} aria-label="Өдрөөр"><CalendarDays size={15} /><span>Өдрөөр</span></button>
    </div>
  )
}

function Steps({ p }: { p: EmcParcelView }) {
  const at = progress(p)
  return (
    <span className="ec-steps" aria-label={statusText(p, false)} title={statusText(p, false)}>
      {[0, 1, 2, 3, 4, 5].map(i => <i key={i} className={i <= at ? 'on' : ''} />)}
    </span>
  )
}

/** Нягт карт: зураг зүүн талд, мэдээлэл баруун талд */
export function EmcCard({ p, onPhoto, select, actions }: { p: EmcParcelView; onPhoto?: (u: string) => void; select?: ReactNode; actions?: ReactNode }) {
  const st = STATUS[p.status] ?? STATUS.RECEIVED
  const meta = [num(p.weightKg, 'кг'), num(p.volumeM3, 'м³')].filter(Boolean).join(' · ')
  const at = p.status === 'ARRIVED' ? p.truck?.arrivedAt : p.status === 'LOADED' ? (p.truck?.stageAt ?? p.truck?.loadedAt) : p.createdAt
  return (
    <article className="ec-card">
      <button type="button" className="ec-thumb" onClick={() => p.photos[0] && onPhoto?.(p.photos[0])} disabled={!p.photos[0]} aria-label="Зураг томоор">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.photos[0] ? <img src={p.photos[0]} alt={p.no} loading="lazy" /> : <span>—</span>}
        {p.photos.length > 1 && <em>+{p.photos.length - 1}</em>}
      </button>
      <div className="ec-body">
        <div className="ec-top">
          <b className="ec-no">{p.no}</b>
          <span className={`ec-badge t-${st.tone}`}>{statusText(p)}</span>
          <Steps p={p} />
          {select && <span className="ec-sel">{select}</span>}
        </div>
        {p.customer && <div className="ec-cust"><b>{p.customer.name}</b> · {p.customer.phone}</div>}
        {p.description && <div className="ec-desc">{p.description}</div>}
        <div className="ec-meta">
          {meta && <span>{meta}</span>}
          {p.truck && <span><Truck size={12} /> {p.truck.name}</span>}
          {at && <span>{when(at)}</span>}
        </div>
        <div className="ec-foot">
          <b className="ec-price">{p.priceMnt ? mnt(p.priceMnt) : <small>Төлбөр тооцогдоогүй</small>}</b>
          {actions}
        </div>
      </div>
    </article>
  )
}

/** Өдрөөр бүлэглэсэн нягт жагсаалт (хүлээн авсан өдрөөр) */
export function EmcDayList({ parcels, row }: { parcels: EmcParcelView[]; row: (p: EmcParcelView) => ReactNode }) {
  const groups = new Map<string, EmcParcelView[]>()
  for (const p of parcels) { const k = dayKey(p.createdAt); groups.set(k, [...(groups.get(k) ?? []), p]) }
  return (
    <div className="ec-days">
      {[...groups].sort((a, b) => b[0].localeCompare(a[0])).map(([d, ps]) => (
        <section key={d}>
          <h3><span>{d.replace(/-/g, '.')}</span><small>{ps.length} ачаа · {mnt(ps.reduce((a, p) => a + p.priceMnt, 0))}</small></h3>
          <div className="ec-day-rows">{ps.map(p => <div key={p.id} className="ec-day-row">{row(p)}</div>)}</div>
        </section>
      ))}
    </div>
  )
}

/** Өдрөөр харахад нэг мөр */
export function EmcDayRow({ p, onPhoto, trailing }: { p: EmcParcelView; onPhoto?: (u: string) => void; trailing?: ReactNode }) {
  const st = STATUS[p.status] ?? STATUS.RECEIVED
  return (
    <>
      <button type="button" className="ec-mini" onClick={() => p.photos[0] && onPhoto?.(p.photos[0])} disabled={!p.photos[0]} aria-label="Зураг">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.photos[0] ? <img src={p.photos[0]} alt="" loading="lazy" /> : null}
      </button>
      <b className="ec-no-s">{p.no}</b>
      <span className="ec-day-mid">{p.customer ? <b>{p.customer.name} · </b> : null}{p.description || [num(p.weightKg, 'кг'), num(p.volumeM3, 'м³')].filter(Boolean).join(' · ') || '—'}</span>
      <span className={`ec-badge t-${st.tone}`}>{statusText(p)}</span>
      <b className="ec-day-price">{p.priceMnt ? mnt(p.priceMnt) : '—'}</b>
      {trailing}
    </>
  )
}

export const EMC_CSS = `
.ec-chips{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:.35rem;margin-bottom:.9rem}
.ec-chips button{position:relative;padding:.5rem .25rem;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit;font-size:.82rem;font-weight:600;cursor:pointer;white-space:nowrap;overflow:visible}
.ec-chips button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.ec-chips sup{position:absolute;top:-7px;right:-4px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--text);color:var(--bg);font-size:.66rem;line-height:18px;font-weight:800;text-align:center}
.ec-chips button.on sup{background:#fff;color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.ec-view{display:inline-flex;border:1px solid var(--border);border-radius:10px;overflow:hidden;background:var(--surface)}
.ec-view button{display:inline-flex;align-items:center;gap:.3rem;padding:.4rem .65rem;border:0;background:none;color:var(--muted);font:inherit;font-size:.8rem;font-weight:600;cursor:pointer}
.ec-view button.on{background:var(--surface2);color:var(--text)}
.ec-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:.7rem}
.ec-card{display:flex;gap:.75rem;padding:.7rem;border:1px solid var(--border);border-radius:14px;background:var(--surface);min-width:0}
.ec-thumb{position:relative;flex-shrink:0;width:96px;height:96px;padding:0;border:0;border-radius:10px;overflow:hidden;background:var(--surface2);cursor:zoom-in}
.ec-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.ec-thumb em{position:absolute;right:4px;bottom:4px;padding:0 6px;border-radius:8px;background:rgba(0,0,0,.6);color:#fff;font-style:normal;font-size:.7rem;font-weight:700}
.ec-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:.25rem}
.ec-top{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}
.ec-no{font-size:1.05rem}
.ec-sel{margin-left:auto}
.ec-badge{display:inline-flex;align-items:center;padding:.12rem .5rem;border-radius:999px;font-size:.72rem;font-weight:700;white-space:nowrap}
.ec-badge.t-wait{background:color-mix(in srgb,#d69e2e 18%,transparent);color:#975a16}
.ec-badge.t-road{background:color-mix(in srgb,#3182ce 16%,transparent);color:#2b6cb0}
.ec-badge.t-done{background:color-mix(in srgb,var(--green) 16%,transparent);color:var(--green)}
[data-theme="night"] .ec-badge.t-wait{color:#f6c768}[data-theme="night"] .ec-badge.t-road{color:#90cdf4}
.ec-steps{display:inline-flex;align-items:center;gap:3px}
.ec-steps i{width:9px;height:4px;border-radius:2px;background:var(--border)}
.ec-steps i.on{background:var(--accent)}
.ec-cust{font-size:.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ec-desc{font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ec-meta{display:flex;flex-wrap:wrap;gap:.15rem .7rem;color:var(--muted);font-size:.78rem}
.ec-meta span{display:inline-flex;align-items:center;gap:.2rem}
.ec-foot{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-top:auto;padding-top:.2rem;flex-wrap:wrap}
.ec-price{color:var(--accent);font-size:1rem}.ec-price small{color:var(--muted);font-weight:500;font-size:.78rem}
.ec-days{display:flex;flex-direction:column;gap:1rem}
.ec-days h3{display:flex;align-items:baseline;justify-content:space-between;gap:.5rem;margin:0 0 .4rem;font-size:.95rem}
.ec-days h3 small{color:var(--muted);font-weight:500;font-size:.8rem}
.ec-day-rows{border:1px solid var(--border);border-radius:12px;background:var(--surface);overflow:hidden}
.ec-day-row{display:grid;grid-template-columns:40px auto 1fr auto auto auto;align-items:center;gap:.6rem;padding:.5rem .7rem;border-bottom:1px solid var(--border);font-size:.86rem}
.ec-day-row:last-child{border-bottom:0}
.ec-mini{width:40px;height:40px;padding:0;border:0;border-radius:8px;overflow:hidden;background:var(--surface2);cursor:zoom-in}
.ec-mini img{width:100%;height:100%;object-fit:cover;display:block}
.ec-day-mid{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--muted)}
.ec-day-mid b{color:var(--text);font-weight:600}
.ec-day-price{color:var(--accent);white-space:nowrap}
.ec-day-row .btn{padding:.25rem .7rem;font-size:.78rem;min-height:0}
@media (max-width:640px){
 .ec-grid{grid-template-columns:1fr}
 .ec-thumb{width:84px;height:84px}
 .ec-day-row{grid-template-columns:36px auto 1fr auto;row-gap:.15rem}
 .ec-day-row .ec-badge{display:none}
 .ec-day-row > :nth-child(n+6){grid-column:2 / -1;justify-self:end}
 .ec-view span{display:none}
}
`
