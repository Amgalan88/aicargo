'use client'
import { MessageSquare, Undo2 } from 'lucide-react'
import { Pagination, SortTh, useSort, CopyCell } from '@/app/components/ui'
import { confirmAsync, chooseAsync } from '@/app/components/ConfirmDialog'
import { toast } from 'sonner'
import { useState, useEffect, useCallback } from 'react'
import SkeletonTable from '@/app/components/SkeletonTable'
import Combobox from '@/app/components/Combobox'
import { suggestCustomers } from '@/app/components/customer-suggest'
import { useInitialEnter } from '@/app/components/useInitialEnter'

interface Row {
  id: number
  trackCode: string
  phone: string | null
  adminPrice: number | null
  adminNote: string | null
  updatedAt: string
}

interface DateGroup {
  date: string
  count: number
  value: number
  shipments: Row[]
}

const PAGE_SIZE = 20
const REPORT_PAGE = 10

const todayStr = () => new Date().toLocaleDateString('en-CA')
const daysAgoStr = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA')
}
type ReportPreset = 'half' | 'month' | 'custom' | null

function fmtDate(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
}

// Батч горимт каргод Олгосон хуудас багцын түүхийг ¥ дүнтэй харуулна
export default function HistoryPage() {
  const [batchMode, setBatchMode] = useState<boolean | null>(null)

  useEffect(() => {
    fetch('/api/admin/settings')
      .then(r => r.ok ? r.json() : null)
      .then(d => setBatchMode(!!d?.batchEnabled))
      .catch(() => setBatchMode(false))
  }, [])

  if (batchMode === null) return <p style={{ color: 'var(--muted)', padding: '2rem 5%' }}>Ачааллаж байна...</p>
  if (batchMode) return <BatchHistory />
  return <ClassicHistory />
}

interface HandedBatch {
  id: number; phone: string; price: string; currency: 'MNT' | 'CNY'
  note: string | null; updatedAt: string; createdAt: string
  shipments: { id: number; trackCode: string }[]
}

function BatchHistory() {
  const [batches, setBatches] = useState<HandedBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [expanded, setExpanded] = useState<number | null>(null)

  function load(phone?: string) {
    setLoading(true)
    const params = new URLSearchParams({ status: 'PICKED_UP' })
    if (phone?.trim()) params.set('phone', phone.trim())
    fetch(`/api/batch?${params}`)
      .then(r => r.ok ? r.json() : [])
      .then(d => { setBatches(d); setLoading(false) })
      .catch(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const total = batches.reduce((s, b) => s + Number(b.price), 0)
  const enter = useInitialEnter(batches, b => b.id)


  return (
    <div className="page-wide" style={{ maxWidth: 680 }}>
      <h1 className="section-title">Олгосон багцууд</h1>

      <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1rem', maxWidth: 400 }}>
        <Combobox
          ariaLabel="Утасны дугаараар хайх"
          placeholder="Утасны дугаараар хайх"
          inputMode="numeric"
          value={q}
          onChange={v => setQ(v.replace(/\D/g, '').slice(0, 8))}
          load={suggestCustomers}
          onPick={opt => load(opt.value)}
        />
        <button className="btn" onClick={() => load(q)} disabled={loading} style={{ flexShrink: 0 }}>
          {loading ? '...' : 'Хайх'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
        <span style={{ fontSize: '0.8rem', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 100, padding: '0.2rem 0.75rem', color: 'var(--muted)' }}>
          {batches.length} багц
        </span>
        {total > 0 && (
          <span style={{ fontSize: '0.8rem', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 100, padding: '0.2rem 0.75rem', color: 'var(--accent)', fontWeight: 700 }}>
            Нийт ¥{total.toLocaleString()}
          </span>
        )}
      </div>

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Ачааллаж байна...</p>
      ) : batches.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Олгосон багц байхгүй байна.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {batches.map(b => (
            <div key={b.id} className={`card${enter(b.id, batches.indexOf(b)) ? ' row-enter' : ''}`} style={{ overflow: 'hidden', ...(enter(b.id, batches.indexOf(b)) ? { ['--i' as string]: batches.indexOf(b) } : {}) }}>
              <div
                onClick={() => setExpanded(expanded === b.id ? null : b.id)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '0.7rem 1rem', cursor: 'pointer', gap: '0.5rem', flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '0.88rem' }}>B-{b.id}</strong>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent)' }}>{b.phone}</span>
                  <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{b.shipments.length} ачаа · {fmtDate(b.updatedAt)}</span>
                </div>
                <strong style={{ color: 'var(--accent)', fontSize: '0.95rem' }}>
                  {b.currency === 'CNY' ? `¥${Number(b.price).toLocaleString()}` : `₮${Number(b.price).toLocaleString()}`}
                </strong>
                {b.note && (
                  <div style={{ width: '100%', fontSize: '0.76rem', color: 'var(--muted)' }}><MessageSquare size={13} strokeWidth={2.2} style={{ verticalAlign: '-2px', marginRight: 5, flexShrink: 0 }} />{b.note}</div>
                )}
              </div>
              {expanded === b.id && (
                <div style={{ borderTop: '1px solid var(--border)', padding: '0.6rem 1rem', background: 'var(--bg)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '0.3rem' }}>
                    {b.shipments.map(s => (
                      <div key={s.id} style={{
                        fontSize: '0.78rem', fontFamily: 'monospace',
                        padding: '0.25rem 0.5rem', background: 'var(--surface)',
                        border: '1px solid var(--border)', borderRadius: 6,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>
                        {s.trackCode}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ClassicHistory() {
  const [tab, setTab] = useState<'list' | 'report'>('list')

  // --- List tab ---
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [listLoading, setListLoading] = useState(true)
  const [listPage, setListPage] = useState(1)

  // Баримттай олголт бол баримт цуцлагдаж, хөнгөлөлт/оноо буцаагдана. Олон ачаатай баримт → зөвхөн энэ ачааг
  // баримтаас салгах (баримт бусад ачаатайгаа үлдэнэ, оноо/хөнгөлөлт дахин бодогдоно) эсвэл бүгдийг хамт буцаана.
  async function revert(id: number) {
    if (!await confirmAsync({ title: 'Ирсэн төлөвт буцаах уу?', message: 'Урамшууллын баримттай олголт бол баримт цуцлагдаж, олсон оноо хасагдана, зарцуулсан оноо буцаана.' })) return
    const send = (opts: { wholeReceipt?: boolean; single?: boolean }) => fetch('/api/admin/history', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...opts }) })
    let res = await send({})
    if (res.status === 409) {
      const d = await res.json().catch(() => ({}))
      if (d?.details?.code !== 'RECEIPT_MULTI') { toast.error(d?.error || 'Буцаах боломжгүй'); return }
      const codes: string[] = d.details.trackCodes ?? []
      const choice = await chooseAsync({
        title: `Баримт №${d.details.receiptId} — ${codes.length} ачаатай`,
        message: `Энэ ачаа өөр ${codes.length - 1} ачаатай хамт нэг баримтаар олгогдсон.\n\n` +
          '«Зөвхөн энэ ачааг» — энэ ачаа Ирсэн болж, баримт бусад ачаатайгаа хэвээр үлдэнэ. Оноо, хөнгөлөлтийг энэ ачааг хассанаар дахин бодно.\n' +
          `«Бүгдийг буцаах» — баримт цуцлагдаж, ${codes.length} ачаа бүгд Ирсэн болно.\n\n${codes.join(', ')}`,
        altLabel: 'Зөвхөн энэ ачааг', confirmLabel: 'Бүгдийг буцаах', danger: true,
      })
      if (!choice) return
      res = await send(choice === 'alt' ? { single: true } : { wholeReceipt: true })
      if (res.status === 409 && choice === 'alt') {
        const e = await res.json().catch(() => ({}))
        if (e?.details?.code !== 'RECEIPT_REDEEM') { toast.error(e?.error || 'Буцаах боломжгүй'); return }
        if (!await confirmAsync({ title: 'Баримтыг бүхэлд нь буцаах уу?', message: e.error, confirmLabel: 'Бүгдийг буцаах', danger: true })) return
        res = await send({ wholeReceipt: true })
      }
    }
    if (res.ok) {
      const d = await res.json().catch(() => ({}))
      const ids: number[] = Array.isArray(d?.shipmentIds) && d.shipmentIds.length ? d.shipmentIds : [id]
      setRows(prev => prev.filter(r => !ids.includes(r.id))); setTotal(t => t - ids.length)
      const pts = d?.pointsReversed ? ` · −${d.pointsReversed} оноо` : ''
      toast.success(d?.detached
        ? `${d.trackCodes?.[0] ?? 'Ачаа'} Ирсэн болов · баримт №${d.receiptId}-ээс салгав${pts}`
        : d?.receiptId ? `${ids.length} ачаа Ирсэн болов · баримт №${d.receiptId} цуцлагдлаа` : 'Ирсэн төлөвт буцаалаа')
    } else {
      const d = await res.json().catch(() => ({}))
      toast.error(d?.error || 'Буцаах боломжгүй')
    }
  }

  const loadList = useCallback(async (pg: number, s: string) => {
    setListLoading(true)
    const res = await fetch(`/api/admin/history?q=${encodeURIComponent(s)}&page=${pg}`)
    if (res.ok) { const d = await res.json(); setRows(d.items); setTotal(d.total) }
    setListLoading(false)
  }, [])

  useEffect(() => { loadList(1, '') }, [loadList])

  function handleListSearch(e: React.FormEvent) {
    e.preventDefault(); setListPage(1); setSearch(q); loadList(1, q)
  }
  function goListPage(p: number) { setListPage(p); loadList(p, search) }
  const listTotalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  // --- Report tab ---
  const [rPhone, setRPhone] = useState('')
  const [rPreset, setRPreset] = useState<ReportPreset>(null)
  const [rFromDate, setRFromDate] = useState('')
  const [rToDate, setRToDate] = useState('')
  const [rData, setRData] = useState<{ dates: DateGroup[]; totalCount: number; totalValue: number } | null>(null)
  const [rLoading, setRLoading] = useState(false)
  const [rError, setRError] = useState('')
  const [rExpandedDate, setRExpandedDate] = useState<string | null>(null)
  const [rExpandedPhone, setRExpandedPhone] = useState<string | null>(null)
  const [rPage, setRPage] = useState(1)

  function pickReportPreset(p: 'half' | 'month') {
    setRPreset(p)
    setRFromDate(daysAgoStr(p === 'half' ? 15 : 30))
    setRToDate(todayStr())
  }

  async function loadReport() {
    const ph = rPhone.trim()
    if (!ph && !rFromDate && !rToDate) { setRError('Утас эсвэл хугацаа сонгоно уу'); return }
    setRLoading(true); setRError(''); setRData(null); setRExpandedDate(null); setRExpandedPhone(null); setRPage(1)
    const params = new URLSearchParams()
    if (ph) params.set('phone', ph)
    if (rFromDate) params.set('from', rFromDate)
    if (rToDate) params.set('to', rToDate)
    const res = await fetch(`/api/admin/report?${params}`)
    setRLoading(false)
    if (res.ok) setRData(await res.json())
    else setRError((await res.json().catch(() => ({}))).error || 'Алдаа гарлаа')
  }

  const rDates = rData?.dates ?? []
  const rFiltered = rDates
  const rTotalPages = Math.max(1, Math.ceil(rFiltered.length / REPORT_PAGE))
  const rPaged = rFiltered.slice((rPage - 1) * REPORT_PAGE, rPage * REPORT_PAGE)
  const rFilteredTotal = rFiltered.reduce((s, g) => s + g.value, 0)
  const rFilteredCount = rFiltered.reduce((s, g) => s + g.count, 0)

  const { sorted: sortedRows, sort, toggle: toggleSort } = useSort<Row, 'phone' | 'track' | 'date' | 'price'>(rows, (r, k) =>
    k === 'phone' ? r.phone : k === 'track' ? r.trackCode : k === 'date' ? r.updatedAt : (r.adminPrice == null ? null : Number(r.adminPrice)))
  const enterRow = useInitialEnter(sortedRows, r => r.id)
  return (
    <div className="page-wide">
      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '1.25rem' }}>
        {(['list', 'report'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: '0.4rem 1rem', borderRadius: '100px', fontSize: '0.82rem', fontFamily: 'inherit',
            border: `1px solid ${tab === t ? 'var(--accent)' : 'var(--border)'}`,
            background: tab === t ? 'var(--accent)' : 'var(--surface)',
            color: tab === t ? 'var(--on-accent)' : 'var(--muted)',
            cursor: 'pointer', fontWeight: tab === t ? 700 : 400,
          }}>
            {t === 'list' ? 'Жагсаалт' : 'Тайлан'}
          </button>
        ))}
      </div>

      {/* ── LIST TAB ── */}
      {tab === 'list' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            <h1 className="section-title" style={{ margin: 0 }}>Олгосон ачаа</h1>
            {!listLoading && (
              <span style={{ fontSize: '0.75rem', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '100px', padding: '0.2rem 0.75rem', color: 'var(--muted)' }}>
                Нийт <strong style={{ color: 'var(--text)' }}>{total}</strong> ачаа
              </span>
            )}
          </div>

          <form onSubmit={handleListSearch} style={{ display: 'flex', gap: '0.6rem', marginBottom: '1.25rem', maxWidth: 420 }}>
            <Combobox ariaLabel="Утас эсвэл трак код" placeholder="Утас эсвэл трак код..." value={q} onChange={setQ} load={suggestCustomers}
              onPick={opt => { setListPage(1); setSearch(opt.value); loadList(1, opt.value) }} />
            <button className="btn" type="submit" style={{ flexShrink: 0 }}>Хайх</button>
          </form>

          {listLoading ? <SkeletonTable rows={8} cols={6} /> : rows.length === 0 ? (
            <p className="empty">Олгосон ачаа байхгүй байна.</p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table stack" style={{ minWidth: 640 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 44 }}>#</th>
                      <SortTh label="Утас" k="phone" sort={sort} onSort={toggleSort} />
                      <SortTh label="Трак код" k="track" sort={sort} onSort={toggleSort} />
                      <SortTh label="Олгосон огноо" k="date" sort={sort} onSort={toggleSort} />
                      <SortTh label="Үнэ" k="price" sort={sort} onSort={toggleSort} align="right" />
                      <th>Тайлбар</th>
                      <th style={{ width: 44 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRows.map((r, i) => (
                      <tr key={r.id} className={enterRow(r.id, i) ? 'row-enter' : undefined} style={enterRow(r.id, i) ? { ['--i' as string]: i } : undefined}>
                        <td className="st-hide" style={{ color: 'var(--muted)' }}>{(listPage - 1) * PAGE_SIZE + i + 1}</td>
                        <td data-label="Утас" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.phone ? <CopyCell value={r.phone} /> : '—'}</td>
                        <td className="mono st-title"><CopyCell value={r.trackCode} /></td>
                        <td data-label="Олгосон" style={{ color: 'var(--muted)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{fmtDate(r.updatedAt)}</td>
                        <td data-label="Үнэ" className="num" style={{ color: r.adminPrice ? 'var(--accent)' : 'var(--muted)', fontWeight: 600 }}>
                          {r.adminPrice ? `₮${Number(r.adminPrice).toLocaleString()}` : '—'}
                        </td>
                        <td data-label="Тайлбар" style={{ color: 'var(--muted)' }}>{r.adminNote ?? '—'}</td>
                        <td className="st-action" style={{ padding: '0.3rem 0.5rem' }}>
                          <button className="icon-btn" onClick={() => revert(r.id)} title="Ирсэн төлөвт буцаах" aria-label="Ирсэн төлөвт буцаах" style={{ width: 32, height: 32, color: 'var(--danger)' }}>
                            <Undo2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={listPage} totalPages={listTotalPages} onChange={goListPage} />
            </>
          )}
        </>
      )}

      {/* ── REPORT TAB ── */}
      {tab === 'report' && (
        <>
          <h1 className="section-title">Тайлан</h1>

          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 500, display: 'block', marginBottom: '0.5rem' }}>Хугацаа</label>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
              {([['half', 'Хагас сар (сүүлийн 15 хоног)'], ['month', '1 сар (сүүлийн 30 хоног)']] as const).map(([p, label]) => (
                <button key={p} onClick={() => pickReportPreset(p)} style={{
                  padding: '0.4rem 0.9rem', borderRadius: 100, border: '1px solid',
                  cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 600,
                  borderColor: rPreset === p ? 'var(--accent)' : 'var(--border)',
                  background: rPreset === p ? 'var(--accent)' : 'var(--surface)',
                  color: rPreset === p ? 'var(--on-accent)' : 'var(--muted)',
                }}>{label}</button>
              ))}
              <button onClick={() => setRPreset('custom')} style={{
                padding: '0.4rem 0.9rem', borderRadius: 100, border: '1px solid',
                cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 600,
                borderColor: rPreset === 'custom' ? 'var(--accent)' : 'var(--border)',
                background: rPreset === 'custom' ? 'var(--accent)' : 'var(--surface)',
                color: rPreset === 'custom' ? 'var(--on-accent)' : 'var(--muted)',
              }}>Өөрөө сонгох</button>
            </div>

            {rPreset === 'custom' && (
              <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                <input className="input" type="date" value={rFromDate} max={rToDate || undefined}
                  onChange={e => setRFromDate(e.target.value)} style={{ width: 160 }} />
                <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>—</span>
                <input className="input" type="date" value={rToDate} min={rFromDate || undefined} max={todayStr()}
                  onChange={e => setRToDate(e.target.value)} style={{ width: 160 }} />
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '0.75rem' }}>Утасны дугаар (заавал биш)</label>
                <Combobox ariaLabel="Утасны дугаар" placeholder="99001122" inputMode="numeric" value={rPhone}
                  onChange={v => setRPhone(v.replace(/\D/g, '').slice(0, 8))}
                  load={suggestCustomers}
                  onPick={opt => { setRPhone(opt.value); }} />
              </div>
              <button className="btn" onClick={loadReport} disabled={rLoading} style={{ height: 40 }}>
                {rLoading ? '...' : 'Харах'}
              </button>
            </div>
            {rError && <p className="msg-error" style={{ marginTop: '0.5rem' }}>{rError}</p>}
          </div>

          {rData && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                  <strong style={{ color: 'var(--text)' }}>{rFilteredCount}</strong> ачаа &nbsp;·&nbsp;
                  <strong style={{ color: 'var(--text)' }}>{new Set(rFiltered.flatMap(g => g.shipments.map(s => s.phone ?? '—'))).size}</strong> хэрэглэгч &nbsp;·&nbsp;
                  <strong style={{ color: 'var(--accent)' }}>₮{rFilteredTotal.toLocaleString()}</strong>
                </span>
              </div>

              {rPaged.length === 0 ? (
                <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Тохирох бараа байхгүй байна.</p>
              ) : (rPhone.trim() && (rFromDate || rToDate)) ? (
                // Both phone + date range: flat list, no dropdown
                <div className="card" style={{ overflow: 'hidden' }}>
                  {rPaged.flatMap(g => g.shipments).map((s, si, arr) => (
                    <div key={s.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '0.6rem 1.2rem',
                      borderBottom: si < arr.length - 1 ? '1px solid var(--border)' : 'none',
                      fontSize: '0.83rem', gap: '0.5rem',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{s.trackCode}</span>
                        {s.adminNote && <span style={{ color: 'var(--accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.adminNote}</span>}
                      </div>
                      <span style={{ color: s.adminPrice ? 'var(--accent)' : 'var(--muted)', fontWeight: 600, flexShrink: 0 }}>
                        {s.adminPrice ? `₮${Number(s.adminPrice).toLocaleString()}` : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="card" style={{ overflow: 'hidden' }}>
                  {rPaged.map((g, i) => {
                    // Group shipments by phone
                    const phoneMap = new Map<string, { count: number; value: number; shipments: Row[] }>()
                    for (const s of g.shipments) {
                      const key = s.phone ?? '—'
                      if (!phoneMap.has(key)) phoneMap.set(key, { count: 0, value: 0, shipments: [] })
                      const ph = phoneMap.get(key)!
                      ph.count++; ph.value += s.adminPrice ? Number(s.adminPrice) : 0; ph.shipments.push(s)
                    }
                    const phoneGroups = Array.from(phoneMap.entries())
                    const dateOpen = rExpandedDate === g.date
                    return (
                      <div key={g.date}>
                        {/* Date row */}
                        <div onClick={() => { setRExpandedDate(dateOpen ? null : g.date); setRExpandedPhone(null) }} style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          padding: '0.8rem 1.2rem', cursor: 'pointer',
                          borderBottom: (dateOpen || i < rPaged.length - 1) ? '1px solid var(--border)' : 'none',
                          background: dateOpen ? 'var(--surface2)' : 'var(--surface)',
                          transition: 'background 0.12s', gap: '0.5rem',
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <span style={{ fontSize: '0.65rem', color: 'var(--muted)', transform: dateOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s', display: 'inline-block' }}>▶</span>
                            <strong style={{ fontSize: '0.9rem' }}>{g.date}</strong>
                            <span style={{ fontSize: '0.75rem', color: 'var(--muted)', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '100px', padding: '0.1rem 0.55rem' }}>
                              {g.count} ачаа
                            </span>
                            <span style={{ fontSize: '0.75rem', color: 'var(--muted)', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '100px', padding: '0.1rem 0.55rem' }}>
                              {phoneGroups.length} хэрэглэгч
                            </span>
                          </div>
                          <strong style={{ color: g.value > 0 ? 'var(--accent)' : 'var(--muted)', fontSize: '0.9rem', flexShrink: 0 }}>
                            {g.value > 0 ? `₮${g.value.toLocaleString()}` : '—'}
                          </strong>
                        </div>
                        {/* Phone groups */}
                        {dateOpen && (
                          <div style={{ borderBottom: i < rPaged.length - 1 ? '1px solid var(--border)' : 'none' }}>
                            {phoneGroups.map(([phone, pg], pi) => {
                              const phoneKey = `${g.date}|${phone}`
                              const phoneOpen = rExpandedPhone === phoneKey
                              return (
                                <div key={phone}>
                                  <div onClick={() => setRExpandedPhone(phoneOpen ? null : phoneKey)} style={{
                                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                    padding: '0.6rem 1.2rem 0.6rem 2.8rem', cursor: 'pointer',
                                    borderBottom: (phoneOpen || pi < phoneGroups.length - 1) ? '1px solid var(--border)' : 'none',
                                    background: phoneOpen ? 'var(--bg)' : 'var(--surface)',
                                    gap: '0.5rem',
                                  }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                      <span style={{ fontSize: '0.6rem', color: 'var(--muted)', transform: phoneOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s', display: 'inline-block' }}>▶</span>
                                      <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{phone}</span>
                                      <span style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>{pg.count} ачаа</span>
                                    </div>
                                    <strong style={{ color: pg.value > 0 ? 'var(--accent)' : 'var(--muted)', fontSize: '0.85rem', flexShrink: 0 }}>
                                      {pg.value > 0 ? `₮${pg.value.toLocaleString()}` : '—'}
                                    </strong>
                                  </div>
                                  {phoneOpen && (
                                    <div>
                                      {pg.shipments.map((s, si) => (
                                        <div key={s.id} style={{
                                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                          padding: '0.45rem 1.2rem 0.45rem 4.2rem',
                                          borderBottom: si < pg.shipments.length - 1 ? '1px solid var(--border)' : 'none',
                                          fontSize: '0.82rem', gap: '0.5rem', background: 'var(--bg)',
                                        }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                                            <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{s.trackCode}</span>
                                            {s.adminNote && <span style={{ color: 'var(--accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.adminNote}</span>}
                                          </div>
                                          <span style={{ color: s.adminPrice ? 'var(--accent)' : 'var(--muted)', fontWeight: 600, flexShrink: 0 }}>
                                            {s.adminPrice ? `₮${Number(s.adminPrice).toLocaleString()}` : '—'}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {rTotalPages > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'center', marginTop: '0.75rem' }}>
                  <button onClick={() => { setRPage(p => Math.max(1, p-1)); setRExpandedDate(null); setRExpandedPhone(null) }} disabled={rPage===1} style={pgBtn}>‹</button>
                  <span style={{ fontSize: '0.8rem', color: 'var(--muted)', padding: '0 0.4rem' }}>{rPage} / {rTotalPages}</span>
                  <button onClick={() => { setRPage(p => Math.min(rTotalPages, p+1)); setRExpandedDate(null); setRExpandedPhone(null) }} disabled={rPage===rTotalPages} style={pgBtn}>›</button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

const th: React.CSSProperties = {
  padding: '0.6rem 1rem', textAlign: 'left', fontSize: '0.72rem',
  fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em',
  whiteSpace: 'nowrap',
}
const td: React.CSSProperties = { padding: '0.6rem 1rem', whiteSpace: 'nowrap' }
const pgBtn: React.CSSProperties = {
  padding: '0.3rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border)',
  background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer',
  fontSize: '0.82rem', fontFamily: 'inherit',
}
