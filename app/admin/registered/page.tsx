'use client'
import { useState, useEffect, useRef } from 'react'
import { Search, ClipboardList, Trash2, Plus, X, Check } from 'lucide-react'
import { toast } from 'sonner'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import { looksLikeOrderNumber } from '@/lib/track-code'
import SkeletonTable from '@/app/components/SkeletonTable'
import { PageHeader, Pagination, SortTh, useSort, CopyCell } from '@/app/components/ui'
import Combobox from '@/app/components/Combobox'
import { suggestCustomers } from '@/app/components/customer-suggest'
import { useInitialEnter } from '@/app/components/useInitialEnter'

interface Row {
  id: number
  trackCode: string
  description: string | null
  createdAt: string
  phone: string | null
  user: { name: string; phone: string } | null
}

// Аккаунтгүй (утсаар бүртгэсэн) ачаанд утас Shipment.phone-д байдаг
const phoneOf = (r: Row) => r.phone ?? r.user?.phone ?? null

type SortKey = 'track' | 'name' | 'phone' | 'date'

const PAGE_SIZE = 20

// «Нэмэх»: админ өөрийн ачаагаа (эсвэл утсаар хандсан харилцагчийнхыг) бүртгэнэ. Дугаар хадгалагдаж, дараагийн кодыг шууд оруулна
function AddShipment({ myPhone, onClose }: { myPhone: string; onClose: (added: number) => void }) {
  const [phone, setPhone] = useState(myPhone)
  const [code, setCode] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ code: string; who: string }[]>([])
  const codeRef = useRef<HTMLInputElement>(null)
  const mine = !!myPhone && phone.replace(/\D/g, '') === myPhone
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setErr(''); setBusy(true)
    const res = await fetch('/api/admin/registered', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, trackCode: code, description: note }) }).catch(() => null)
    const d = await res?.json().catch(() => ({})) ?? {}
    setBusy(false)
    if (!res?.ok) { setErr(d.error || 'Алдаа гарлаа. Дахин оролдоно уу'); return }
    const who = d.owner ? (d.owner.mine ? 'өөрийн' : d.owner.name) : 'бүртгэлгүй дугаар'
    setDone(x => [{ code: d.trackCode, who: `${who} · ${phone}` }, ...x])
    toast.success(`${d.trackCode} бүртгэгдлээ`)
    setCode(''); setNote('')
    codeRef.current?.focus()
  }
  return (
    <div className="lp-modal-bg" role="dialog" aria-modal="true" aria-label="Ачаа нэмэх" onClick={e => { if (e.target === e.currentTarget) onClose(done.length) }}>
      <form className="lp-modal" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxWidth: 440 }}>
        <button type="button" className="btn-ghost btn-sm lp-modal-x" onClick={() => onClose(done.length)} aria-label="Хаах"><X size={16} /></button>
        <h3><Plus size={18} /> Ачаа нэмэх</h3>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.88rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>Утасны дугаар
            {myPhone && !mine && <button type="button" className="btn-ghost btn-sm" style={{ padding: '0.1rem 0.5rem', fontSize: '0.78rem' }} onClick={() => setPhone(myPhone)}>Өөрийн дугаар</button>}
          </span>
          <input className="input" inputMode="numeric" value={phone} onChange={e => setPhone(e.target.value)} placeholder="99112233" required />
          <small style={{ color: 'var(--muted)' }}>{mine ? 'Таны өөрийн дугаар — ачаа таны нэр дээр бүртгэгдэнэ' : 'Харилцагчийн дугаар — түүний «Миний ачаа»-нд харагдана'}</small>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.88rem' }}>Трак код
          <input ref={codeRef} className="input mono" value={code} onChange={e => setCode(e.target.value)} placeholder="жш: YT2580126073683" autoFocus required />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.88rem' }}>Тайлбар
          <input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="жш: гутал 2ш" maxLength={200} />
        </label>
        {err && <div className="msg-error" role="alert" style={{ margin: 0 }}>{err}</div>}
        <button className="btn" type="submit" disabled={busy || !code.trim() || !phone.trim()}><Plus size={16} />{busy ? 'Бүртгэж байна…' : 'Бүртгэх'}</button>
        {done.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', fontSize: '0.84rem' }}>
            <b>Бүртгэгдсэн ({done.length})</b>
            {done.map((x, i) => <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--muted)' }}><Check size={14} style={{ color: 'var(--green)' }} /><span className="mono" style={{ color: 'var(--text)' }}>{x.code}</span> · {x.who}</span>)}
          </div>
        )}
      </form>
    </div>
  )
}

function fmtDate(iso: string) {
  const d = new Date(iso)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${y}.${m}.${day} ${h}:${min}`
}

export default function RegisteredPage() {
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  // Устгахаар сонгосон ачаа (зөвхөн энэ хуудсан дээрх)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [deleting, setDeleting] = useState(false)
  const [adding, setAdding] = useState(false)
  const [myPhone, setMyPhone] = useState('')

  async function load(pg: number, s: string) {
    setLoading(true)
    const res = await fetch(`/api/admin/registered?q=${encodeURIComponent(s)}&page=${pg}`)
    if (res.ok) {
      const data = await res.json()
      setRows(data.items)
      setTotal(data.total)
      if (data.myPhone) setMyPhone(data.myPhone)
      setPicked(new Set())
    }
    setLoading(false)
  }

  useEffect(() => { load(1, '') }, [])

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    setPage(1)
    setSearch(q)
    load(1, q)
  }

  function goPage(p: number) {
    setPage(p)
    load(p, search)
  }

  function togglePick(id: number) {
    setPicked(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }
  const allPicked = rows.length > 0 && rows.every(r => picked.has(r.id))
  function togglePickAll() { setPicked(allPicked ? new Set() : new Set(rows.map(r => r.id))) }

  async function deletePicked() {
    const list = rows.filter(r => picked.has(r.id))
    if (!list.length) return
    const ex = list.slice(0, 5).map(r => `${r.trackCode}${phoneOf(r) ? ' · ' + phoneOf(r) : ''}`).join('\n')
    if (!await confirmAsync(`${list.length} бүртгүүлсэн ачааг устгах уу?\n\n${ex}${list.length > 5 ? '\n...' : ''}\n\nХэрэглэгчийн жагсаалтаас алга болно. Устгалын түүх, аудитад бичигдэнэ.`)) return
    setDeleting(true)
    const res = await fetch('/api/admin/registered', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: list.map(r => r.id) }),
    }).catch(() => null)
    setDeleting(false)
    if (!res?.ok) { toast.error('Устгахад алдаа гарлаа'); return }
    const d = await res.json()
    toast.success(`${d.count} ачаа устгагдлаа`)
    load(page, search)
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const { sorted, sort, toggle } = useSort<Row, SortKey>(rows, (r, k) =>
    k === 'track' ? r.trackCode : k === 'name' ? r.user?.name : k === 'phone' ? phoneOf(r) : r.createdAt)
  const enter = useInitialEnter(sorted, r => r.id)

  return (
    <div className="page-wide">
      <PageHeader
        title="Бүртгүүлсэн ачаа"
        count={loading ? undefined : total}
        countLabel="ачаа"
        sub="Хэрэглэгчид өөрсдөө бүртгүүлсэн, Эрээнд хараахан ирээгүй ачаа"
      />

      <form onSubmit={handleSearch} style={{ display: 'flex', gap: '0.6rem', marginBottom: '1.25rem', maxWidth: 540 }}>
        <Combobox ariaLabel="Утас, нэр эсвэл трак код" placeholder="Утас, нэр эсвэл трак код..." value={q} onChange={setQ} load={suggestCustomers}
          onPick={opt => { setPage(1); setSearch(opt.value); load(1, opt.value) }} />
        <style>{`@media (max-width:520px){.reg-bt span{display:none}}`}</style>
        <button className="btn reg-bt" type="submit" aria-label="Хайх" style={{ flexShrink: 0 }}><Search size={16} /><span>Хайх</span></button>
        <button className="btn btn-ghost reg-bt" type="button" aria-label="Ачаа нэмэх" title="Ачаа нэмэх" style={{ flexShrink: 0 }} onClick={() => setAdding(true)}><Plus size={16} /><span>Нэмэх</span></button>
      </form>

      {adding && <AddShipment myPhone={myPhone} onClose={n => { setAdding(false); if (n) { setPage(1); load(1, search) } }} />}

      {loading ? (
        <SkeletonTable rows={8} cols={5} />
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon"><ClipboardList size={26} /></div>
          <h3>{search ? `"${search}" олдсонгүй` : 'Бүртгүүлсэн ачаа байхгүй'}</h3>
          <p>{search ? 'Өөр утас, нэр эсвэл трак кодоор хайж үзнэ үү.' : 'Хэрэглэгчид ачаагаа бүртгүүлэхэд энд харагдана.'}</p>
        </div>
      ) : (
        <>
          {picked.size > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{picked.size} сонгосон</span>
              <button type="button" className="btn btn-sm" onClick={deletePicked} disabled={deleting}
                style={{ background: 'var(--danger)', borderColor: 'var(--danger)', color: '#fff' }}>
                <Trash2 size={14} /> {deleting ? 'Устгаж байна…' : 'Устгах'}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set())}>Болих</button>
            </div>
          )}
          <div className="table-wrap">
            <table className="data-table stack" style={{ minWidth: 620 }}>
              <thead>
                <tr>
                  <th style={{ width: 40 }}>
                    <input type="checkbox" aria-label="Энэ хуудсыг бүгдийг сонгох" checked={allPicked} onChange={togglePickAll}
                      style={{ width: 16, height: 16, accentColor: 'var(--accent)', cursor: 'pointer' }} />
                  </th>
                  <th style={{ width: 44 }}>#</th>
                  <SortTh label="Трак код" k="track" sort={sort} onSort={toggle} />
                  <SortTh label="Хэрэглэгч" k="name" sort={sort} onSort={toggle} />
                  <SortTh label="Утас" k="phone" sort={sort} onSort={toggle} />
                  <th>Тайлбар</th>
                  <SortTh label="Бүртгүүлсэн" k="date" sort={sort} onSort={toggle} />
                </tr>
              </thead>
              <tbody>
                {sorted.map((r, i) => (
                  <tr key={r.id} className={enter(r.id, i) ? 'row-enter' : undefined} style={enter(r.id, i) ? { ['--i' as string]: i } : undefined}>
                    <td className="st-hide">
                      <input type="checkbox" aria-label={`${r.trackCode} сонгох`} checked={picked.has(r.id)} onChange={() => togglePick(r.id)}
                        style={{ width: 16, height: 16, accentColor: 'var(--accent)', cursor: 'pointer' }} />
                    </td>
                    <td className="st-hide" style={{ color: 'var(--muted)' }}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                    <td className="mono st-title">
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                        {/* Утсан дээр (stack) хүснэгтийн эхний багана нуугддаг тул сонгох нүд энд ч бий */}
                        <input type="checkbox" className="st-show" aria-label={`${r.trackCode} сонгох`} checked={picked.has(r.id)} onChange={() => togglePick(r.id)}
                          style={{ width: 16, height: 16, accentColor: 'var(--accent)' }} />
                        <CopyCell value={r.trackCode} />
                      </label>
                      {looksLikeOrderNumber(r.trackCode.replace(/^\D+/, '')) && (
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--orange, #b45309)', fontFamily: 'var(--font-sans, inherit)' }}>⚠ Захиалгын дугаар — трак код биш</span>
                      )}
                    </td>
                    <td data-label="Хэрэглэгч" style={{ fontWeight: 600 }}>{r.user?.name ?? '—'}</td>
                    <td data-label="Утас" style={{ whiteSpace: 'nowrap' }}>{phoneOf(r) ? <CopyCell value={phoneOf(r)!} /> : '—'}</td>
                    <td data-label="Тайлбар" style={{ color: 'var(--muted)' }}>{r.description ?? '—'}</td>
                    <td data-label="Бүртгүүлсэн" style={{ color: 'var(--muted)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{fmtDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} onChange={goPage} />
        </>
      )}
    </div>
  )
}
