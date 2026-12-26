'use client'
// EMC: группийн (9-24, 5-24) каргонуудад ачилтын тооцоо — м³ / кг-аар, дэвтэр ба ачааны зурагтай.
// Төлөөгүй / хоцорсон (1 хоног) / төлсөн хяналт, гараар «Төлсөн», өдрийн тооцоо дуусгах баталгаажуулалт
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Plus, Trash2, Pencil, CheckCircle2, ChevronDown, EyeOff, Image as ImageIcon, X, CalendarCheck, FileImage, Download, Share2, Bell, BellOff, ClipboardList } from 'lucide-react'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import { useEmcLive } from '@/app/emc/useLive'
import PhotoPicker, { PHOTO_CSS } from '@/app/emc/PhotoPicker'
import NotifyModal, { unreachable, type ReachCargo } from './NotifyModal'
import type { AttachedImage } from '@/app/admin/assistant/media'

type Cargo = ReachCargo
type Bill = {
  id: number; date: string; volumeM3: string | null; weightKg: string | null; rateM3: number; rateKg: number; amountMnt: number; note: string | null
  ledgerPhotos: string[]; goodsPhotos: string[]; dueAt: string; paidAt: string | null; paidBy: string | null; createdBy: string | null
  status: 'paid' | 'overdue' | 'unpaid'; cargo: Cargo
}
type DayState = { date: string; billedCount: number; missing: Cargo[]; closed: { at: string; by: string | null } | null }

const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
const ubToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
const STATUS = { unpaid: 'Төлөөгүй', overdue: 'Хоцорсон', paid: 'Төлсөн' } as const
const ubDate = (s: string) => new Date(new Date(s).getTime() + 8 * 3600_000).toISOString().slice(0, 10)
const hhmm = (s: string) => new Date(new Date(s).getTime() + 8 * 3600_000).toISOString().slice(11, 16)
const WEEK = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба']
/** 2026-12-16 → «Өчигдөр · 12.16, Лхагва» */
function dayLabel(d: string) {
  const diff = Math.round((Date.parse(ubToday()) - Date.parse(d)) / 86400_000)
  return `${diff === 0 ? 'Өнөөдөр · ' : diff === 1 ? 'Өчигдөр · ' : ''}${d.slice(5).replace('-', '.')}, ${WEEK[new Date(d).getUTCDay()]}`
}
const DATE_KEY = 'emc-bill-date'
const FILTERS: [string, string][] = [['all', 'Бүгд'], ['unpaid', 'Төлөөгүй'], ['overdue', 'Хоцорсон'], ['paid', 'Төлсөн']]

export default function EmcBills() {
  const [editing, setEditing] = useState<Bill | null>(null)
  const [data, setData] = useState<{ bills: Bill[]; cargos: Cargo[]; lastRates: Record<number, { rateM3: number; rateKg: number }>; byCargo: { cargo: Cargo; count: number; unpaid: number; overdue: number; overdueCount: number }[]; totals: { unpaid: number; unpaidCount: number; overdue: number; overdueCount: number } } | null>(null)
  const [filter, setFilter] = useState('all')
  const [cargoFilter, setCargoFilter] = useState<Cargo | null>(null)
  const [showByCargo, setShowByCargo] = useState(false)
  const [day, setDay] = useState<DayState | null>(null)
  const [form, setForm] = useState(false)
  const [closeAsk, setCloseAsk] = useState(false)
  const [report, setReport] = useState(false)
  const [summary, setSummary] = useState(false)
  const [notify, setNotify] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [busy, setBusy] = useState('')

  const load = () => {
    void fetch('/api/emc/admin/bills').then(r => r.json()).then(setData).catch(() => {})
    void fetch('/api/emc/admin/day-close').then(r => r.json()).then(setDay).catch(() => {})
  }
  useEffect(() => { load() }, [])
  useEmcLive('admin', load)

  const bills = useMemo(() => (data?.bills ?? []).filter(b => (filter === 'all' || b.status === filter) && (!cargoFilter || b.cargo.id === cargoFilter.id)), [data, filter, cargoFilter])
  // Төлсөн — төлсөн өдрөөр, бусад нь ачилтын өдрөөр; хамгийн сүүлийнх нь дээрээ
  const days = useMemo(() => {
    const byPaid = filter === 'paid', m = new Map<string, Bill[]>()
    const sorted = [...bills].sort((x, y) => byPaid ? Date.parse(y.paidAt!) - Date.parse(x.paidAt!) || y.id - x.id : y.date.localeCompare(x.date) || y.id - x.id)
    for (const b of sorted) { const k = byPaid ? ubDate(b.paidAt!) : b.date; const l = m.get(k); if (l) l.push(b); else m.set(k, [b]) }
    return [...m].map(([key, list]) => ({ key, bills: list, sum: list.reduce((s, b) => s + b.amountMnt, 0), unpaid: list.filter(b => !b.paidAt).length }))
  }, [bills, filter])
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({})
  const [openBill, setOpenBill] = useState<number | null>(null)
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: data?.bills.length ?? 0, unpaid: 0, overdue: 0, paid: 0 }
    for (const b of data?.bills ?? []) c[b.status]++
    return c
  }, [data])

  async function setPaid(b: Bill, paid: boolean) {
    if (!await confirmAsync(paid ? `${b.cargo.name} · ${mnt(b.amountMnt)} — төлбөр орсон уу? (гараар)` : `${b.cargo.name} — «Төлсөн»-ийг буцаах уу?`)) return
    const r = await fetch(`/api/emc/admin/bills/${b.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paid }) })
    if (r.ok) load(); else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }
  async function remove(b: Bill) {
    if (!await confirmAsync(`${b.cargo.name} · ${b.date} тооцоог устгах уу?`)) return
    const r = await fetch(`/api/emc/admin/bills/${b.id}`, { method: 'DELETE' })
    if (r.ok) load(); else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }
  async function closeDay() {
    setBusy('Хадгалж байна…')
    try {
      const r = await fetch('/api/emc/admin/day-close', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: day?.date }) })
      if (r.ok) { toast.success('Өнөөдрийн тооцоо дууслаа'); setCloseAsk(false); load() } else toast.error('Алдаа')
    } finally { setBusy('') }
  }

  return (
    <main className="container" style={{ maxWidth: 1120, margin: '0 auto', padding: '1.25rem 1rem 4rem' }}>
      <style>{CSS + PHOTO_CSS}</style>
      <div className="eb-head">
        <h1 className="section-title" style={{ margin: 0 }}>Тооцоо</h1>
        <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn-ghost" disabled={!data} onClick={() => setNotify(true)}><Bell size={16} /> Мэдэгдэл</button>
          <button type="button" className="btn-ghost" onClick={() => setSummary(true)}><ClipboardList size={16} /> Нэгтгэл</button>
          <button type="button" className="btn-ghost" onClick={() => setReport(true)}><FileImage size={16} /> Тайлан</button>
          <button type="button" className="btn" onClick={() => setForm(true)}><Plus size={16} /> Тооцоо оруулах</button>
        </span>
      </div>

      {data && (
        <div className="eb-sum">
          <div><small>Төлөөгүй</small><b>{mnt(data.totals.unpaid)}</b><span>{data.totals.unpaidCount} тооцоо</span></div>
          <div className={data.totals.overdueCount ? 'bad' : ''}><small>Хоцорсон</small><b>{mnt(data.totals.overdue)}</b><span>{data.totals.overdueCount} тооцоо</span></div>
        </div>
      )}

      {data && data.byCargo.length > 0 && (
        <div className="eb-bycargo">
          <button type="button" className="eb-bc-toggle" onClick={() => setShowByCargo(v => !v)}>
            Каргоор · {data.byCargo.length} каргод төлөөгүй тооцоо <span>{showByCargo ? '▲' : '▼'}</span>
          </button>
          {showByCargo && (
            <div className="eb-bc-rows">
              {data.byCargo.map(r => (
                <button key={r.cargo.id} type="button" className={cargoFilter?.id === r.cargo.id ? 'on' : ''} onClick={() => { setCargoFilter(r.cargo); setFilter('all') }}>
                  <span className="n"><b>{r.cargo.name}</b>{r.cargo.group && <em>{r.cargo.group}</em>}</span>
                  <span className="c">{r.count} тооцоо</span>
                  <b className="u">{mnt(r.unpaid)}</b>
                  <span className={`o${r.overdue ? ' bad' : ''}`}>{r.overdue ? `хоцорсон ${mnt(r.overdue)}` : '—'}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {day && (
        <div className={`eb-day${day.closed ? ' done' : ''}`}>
          <CalendarCheck size={18} />
          {day.closed
            ? <span>Өнөөдрийн тооцоо дууссан · {day.billedCount} каргод тооцоо гарсан · {when(day.closed.at)}{day.closed.by ? ` · ${day.closed.by}` : ''}</span>
            : <span>Өнөөдөр <b>{day.billedCount}</b> каргод тооцоо гарсан · <b>{day.missing.length}</b> каргод гараагүй</span>}
          <button type="button" className={day.closed ? 'btn-ghost btn-sm' : 'btn btn-sm'} onClick={() => setCloseAsk(true)}>{day.closed ? 'Дахин шалгах' : 'Өдрийн тооцоо дуусгах'}</button>
        </div>
      )}

      {cargoFilter && (
        <div className="eb-cf">Карго: <b>{cargoFilter.name}</b><button type="button" onClick={() => setCargoFilter(null)} aria-label="Шүүлтүүр арилгах"><X size={14} /></button></div>
      )}

      <div className="eb-chips">
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" className={`${filter === k ? 'on' : ''}${k === 'overdue' && counts.overdue ? ' bad' : ''}`} onClick={() => setFilter(k)}>{l}{counts[k] > 0 && <sup>{counts[k]}</sup>}</button>
        ))}
      </div>

      {!data ? <p className="empty">Ачаалж байна…</p> : !bills.length ? <p className="empty">Тооцоо алга</p> : (
        <div className="eb-days">
          {days.map((g, i) => {
            const on = openDays[`${filter}:${g.key}`] ?? (i === 0 || !!cargoFilter)
            return (
              <section key={g.key} className="eb-dg">
                <button type="button" className="eb-dh" aria-expanded={on} onClick={() => setOpenDays(s => ({ ...s, [`${filter}:${g.key}`]: !on }))}>
                  <ChevronDown size={17} className={on ? 'up' : ''} />
                  <span className="dt"><b>{dayLabel(g.key)}</b><small>{g.bills.length} тооцоо{filter === 'all' && g.unpaid > 0 ? <i> · {g.unpaid} төлөөгүй</i> : null}</small></span>
                  <strong>{mnt(g.sum)}</strong>
                </button>
                {on && g.bills.map(b => <BillRow key={b.id} b={b} byPaid={filter === 'paid'} open={openBill === b.id} onToggle={() => setOpenBill(x => x === b.id ? null : b.id)}
                  onPhoto={setPhoto} onPaid={p => void setPaid(b, p)} onEdit={() => setEditing(b)} onRemove={() => void remove(b)} />)}
              </section>
            )
          })}
        </div>
      )}

      {form && data && <BillForm cargos={data.cargos} lastRates={data.lastRates ?? {}} onClose={() => setForm(false)} onSaved={() => { setForm(false); load() }} setBusy={setBusy} />}
      {editing && data && <BillForm cargos={data.cargos} lastRates={data.lastRates ?? {}} initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} setBusy={setBusy} />}

      {closeAsk && day && (
        <div className="eb-modal" role="dialog" aria-modal="true">
          <div className="card">
            <b style={{ fontSize: '1.05rem' }}>Өдрийн тооцоо дуусгах · {day.date.replace(/-/g, '.')}</b>
            <p style={{ margin: 0 }}>{day.billedCount} каргод тооцоо гарсан.</p>
            {day.missing.length > 0 ? (
              <>
                <p style={{ margin: 0 }}>Эдгээр <b>{day.missing.length}</b> каргод өнөөдөр тооцоо <b>үүсээгүй</b> байна. Зөв үү?</p>
                <div className="eb-missing">
                  {['9-24', '5-24'].map(g => {
                    const list = day.missing.filter(c => c.group === g)
                    return list.length ? <div key={g}><small>{g} агуулах</small><p>{list.map(c => c.name).join(' · ')}</p></div> : null
                  })}
                  {day.missing.some(c => c.group !== '9-24' && c.group !== '5-24') && <p>{day.missing.filter(c => c.group !== '9-24' && c.group !== '5-24').map(c => c.name).join(' · ')}</p>}
                </div>
              </>
            ) : <p style={{ margin: 0 }}>Бүх каргод тооцоо гарсан.</p>}
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="btn-ghost" onClick={() => setCloseAsk(false)}>Болих — тооцоо нэмэх</button>
              <button type="button" className="btn" onClick={() => void closeDay()}>Зөв, дуусгах</button>
            </div>
          </div>
        </div>
      )}

      {notify && data && <NotifyModal cargos={data.cargos} debts={Object.fromEntries(data.byCargo.map(r => [r.cargo.id, r]))} onClose={() => setNotify(false)} />}

      {report && <ReportModal cargos={data?.cargos ?? []} onClose={() => setReport(false)} />}
      {summary && <SummaryModal onClose={() => setSummary(false)} />}

      {photo && (
        <div className="eb-modal dark" onClick={() => setPhoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }} />
        </div>
      )}
      {busy && <div className="eb-modal" style={{ color: '#fff', fontWeight: 700, fontSize: '1.1rem' }}>{busy}</div>}
    </main>
  )
}

// Нэг мөр тооцоо; дарахад тэмдэглэл, зураг, засах товчнууд дэлгэгдэнэ
function BillRow({ b, byPaid, open, onToggle, onPhoto, onPaid, onEdit, onRemove }: {
  b: Bill; byPaid: boolean; open: boolean; onToggle: () => void; onPhoto: (u: string) => void; onPaid: (paid: boolean) => void; onEdit: () => void; onRemove: () => void
}) {
  const photos = [...b.ledgerPhotos.map(u => [u, 'Дэвтэр']), ...b.goodsPhotos.map(u => [u, 'Ачаа'])]
  const qty = [b.volumeM3 && `${Number(b.volumeM3)} м³`, b.weightKg && `${Number(b.weightKg)} кг`].filter(Boolean).join(' · ')
  const how = b.paidBy === 'QPay' ? 'QPay' : 'Гараар'
  return (
    <article className={`eb-row s-${b.status}${open ? ' open' : ''}`}>
      <div className="eb-line">
        <button type="button" className="eb-open" aria-expanded={open} onClick={onToggle}>
          <span className="n"><b>{b.cargo.name}</b>{b.cargo.group && <em>{b.cargo.group}</em>}</span>
          <span className="q">{byPaid ? `${b.date.slice(5).replace('-', '.')} ачилт · ` : ''}{qty}{photos.length > 0 && <i><ImageIcon size={12} /> {photos.length}</i>}</span>
          <b className="a">{mnt(b.amountMnt)}</b>
          <span className={`t s-${b.status}`}>{b.paidAt ? <><CheckCircle2 size={13} /> {how} {byPaid ? hhmm(b.paidAt) : ubDate(b.paidAt).slice(5).replace('-', '.')}</> : STATUS[b.status]}</span>
        </button>
        {!b.paidAt && <button type="button" className="btn btn-sm" onClick={() => onPaid(true)}>Төлсөн</button>}
      </div>
      {open && (
        <div className="eb-more">
          <div className="eb-meta">
            <span>{b.date.replace(/-/g, '.')} ачилт</span>
            {b.volumeM3 && <span>{Number(b.volumeM3)} м³{b.rateM3 ? ` × ${mnt(b.rateM3)}` : ''}</span>}
            {b.weightKg && <span>{Number(b.weightKg)} кг{b.rateKg ? ` × ${mnt(b.rateKg)}` : ''}</span>}
            <span>{b.paidAt ? `${b.paidBy ?? how} · ${ubDate(b.paidAt).slice(5).replace('-', '.')} ${hhmm(b.paidAt)}` : `Хугацаа ${ubDate(b.dueAt).slice(5).replace('-', '.')} ${hhmm(b.dueAt)}`}</span>
          </div>
          {b.note && <div className="eb-note">{b.note}</div>}
          {photos.length > 0 && (
            <div className="eb-photos">
              {photos.map(([u, l]) => (
                <button key={u} type="button" onClick={() => onPhoto(u)} aria-label={l}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt={l} loading="lazy" /><i>{l}</i>
                </button>
              ))}
            </div>
          )}
          <div className="eb-act">
            <button type="button" className="btn-ghost btn-sm" onClick={onEdit}><Pencil size={13} /> Засах</button>
            {b.paidAt && b.paidBy !== 'QPay' && <button type="button" className="btn-ghost btn-sm" onClick={() => onPaid(false)}>Төлсөн гэснийг буцаах</button>}
            {!b.paidAt && <button type="button" className="btn-ghost btn-sm" onClick={onRemove}><Trash2 size={13} /> Устгах</button>}
          </div>
        </div>
      )}
    </article>
  )
}

// Нэгтгэл: сонгосон өдрийг хүртэлх ачилтын тооцоо каргоор — нийт, төлсөн, үлдэгдэл; каргон дээр дарахад тооцоо бүрээр задарна
type SumBill = { id: number; date: string; volumeM3: string | null; weightKg: string | null; amountMnt: number; note: string | null; paidAt: string | null; paidBy: string | null; status: Bill['status'] }
type SumRow = { cargoId: number; cargo: Cargo; count: number; total: number; paid: number; unpaid: number; unpaidCount: number; overdue: number; first: string; last: string; bills: SumBill[] }
type SumData = { to: string; totals: { count: number; total: number; paid: number; unpaid: number; unpaidCount: number; overdue: number; cargos: number; debtors: number }; rows: SumRow[] }
const dot = (d: string) => d.slice(5).replace('-', '.')
function SummaryModal({ onClose }: { onClose: () => void }) {
  const [to, setTo] = useState(ubToday())
  const [data, setData] = useState<SumData | null>(null)
  const [failed, setFailed] = useState(false)
  const [onlyDebt, setOnlyDebt] = useState(false)
  const [open, setOpen] = useState<Record<number, boolean>>({})
  useEffect(() => {
    let live = true
    setData(null); setFailed(false)
    fetch(`/api/emc/admin/bills/summary?to=${to}`).then(r => r.ok ? r.json() : Promise.reject(r)).then(d => { if (live) setData(d) }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [to])
  const rows = (data?.rows ?? []).filter(r => !onlyDebt || r.unpaid > 0)
  const allOpen = rows.length > 0 && rows.every(r => open[r.cargoId])
  const t = data?.totals
  // Зураг — дэлгэц дээр харагдаж буйтай ижил (шүүлтүүр, задалсан каргонууд)
  const openIds = rows.filter(r => open[r.cargoId]).map(r => r.cargoId).sort((a, b) => a - b)
  const img = `/api/emc/admin/bills/summary/image?to=${to}${onlyDebt ? '&debt=1' : ''}${openIds.length ? `&open=${allOpen ? 'all' : openIds.join(',')}` : ''}`
  const imgName = `emc-negtgel-${to}.png`
  async function share() {
    try {
      const blob = await fetch(img).then(r => { if (!r.ok) throw new Error(); return r.blob() })
      const file = new File([blob], imgName, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: `Тооцооны нэгтгэл ${to}` })
      else toast.error('Энэ төхөөрөмж шууд хуваалцахыг дэмжихгүй — «Зураг татах» дарна уу')
    } catch { /* хэрэглэгч цуцалсан */ }
  }
  return (
    <div className="eb-modal" role="dialog" aria-modal="true" aria-label="Нэгтгэл">
      <div className="card eb-report">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <b style={{ fontSize: '1.1rem' }}>Нэгтгэл</b>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Хаах"><X size={16} /></button>
        </div>
        <div className="es-ctl">
          <label>Хүртэл<input className="input" type="date" value={to} onChange={e => e.target.value && setTo(e.target.value)} /></label>
          <label className="es-chk"><input type="checkbox" checked={onlyDebt} onChange={e => setOnlyDebt(e.target.checked)} /> Зөвхөн үлдэгдэлтэй</label>
          {rows.length > 0 && <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(allOpen ? {} : Object.fromEntries(rows.map(r => [r.cargoId, true])))}>{allOpen ? 'Бүгдийг хураах' : 'Бүгдийг задлах'}</button>}
        </div>
        {data && t && t.count > 0 && (
          <div className="es-img">
            <a className="btn btn-sm" href={img} download={imgName}><Download size={15} /> Зураг татах</a>
            <button type="button" className="btn-ghost btn-sm" onClick={() => void share()}><Share2 size={15} /> Хуваалцах</button>
            <small>{openIds.length ? `Зурагт ${allOpen ? 'бүх' : openIds.length} каргоны тооцоо задаргаатай гарна` : 'Зурагт нэгтгэл гарна. Задаргаа хэрэгтэй бол каргоо задлаарай'}</small>
          </div>
        )}
        <small className="es-note"><b>{to.replace(/-/g, '.')}</b>-ны өдрийг хүртэлх ачилтын тооцоо · төлсөн, үлдэгдэл нь өнөөдрийн байдлаар</small>
        {failed ? <p className="empty">Ачаалж чадсангүй. Дахин оролдоно уу.</p> : !data || !t ? <p className="empty">Ачаалж байна…</p> : !t.count ? <p className="empty">Энэ өдрийг хүртэл тооцоо алга</p> : (
          <>
            <div className="es-tot">
              <div><small>Нийт тооцоо</small><b>{mnt(t.total)}</b><span>{t.count} тооцоо · {t.cargos} карго</span></div>
              <div><small>Төлсөн</small><b className="g">{mnt(t.paid)}</b><span>{t.count - t.unpaidCount} тооцоо</span></div>
              <div className={t.unpaid ? 'debt' : ''}><small>Үлдэгдэл</small><b>{mnt(t.unpaid)}</b><span>{t.unpaidCount} тооцоо · {t.debtors} карго{t.overdue ? <i> · хоцорсон {mnt(t.overdue)}</i> : null}</span></div>
            </div>
            <div className="es-list">
              <div className="es-hd"><span /><span>Карго</span><span>Тооцоо</span><span>Нийт</span><span>Төлсөн</span><span>Үлдэгдэл</span></div>
              {!rows.length && <p className="empty">Үлдэгдэлтэй карго алга</p>}
              {rows.map(r => {
                const on = !!open[r.cargoId]
                return (
                  <section key={r.cargoId} className={`es-c${on ? ' on' : ''}`}>
                    <button type="button" className="es-r" aria-expanded={on} onClick={() => setOpen(s => ({ ...s, [r.cargoId]: !on }))}>
                      <ChevronDown size={16} className={on ? 'up' : ''} />
                      <span className="n"><b>{r.cargo.name}</b>{r.cargo.group && <em>{r.cargo.group}</em>}<small className="m">{r.count} тооцоо · нийт {mnt(r.total)}{r.paid ? ` · төлсөн ${mnt(r.paid)}` : ''}</small></span>
                      <span className="c">{r.count}</span>
                      <span className="v">{mnt(r.total)}</span>
                      <span className="v g">{r.paid ? mnt(r.paid) : '—'}</span>
                      <b className={`u${r.unpaid ? '' : ' z'}${r.overdue ? ' bad' : ''}`}>{r.unpaid ? mnt(r.unpaid) : <><CheckCircle2 size={13} /> 0</>}</b>
                    </button>
                    {on && (
                      <div className="es-bills">
                        {r.bills.map(b => {
                          const qty = [b.volumeM3 && `${Number(b.volumeM3)} м³`, b.weightKg && `${Number(b.weightKg)} кг`].filter(Boolean).join(' · ')
                          return (
                            <div key={b.id} className={`es-b s-${b.status}`}>
                              <span className="d">{dot(b.date)}</span>
                              <span className="q">{qty || '—'}{b.note && <i> · {b.note}</i>}</span>
                              <b className="a">{mnt(b.amountMnt)}</b>
                              <span className={`t s-${b.status}`}>{b.paidAt ? <><CheckCircle2 size={12} /> {b.paidBy === 'QPay' ? 'QPay' : 'Гараар'} {dot(ubDate(b.paidAt))}</> : STATUS[b.status]}</span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </section>
                )
              })}
              {rows.length > 1 && (
                <div className="es-r es-foot"><span /><span className="n"><b>Нийт</b><small className="m">{rows.reduce((s, r) => s + r.count, 0)} тооцоо · нийт {mnt(rows.reduce((s, r) => s + r.total, 0))}</small></span><span className="c">{rows.reduce((s, r) => s + r.count, 0)}</span><span className="v">{mnt(rows.reduce((s, r) => s + r.total, 0))}</span><span className="v g">{mnt(rows.reduce((s, r) => s + r.paid, 0))}</span><b className="u">{mnt(rows.reduce((s, r) => s + r.unpaid, 0))}</b></div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// Тооцоо оруулах / засах. Карго сонгоход тэр каргод сүүлд хэрэглэсэн үнэ (эсвэл тохиргооны тариф) өөрөө бөглөгдөнө
// Өдрийн тайлан — зураг (PNG): харах, татах, утсан дээр шууд хуваалцах (Messenger, WeChat г.м)
// Тайлангийн зурагт харуулахгүй каргонууд — энэ төхөөрөмжид хадгална (группээс хасахгүй)
const HIDE_KEY = 'emc-report-hide'
function ReportModal({ cargos, onClose }: { cargos: Cargo[]; onClose: () => void }) {
  const [date, setDate] = useState(ubToday())
  const [loading, setLoading] = useState(true)
  const [hide, setHide] = useState<number[]>([])
  const [pick, setPick] = useState(false)
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(HIDE_KEY) || '[]'); if (Array.isArray(v)) setHide(v.filter(Number.isInteger)) } catch {} }, [])
  const toggle = (id: number) => setHide(h => { const n = h.includes(id) ? h.filter(x => x !== id) : [...h, id]; try { localStorage.setItem(HIDE_KEY, JSON.stringify(n)) } catch {}; return n })
  const hidden = cargos.filter(c => hide.includes(c.id))
  const src = `/api/emc/admin/report?date=${date}${hidden.length ? `&hide=${hidden.map(c => c.id).sort((a, b) => a - b).join(',')}` : ''}`
  const name = `emc-tootsoo-${date}.png`
  useEffect(() => { setLoading(true) }, [src])
  async function share() {
    try {
      const blob = await fetch(src).then(r => r.blob())
      const file = new File([blob], name, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: `Ачилтын тооцоо ${date}` })
      else toast.error('Энэ төхөөрөмж шууд хуваалцахыг дэмжихгүй — «Татах» дарна уу')
    } catch { /* хэрэглэгч цуцалсан */ }
  }
  return (
    <div className="eb-modal" role="dialog" aria-modal="true">
      <div className="card eb-report">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <b style={{ fontSize: '1.1rem' }}>Өдрийн тайлан</b>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Хаах"><X size={16} /></button>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <input className="input" type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} style={{ maxWidth: 190 }} />
          <a className="btn btn-sm" href={src} download={name}><Download size={15} /> Татах</a>
          <button type="button" className="btn-ghost btn-sm" onClick={() => void share()}><Share2 size={15} /> Хуваалцах</button>
          <button type="button" className={`btn-ghost btn-sm${pick ? ' on' : ''}`} aria-expanded={pick} onClick={() => setPick(v => !v)}><EyeOff size={15} /> Карго хасах{hidden.length ? ` (${hidden.length})` : ''}</button>
        </div>
        {hidden.length > 0 && !pick && <small style={{ color: 'var(--muted)' }}>Тайланд харуулахгүй: {hidden.map(c => c.name).join(', ')}</small>}
        {pick && (
          <div className="eb-hide">
            <small>Чагтыг нь авсан карго зөвхөн тайлангийн зурагт гарахгүй. Группээс хасагдахгүй, тооцоо нь хэвээр.</small>
            <div>
              {cargos.map(c => (
                <label key={c.id} className={hide.includes(c.id) ? 'off' : ''}>
                  <input type="checkbox" checked={!hide.includes(c.id)} onChange={() => toggle(c.id)} />
                  <span>{c.name}</span>{c.group && <em>{c.group}</em>}
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="eb-report-img">
          {loading && <p className="empty">Тайлан бэлдэж байна…</p>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={src} src={src} alt={`Ачилтын тооцоо ${date}`} onLoad={() => setLoading(false)} onError={() => setLoading(false)} style={{ display: loading ? 'none' : 'block' }} />
        </div>
      </div>
    </div>
  )
}

function BillForm({ cargos, lastRates, initial, onClose, onSaved, setBusy }: {
  cargos: Cargo[]; lastRates: Record<number, { rateM3: number; rateKg: number }>; initial?: Bill
  onClose: () => void; onSaved: () => void; setBusy: (s: string) => void
}) {
  const edit = !!initial
  const paidLock = !!initial?.paidAt
  const [q, setQ] = useState('')
  const [cargoId, setCargoId] = useState<number | null>(initial?.cargo.id ?? null)
  const [date, setDate] = useState(initial?.date ?? ubToday())
  // «Огноог санах»: асаалттай бол дараагийн шинэ тооцоонууд энэ өдрөөр нээгдэнэ (энэ төхөөрөмжид)
  const [keepDate, setKeepDate] = useState(false)
  useEffect(() => {
    if (initial) return
    try { const v = JSON.parse(localStorage.getItem(DATE_KEY) || 'null'); if (v?.date && /^\d{4}-\d{2}-\d{2}$/.test(v.date)) { setDate(v.date); setKeepDate(true) } } catch {}
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const rememberDate = (on: boolean, d = date) => { setKeepDate(on); try { if (on) localStorage.setItem(DATE_KEY, JSON.stringify({ date: d })); else localStorage.removeItem(DATE_KEY) } catch {} }
  const [m3, setM3] = useState(initial?.volumeM3 ? String(Number(initial.volumeM3)) : '')
  const [kg, setKg] = useState(initial?.weightKg ? String(Number(initial.weightKg)) : '')
  const [rateM3, setRateM3] = useState(initial ? String(initial.rateM3 || '') : '')
  const [rateKg, setRateKg] = useState(initial ? String(initial.rateKg || '') : '')
  const [amount, setAmount] = useState(() => {
    if (!initial) return ''
    const calc = Math.round(Number(initial.volumeM3 ?? 0) * initial.rateM3 + Number(initial.weightKg ?? 0) * initial.rateKg)
    return calc === initial.amountMnt ? '' : String(initial.amountMnt)
  })
  const [note, setNote] = useState(initial?.note ?? '')
  // Ctrl+V-ээр буулгасан зураг аль хэсэгт орох — сүүлд дарсан хэсэг, эхэндээ дэвтэр
  const [pasteTo, setPasteTo] = useState<'ledger' | 'goods'>('ledger')
  const [keepLedger, setKeepLedger] = useState<string[]>(initial?.ledgerPhotos ?? [])
  const [keepGoods, setKeepGoods] = useState<string[]>(initial?.goodsPhotos ?? [])
  const [ledger, setLedger] = useState<AttachedImage[]>([])
  const [goods, setGoods] = useState<AttachedImage[]>([])
  const [defaults, setDefaults] = useState<{ rateM3?: number; rateKg?: number }>({})

  useEffect(() => {
    fetch('/api/emc/admin/settings').then(r => r.json()).then(d => setDefaults({ rateM3: d.rateM3 ?? undefined, rateKg: d.rateKg ?? undefined })).catch(() => {})
  }, [])
  // Шинэ тооцоо: карго сонгоход тэр каргын сүүлийн үнэ, байхгүй бол тохиргооны тариф
  useEffect(() => {
    if (edit || !cargoId) return
    const last = lastRates[cargoId]
    setRateM3(String(last?.rateM3 || defaults.rateM3 || ''))
    setRateKg(String(last?.rateKg || defaults.rateKg || ''))
  }, [cargoId, edit, lastRates, defaults])

  const n = (v: string) => Number(v.replace(',', '.')) || 0
  const calc = Math.round(n(m3) * n(rateM3) + n(kg) * n(rateKg))
  const total = amount ? Number(amount.replace(/[^\d]/g, '')) : calc
  const shown = cargos.filter(c => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()))
  const picked = cargos.find(c => c.id === cargoId)
  const remembered = !edit && cargoId && lastRates[cargoId]

  async function save() {
    if (!cargoId) { toast.error('Каргогоо сонгоно уу'); return }
    if (!paidLock && !total) { toast.error('м³ / кг, үнээ оруулна уу'); return }
    setBusy('Хадгалж байна…')
    const img = (a: AttachedImage[]) => a.map(i => ({ mediaType: i.mediaType, data: i.data }))
    const body = { targetCargoId: cargoId, date, volumeM3: m3, weightKg: kg, rateM3: n(rateM3), rateKg: n(rateKg), amountMnt: amount ? total : '', note, ledgerImages: img(ledger), goodsImages: img(goods) }
    try {
      const r = edit
        ? await fetch(`/api/emc/admin/bills/${initial!.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, edit: true, keepLedger, keepGoods }) })
        : await fetch('/api/emc/admin/bills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (r.ok) { toast.success(edit ? 'Засагдлаа' : `${picked?.name} · ${mnt(total)} — ${j.reached ? 'каргод мэдэгдэл очлоо' : 'хадгаллаа. Мэдэгдэл хүрээгүй, утсаар хэлээрэй'}`); onSaved() } else toast.error(j.error || 'Алдаа')
    } catch { toast.error('Холболтын алдаа') } finally { setBusy('') }
  }

  return (
    <div className="eb-modal" role="dialog" aria-modal="true">
      <div className="card eb-form">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <b style={{ fontSize: '1.1rem' }}>{edit ? 'Тооцоо засах' : 'Ачилтын тооцоо'}</b>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Хаах"><X size={16} /></button>
        </div>
        {paidLock && <p className="eb-lock">Төлөгдсөн тооцоо — зөвхөн тайлбар, зургийг засна.</p>}
        {picked ? (
          <div className="eb-picked"><b>{picked.name}</b>{picked.group && <em>{picked.group}</em>}{!paidLock && <button type="button" onClick={() => setCargoId(null)}>Солих</button>}</div>
        ) : (
          <div>
            <input className="input" placeholder="Карго хайх…" value={q} onChange={e => setQ(e.target.value)} autoFocus />
            <div className="eb-cargos">
              {shown.map(c => <button key={c.id} type="button" onClick={() => setCargoId(c.id)}>{c.name}<em>{c.group}</em></button>)}
              {!shown.length && <small style={{ color: 'var(--muted)', padding: '0.5rem' }}>Олдсонгүй</small>}
            </div>
          </div>
        )}
        {!edit && unreachable(picked) && <p className="eb-lock eb-silent"><BellOff size={15} /> Энэ карго мэдэгдлээ асаагаагүй, имэйлгүй. Тооцоо гарсныг утсаар хэлээрэй.</p>}
        <fieldset disabled={paidLock} className="eb-fs">
          <label>Ачилтын өдөр<input className={`input${!edit && date !== ubToday() ? ' eb-notoday' : ''}`} type="date" value={date} onChange={e => { setDate(e.target.value); if (keepDate && e.target.value) rememberDate(true, e.target.value) }} /></label>
          {!edit && (
            <div className="eb-keep">
              <button type="button" role="switch" aria-checked={keepDate} aria-label="Огноог санах" className={`switch${keepDate ? ' on' : ''}`} onClick={() => rememberDate(!keepDate)}><span /></button>
              <span><b>Огноог санах</b><small>{keepDate ? `Дараагийн тооцоонууд ${date.replace(/-/g, '.')}-ны өдрөөр нээгдэнэ` : 'Асаавал дараагийн тооцоонд энэ өдөр хэвээр үлдэнэ'}</small></span>
            </div>
          )}
          {!edit && date !== ubToday() && <p className="eb-lock" style={{ marginTop: '-.2rem' }}>⚠ Өнөөдөр биш — <b>{date.replace(/-/g, '.')}</b>-ны ачилтаар оруулж байна</p>}
          <div className="eb-2">
            <label>Эзлэхүүн (м³)<input className="input" inputMode="decimal" value={m3} onChange={e => setM3(e.target.value)} /></label>
            <label>1 м³ үнэ (₮)<input className="input" inputMode="numeric" value={rateM3} onChange={e => setRateM3(e.target.value)} /></label>
            <label>Жингээр (кг)<input className="input" inputMode="decimal" value={kg} onChange={e => setKg(e.target.value)} placeholder="байхгүй бол хоосон" /></label>
            <label>1 кг үнэ (₮)<input className="input" inputMode="numeric" value={rateKg} onChange={e => setRateKg(e.target.value)} /></label>
          </div>
          {remembered && <small className="eb-hint">Энэ каргод сүүлд хэрэглэсэн үнэ бөглөгдсөн</small>}
          <div className="eb-total">
            <span>Нийт</span><b>{mnt(total)}</b>
            <input className="input" inputMode="numeric" placeholder="Гараар засах" value={amount} onChange={e => setAmount(e.target.value)} />
          </div>
        </fieldset>
        <label>Тайлбар<input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="жш 32 хайрцаг" /></label>
        <PhotoPicker label="Тооцоо хөтөлсөн дэвтрийн зураг" value={ledger} onChange={setLedger} existing={keepLedger} onExisting={setKeepLedger} active={pasteTo === 'ledger'} onActive={() => setPasteTo('ledger')} />
        <PhotoPicker label="Ачааны тоо харагдах зураг" value={goods} onChange={setGoods} existing={keepGoods} onExisting={setKeepGoods} active={pasteTo === 'goods'} onActive={() => setPasteTo('goods')} />
        <button type="button" className="btn" onClick={() => void save()}>{edit ? 'Хадгалах' : 'Хадгалах · каргод илгээх'}</button>
      </div>
    </div>
  )
}

const CSS = `
.eb-head{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap;margin-bottom:.9rem}
.eb-sum{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin-bottom:.8rem}
.eb-sum div{display:flex;flex-direction:column;padding:.7rem .9rem;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.eb-sum small{color:var(--muted);font-size:.78rem}.eb-sum b{font-size:1.3rem;font-variant-numeric:tabular-nums}.eb-sum span{color:var(--muted);font-size:.78rem}
.eb-sum .bad{border-color:var(--danger)}.eb-sum .bad b{color:var(--danger)}
.eb-bycargo{margin-bottom:.8rem;border:1px solid var(--border);border-radius:12px;background:var(--surface);overflow:hidden}
.eb-bc-toggle{width:100%;display:flex;justify-content:space-between;align-items:center;padding:.65rem .9rem;border:0;background:none;color:var(--text);font:inherit;font-weight:700;cursor:pointer}
.eb-bc-toggle span{color:var(--muted);font-size:.8rem}
.eb-bc-rows{display:flex;flex-direction:column;border-top:1px solid var(--border)}
.eb-bc-rows button{display:grid;grid-template-columns:1fr auto auto auto;align-items:center;gap:.8rem;padding:.55rem .9rem;border:0;border-bottom:1px solid var(--border);background:none;color:var(--text);font:inherit;font-size:.88rem;text-align:left;cursor:pointer}
.eb-bc-rows button:last-child{border-bottom:0}.eb-bc-rows button.on{background:var(--surface2)}
.eb-bc-rows .n{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.eb-bc-rows .c{color:var(--muted);font-size:.8rem}
.eb-bc-rows .u{color:var(--accent);font-variant-numeric:tabular-nums}.eb-bc-rows .o{color:var(--muted);font-size:.8rem;min-width:110px;text-align:right}.eb-bc-rows .o.bad{color:var(--danger);font-weight:700}
.eb-cf{display:inline-flex;align-items:center;gap:.4rem;margin-bottom:.6rem;padding:.3rem .4rem .3rem .75rem;border-radius:999px;background:var(--surface2);font-size:.86rem}
.eb-cf button{display:inline-flex;border:0;background:none;color:var(--muted);cursor:pointer}
@media (max-width:640px){.eb-bc-rows button{grid-template-columns:1fr auto;row-gap:.1rem}.eb-bc-rows .c{display:none}.eb-bc-rows .o{grid-column:1/-1;text-align:left;min-width:0}}
.eb-day{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;padding:.6rem .85rem;margin-bottom:.8rem;border:1px dashed var(--accent);border-radius:12px;background:var(--surface);font-size:.88rem}
.eb-day span{flex:1;min-width:180px}.eb-day.done{border-style:solid;border-color:var(--green)}.eb-day.done svg{color:var(--green)}
.eb-chips{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:.35rem;margin-bottom:.9rem}
.eb-chips button{position:relative;padding:.5rem .25rem;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit;font-size:.84rem;font-weight:600;cursor:pointer;white-space:nowrap}
.eb-chips button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.eb-chips sup{position:absolute;top:-7px;right:-4px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--text);color:var(--bg);font-size:.66rem;line-height:18px;font-weight:800}
.eb-chips button.bad sup{background:var(--danger);color:#fff}
.eb-days{display:flex;flex-direction:column;gap:.6rem}
.eb-dg{border:1px solid var(--border);border-radius:12px;background:var(--surface);overflow:hidden}
.eb-dh{width:100%;display:flex;align-items:center;gap:.55rem;padding:.65rem .9rem;border:0;background:none;color:var(--text);font:inherit;text-align:left;cursor:pointer}
.eb-dh[aria-expanded=true]{background:var(--surface2)}
.eb-dh svg{flex-shrink:0;color:var(--muted);transition:transform .15s}.eb-dh svg.up{transform:rotate(180deg)}
.eb-dh .dt{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .6rem}.eb-dh small{color:var(--muted);font-size:.82rem;white-space:nowrap}.eb-dh small i{font-style:normal;color:var(--danger);font-weight:700}
.eb-dh strong{font-variant-numeric:tabular-nums}
.eb-row{border-top:1px solid var(--border)}.eb-row.s-overdue{box-shadow:inset 3px 0 0 var(--danger)}
.eb-line{display:flex;align-items:center;gap:.5rem;padding-right:.9rem}
.eb-open{flex:1;min-width:0;display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1.2fr) 110px 130px;align-items:center;gap:.7rem;padding:.6rem 0 .6rem .9rem;border:0;background:none;color:var(--text);font:inherit;font-size:.9rem;text-align:left;cursor:pointer}
.eb-open .n{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.eb-open .q{color:var(--muted);font-size:.82rem}.eb-open .q i{display:inline-flex;align-items:center;gap:.15rem;margin-left:.5rem;font-style:normal;vertical-align:-1px}
.eb-open .a{text-align:right;color:var(--accent);font-variant-numeric:tabular-nums}
.eb-open .t{display:inline-flex;align-items:center;justify-content:flex-end;gap:.25rem;font-size:.8rem;font-weight:700;white-space:nowrap}
.eb-open .t.s-paid{color:var(--green)}.eb-open .t.s-overdue{color:var(--danger)}.eb-open .t.s-unpaid{color:#975a16}
.eb-line>.btn{flex-shrink:0}
.eb-more{display:flex;flex-direction:column;gap:.5rem;padding:.1rem .9rem .8rem}
@media (max-width:640px){.eb-dh .dt{flex-direction:column}.eb-open{grid-template-columns:minmax(0,1fr) auto;gap:.1rem .6rem}.eb-open .a{grid-column:2;grid-row:1}.eb-open .q{grid-column:1;grid-row:2}.eb-open .t{grid-column:2;grid-row:2;font-size:.75rem}}
.eb-open em,.eb-picked em,.eb-cargos em,.eb-bc-rows em{font-style:normal;font-size:.7rem;font-weight:700;color:var(--muted);margin-left:.4rem;padding:.05rem .4rem;border-radius:6px;background:var(--surface2)}
.eb-meta{display:flex;flex-wrap:wrap;gap:.15rem .8rem;color:var(--muted);font-size:.84rem}
.eb-note{font-size:.88rem}
.eb-photos{display:flex;gap:.35rem;overflow-x:auto}
.eb-photos button{position:relative;flex-shrink:0;width:64px;height:64px;padding:0;border:0;border-radius:8px;overflow:hidden;cursor:zoom-in;background:var(--surface2)}
.eb-photos img{width:100%;height:100%;object-fit:cover;display:block}
.eb-photos i{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.55);color:#fff;font-style:normal;font-size:.62rem;text-align:center}
.eb-act{display:inline-flex;align-items:center;gap:.35rem;flex-wrap:wrap}
.eb-modal{position:fixed;inset:0;z-index:2500;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto}
.eb-modal.dark{background:rgba(0,0,0,.88);align-items:center}
.eb-modal > .card{width:100%;max-width:520px;display:flex;flex-direction:column;gap:.65rem;margin-top:2rem;padding:1rem 1.1rem}
.eb-form label{display:flex;flex-direction:column;gap:.2rem;font-size:.88rem}
.eb-modal > .card.eb-report{max-width:760px}
.eb-keep{display:flex;align-items:center;gap:.65rem;margin-top:-.15rem}.eb-keep span{display:flex;flex-direction:column;font-size:.88rem;line-height:1.3}.eb-keep small{color:var(--muted);font-size:.78rem}
.eb-notoday{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 18%,transparent)}
.eb-hide{display:flex;flex-direction:column;gap:.4rem;padding:.6rem .7rem;border-radius:10px;background:var(--surface2)}.eb-hide small{color:var(--muted)}
.eb-hide>div{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:.15rem .6rem;max-height:240px;overflow-y:auto}
.eb-hide label{display:flex;align-items:center;gap:.45rem;padding:.25rem 0;font-size:.86rem;cursor:pointer}.eb-hide label span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.eb-hide label.off span{color:var(--muted);text-decoration:line-through}.eb-hide em{font-style:normal;font-size:.68rem;font-weight:700;color:var(--muted);padding:.05rem .35rem;border-radius:6px;background:var(--surface)}
.eb-report-img{max-height:70vh;overflow:auto;border:1px solid var(--border);border-radius:10px;background:#fff}
.eb-report-img img{width:100%;height:auto}
.eb-fs{border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:.65rem;min-width:0}
.eb-fs:disabled{opacity:.55}
.eb-lock{margin:0;padding:.5rem .7rem;border-radius:8px;background:var(--surface2);font-size:.85rem}
.eb-hint{color:var(--green);font-size:.78rem;margin-top:-.35rem}
.eb-2{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
.eb-total{display:flex;align-items:center;gap:.6rem;padding:.55rem .7rem;border-radius:10px;background:var(--surface2)}
.eb-total b{font-size:1.25rem;color:var(--accent);flex:1}.eb-total .input{max-width:140px}
.eb-picked{display:flex;align-items:center;gap:.3rem;padding:.55rem .7rem;border:1px solid var(--accent);border-radius:10px}
.eb-picked button{margin-left:auto;border:0;background:none;color:var(--accent);font:inherit;font-weight:600;cursor:pointer}
.eb-cargos{display:flex;flex-direction:column;max-height:220px;overflow-y:auto;margin-top:.35rem;border:1px solid var(--border);border-radius:10px}
.eb-cargos button{display:flex;align-items:center;justify-content:space-between;padding:.55rem .7rem;border:0;border-bottom:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer}
.eb-silent{display:flex;gap:.4rem;align-items:flex-start}.eb-silent svg{flex-shrink:0;margin-top:.1rem}
.eb-form .eb-pick label{flex-direction:row;align-items:center;gap:.55rem;padding:.5rem .7rem;border-bottom:1px solid var(--border);cursor:pointer}
.eb-pick label span{flex:1;min-width:0}.eb-pick label small{color:var(--accent);font-weight:700;white-space:nowrap}.eb-pick svg{color:var(--muted);flex-shrink:0}
.eb-form .eb-check{flex-direction:row;align-items:center;gap:.5rem}
.eb-missing{max-height:260px;overflow-y:auto;padding:.5rem .7rem;border-radius:10px;background:var(--surface2);font-size:.86rem}
.eb-missing small{color:var(--muted);font-weight:700}.eb-missing p{margin:.15rem 0 .5rem}
@media (max-width:640px){.eb-2{grid-template-columns:1fr 1fr}}
.es-ctl{display:flex;align-items:flex-end;gap:.6rem;flex-wrap:wrap}.es-ctl>label:first-child{display:flex;flex-direction:column;gap:.2rem;font-size:.82rem;color:var(--muted)}.es-ctl .input{max-width:190px}
.es-chk{display:inline-flex;align-items:center;gap:.4rem;font-size:.88rem;padding-bottom:.55rem;cursor:pointer}
.es-img{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}.es-img small{color:var(--muted);font-size:.78rem}
.es-note{color:var(--muted);font-size:.8rem;margin-top:-.2rem}.es-note b{color:var(--text)}
.es-tot{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem}
.es-tot div{display:flex;flex-direction:column;padding:.6rem .8rem;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.es-tot small{color:var(--muted);font-size:.76rem}.es-tot b{font-size:1.15rem;font-variant-numeric:tabular-nums}.es-tot b.g{color:var(--green)}.es-tot span{color:var(--muted);font-size:.74rem}.es-tot span i{font-style:normal;color:var(--danger);font-weight:700}
.es-tot .debt{border-color:var(--accent)}.es-tot .debt b{color:var(--accent)}
.es-list{max-height:58vh;overflow-y:auto;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.es-hd,.es-r{display:grid;grid-template-columns:18px minmax(0,1fr) 56px 110px 110px 120px;align-items:center;gap:.6rem;padding:.55rem .8rem}
.es-hd{position:sticky;top:0;z-index:1;background:var(--surface2);color:var(--muted);font-size:.74rem;font-weight:700}.es-hd span:nth-child(n+3){text-align:right}
.es-c{border-top:1px solid var(--border)}.es-c.on{background:var(--surface2)}
.es-r{width:100%;border:0;background:none;color:var(--text);font:inherit;font-size:.88rem;text-align:left;cursor:pointer}
.es-r svg{color:var(--muted);transition:transform .15s}.es-r svg.up{transform:rotate(180deg)}
.es-r .n{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.es-r .n em{font-style:normal;font-size:.7rem;font-weight:700;color:var(--muted);margin-left:.4rem;padding:.05rem .4rem;border-radius:6px;background:var(--surface2);display:inline-block;white-space:nowrap}
.es-r .m{display:none}.es-r .c,.es-r .v,.es-r .u{text-align:right;font-variant-numeric:tabular-nums}.es-r .c{color:var(--muted)}.es-r .v.g{color:var(--green)}
.es-r .u{color:var(--accent)}.es-r .u.bad{color:var(--danger)}.es-r .u.z{display:inline-flex;align-items:center;justify-content:flex-end;gap:.2rem;color:var(--green);font-weight:600}
.es-foot{position:sticky;bottom:0;border-top:2px solid var(--border);background:var(--surface2);cursor:default}
.es-bills{display:flex;flex-direction:column;padding:0 .8rem .5rem 2.4rem}
.es-b{display:grid;grid-template-columns:48px minmax(0,1fr) 110px 120px;align-items:center;gap:.6rem;padding:.35rem 0;border-top:1px dashed var(--border);font-size:.84rem}
.es-b .d{color:var(--muted);font-variant-numeric:tabular-nums}.es-b .q{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted)}.es-b .q i{font-style:normal}
.es-b .a{text-align:right;font-variant-numeric:tabular-nums}.es-b .t{display:inline-flex;align-items:center;justify-content:flex-end;gap:.2rem;font-size:.78rem;font-weight:700;white-space:nowrap}
.es-b .t.s-paid{color:var(--green)}.es-b .t.s-overdue{color:var(--danger)}.es-b .t.s-unpaid{color:#975a16}
@media (max-width:640px){.es-tot{grid-template-columns:1fr 1fr}.es-tot .debt{grid-column:1/-1}.es-hd{display:none}.es-r{grid-template-columns:18px minmax(0,1fr) auto}.es-r .c,.es-r .v{display:none}.es-r .n{white-space:normal}.es-r .m{display:block;color:var(--muted);font-size:.76rem;white-space:normal}.es-bills{padding-left:.8rem}.es-b{grid-template-columns:44px minmax(0,1fr) auto;row-gap:0}.es-b .t{grid-column:3;font-size:.72rem}.es-b .q{grid-column:2;grid-row:2}}
`
