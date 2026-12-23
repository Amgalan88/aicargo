'use client'
import { CircleHelp } from 'lucide-react'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import { toast } from 'sonner'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import * as XLSX from 'xlsx'
import { parsePhone } from '@/lib/phone'
import StaleEreen from './StaleEreen'
import { ResultRow, type ResultShipment } from './ShipmentResults'
import { cleanTrackCode, isTrackCode, parseTrackCode } from '@/lib/track-code'
import OwnerChangesNote, { type OwnerChange } from '../OwnerChangesNote'
import { ereenPlace } from '@/lib/ereen-place'

interface Row { trackCode: string; phone?: string }
type SearchResult = ResultShipment
const PAGE_SIZE = 20
const COLS = 2
const ROWS = PAGE_SIZE / COLS  // 10 rows

function getStatusLabel(arrivedLabel?: string | null, ereemLabel?: string | null): Record<string, string> {
  return {
    EREEN_ARRIVED: ereemLabel || 'Эрээнд ирсэн',
    ARRIVED: arrivedLabel || 'Ирсэн',
    PICKED_UP: 'Авсан',
    REGISTERED: 'Бүртгүүлсэн',
  }
}

// Улаанбаатарын өнөөдөр / N хоногийн өмнөх огноо (YYYY-MM-DD) — date input-ийн min/max
const ubDate = (ms: number) => new Date(ms + 8 * 3600_000).toISOString().slice(0, 10)
const todayUB = () => ubDate(Date.now())
const daysAgoUB = (n: number) => ubDate(Date.now() - n * 86400_000)

export default function ImportPage() {
  const router = useRouter()

  // Батч горимт каргод энэ хуудас хэрэглэгддэггүй — УБ руу ачигдсан руу үсэргэнэ
  useEffect(() => {
    fetch('/api/admin/settings')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.batchEnabled) router.replace('/admin/batches') })
      .catch(() => {})
  }, [router])

  const inputRef = useRef<HTMLInputElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [input, setInput] = useState('')
  const [phoneInput, setPhoneInput] = useState('')
  const [mode, setMode] = useState<'track' | 'track+phone'>('track')
  const [xlsxMsg, setXlsxMsg] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [page, setPage] = useState(1)
  const [saving, setSaving] = useState(false)
  // Эрээнд ирсэн огноо ('' = өнөөдөр)
  // Анхны сонголт = өнөөдөр (UB). Хадгалахын өмнө админ огноог баталгаажуулна (чимээгүй хадгалахгүй)
  const [ereenDate, setEreenDate] = useState(() => todayUB())
  const [pickDate, setPickDate] = useState(false)
  const [done, setDone] = useState<number | null>(null)
  const [duplicates, setDuplicates] = useState<string[]>([])
  const [alreadyArrived, setAlreadyArrived] = useState<{ list: string[]; count: number }>({ list: [], count: 0 })
  const [ownerChanges, setOwnerChanges] = useState<{ list: OwnerChange[]; count: number }>({ list: [], count: 0 })
  const [error, setError] = useState('')
  const [lastAdded, setLastAdded] = useState('')

  const [searchQ, setSearchQ] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null)
  const [searchTotal, setSearchTotal] = useState(0)
  const [searchPage, setSearchPage] = useState(1)
  const [searching, setSearching] = useState(false)
  // Хайлт хийсэн үг (хоосон бол Эрээний жагсаалтын горим) ба жагсаалтыг дэлгэх эсэх
  const [activeQ, setActiveQ] = useState('')
  const [listOpen, setListOpen] = useState(false)
  const [arrivedLabel, setArrivedLabel] = useState<string | null>(null)
  const [ereemLabel, setEreemLabel] = useState<string | null>(null)
  const STATUS_LABEL = getStatusLabel(arrivedLabel, ereemLabel)
  const [deleteModal, setDeleteModal] = useState(false)
  const [deleteInput, setDeleteInput] = useState('')
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteMsg, setDeleteMsg] = useState('')

  useEffect(() => {
    inputRef.current?.focus()
    loadList('', 1)
    fetch('/api/admin/settings').then(r => r.json()).then(d => { setArrivedLabel(d.arrivedLabel ?? null); setEreemLabel(d.ereemLabel ?? null) }).catch(() => {})
  }, [])

  async function loadList(q: string, pg: number) {
    setSearching(true)
    const res = await fetch(`/api/admin/ereen/recent?q=${encodeURIComponent(q)}&page=${pg}`)
    setSearching(false)
    if (res.ok) {
      const data = await res.json()
      setSearchResults(data.items)
      setSearchTotal(data.total)
      setSearchPage(data.page)
    }
  }

  async function search(e: React.FormEvent) {
    e.preventDefault()
    const q = searchQ.trim()
    setActiveQ(q)
    loadList(q, 1)
  }

  function clearSearch() {
    setSearchQ('')
    setActiveQ('')
    loadList('', 1)
  }

  function handleExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(ev.target?.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const data: string[][] = XLSX.utils.sheet_to_json(ws, { header: 1 })
        const rawParsedAll = data
          .map(row => {
            const col1 = String(row[1] ?? '').trim()
            const parsedPhone = parsePhone(col1)
            return {
              raw: String(row[0] ?? '').trim(),
              trackCode: parseTrackCode(row[0]) ?? cleanTrackCode(row[0]),
              phoneRaw: col1,
              phone: parsedPhone ?? undefined,
            }
          })
          .filter(r => r.raw)
        // Трак код биш мөр (гарчиг, тайлбар, барааны нэр) — алгасахаас өмнө админд харуулна
        const notCodes = rawParsedAll.filter(r => !isTrackCode(r.trackCode))
        const validRows = rawParsedAll.filter(r => isTrackCode(r.trackCode))
        if (validRows.length === 0) { setXlsxMsg(`Трак код олдсонгүй${notCodes.length ? ` — эхний баганад: "${notCodes[0].raw.slice(0, 30)}"…` : ''}`); return }
        if (notCodes.length > 0) {
          const ex = notCodes.slice(0, 5).map(r => `"${r.raw.slice(0, 40)}"`).join('\n')
          const proceed = await confirmAsync(`⚠ ${notCodes.length} мөр трак код биш тул алгасна:\n\n${ex}${notCodes.length > 5 ? '\n...' : ''}\n\nҮлдсэн ${validRows.length} трак кодыг оруулах уу?`)
          if (!proceed) return
        }

        // B баганад 8 оронтой тоо биш утга (жш нэр) орсон бол баганын дараалал буруу байж магадгүй —
        // ийм утас чимээгүй хаягдчихдаггүй, харин админд анхааруулна
        const badPhoneRows = validRows.filter(r => r.phoneRaw && !r.phone)
        if (badPhoneRows.length > 0) {
          const examples = badPhoneRows.slice(0, 5).map(r => `${r.trackCode} → "${r.phoneRaw}"`).join('\n')
          const proceed = await confirmAsync(
            `⚠ ${badPhoneRows.length} мөрөнд утасны багана (B) 8 оронтой тоо биш байна — багана дараалал буруу байж магадгүй:\n\n${examples}${badPhoneRows.length > 5 ? '\n...' : ''}\n\nЭдгээр мөрүүд утасгүйгээр (зөвхөн трак кодоор) орно. Үргэлжлүүлэх үү?`
          )
          if (!proceed) return
        }

        const rawParsed = validRows.map(({ trackCode, phone }) => ({ trackCode, phone }))

        // Detect within-file duplicates
        const seenInFile = new Set<string>()
        const inFileDupes: string[] = []
        const parsed = rawParsed.filter(r => {
          if (seenInFile.has(r.trackCode)) { inFileDupes.push(r.trackCode); return false }
          seenInFile.add(r.trackCode)
          return true
        })
        if (inFileDupes.length > 0) {
          setXlsxMsg(`⛔ Файл дотор давхардсан трак код байна: ${inFileDupes.join(', ')}`)
          return
        }

        // Check DB for already-EREEN_ARRIVED codes
        const codes = parsed.map(r => r.trackCode)
        let dbDupes: string[] = []
        try {
          const res = await fetch(`/api/admin/bulk-import?codes=${encodeURIComponent(codes.join(','))}`)
          if (res.ok) dbDupes = (await res.json()).duplicates ?? []
        } catch {}

        if (dbDupes.length > 0) {
          setXlsxMsg(`⛔ Аль хэдийн Эрээнд байна: ${dbDupes.join(', ')}`)
          return
        }

        setRows(prev => {
          const existing = new Set(prev.map(r => r.trackCode))
          const newRows = parsed.filter(r => !existing.has(r.trackCode))
          const skipped = parsed.length - newRows.length
          const next = [...prev, ...newRows]
          setPage(Math.ceil(next.length / PAGE_SIZE))
          setXlsxMsg(`✓ ${newRows.length} трак код нэмэгдлээ${skipped > 0 ? ` — ${skipped} давхардсан тул алгасав` : ''}`)
          return next
        })
      } catch { setXlsxMsg('Файл уншихад алдаа гарлаа') }
    }
    reader.readAsArrayBuffer(file)
    e.target.value = ''
  }

  const MIN_LEN = 4

  async function lookupPhone(trackCode: string) {
    if (!trackCode || trackCode.length < MIN_LEN) return
    try {
      const res = await fetch(`/api/admin/ereen/recent?q=${encodeURIComponent(trackCode)}`)
      if (!res.ok) return
      const data = await res.json()
      const match = data.items?.find((s: any) =>
        s.trackCode === trackCode.toUpperCase()
      )
      if (match) {
        const phone = match.user?.phone || match.phone || ''
        if (phone) setPhoneInput(phone)
      }
    } catch {}
  }

  async function addRow() {
    const code = parseTrackCode(input) ?? cleanTrackCode(input)
    if (!code) return
    if (!isTrackCode(code)) {
      setLastAdded(`⚠ Трак код биш байна: "${input.trim().slice(0, 30)}" — латин үсэг, тоогоор 6+ тэмдэгт`)
      return
    }
    if (rows.some(r => r.trackCode === code)) {
      setInput('')
      setPhoneInput('')
      setLastAdded(`⚠ ${code} аль хэдийн нэмэгдсэн`)
      return
    }
    const ph = mode === 'track+phone' ? phoneInput.trim() : undefined
    if (ph && !/^\d{8}$/.test(ph)) {
      setLastAdded(`⚠ Утасны дугаар 8 оронтой тоо байх ёстой: "${ph}"`)
      return
    }
    // DB check
    try {
      const res = await fetch(`/api/admin/bulk-import?codes=${encodeURIComponent(code)}`)
      if (res.ok) {
        const { duplicates } = await res.json()
        if (duplicates?.includes(code)) {
          setLastAdded(`⛔ ${code} аль хэдийн Эрээнд байна`)
          return
        }
      }
    } catch {}
    setRows(prev => {
      const next = [...prev, { trackCode: code, phone: ph || undefined }]
      setPage(Math.ceil(next.length / PAGE_SIZE))
      return next
    })
    setLastAdded(ph ? `${code} — ${ph}` : code)
    setInput('')
    setPhoneInput('')
    setDone(null)
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  function removeRow(idx: number) {
    setRows(prev => {
      const next = prev.filter((_, i) => i !== idx)
      const maxPage = Math.max(1, Math.ceil(next.length / PAGE_SIZE))
      setPage(p => Math.min(p, maxPage))
      return next
    })
  }

  async function save() {
    if (rows.length === 0) return
    // Эрээнд ирсэн огноо заавал — өнөөдрөөр чимээгүй хадгалахгүй (хадгалсны дараа буруу огноо засагдахгүй асуудал)
    if (!ereenDate) { setError('Эрээнд ирсэн огноог сонгоно уу'); return }
    // Өнөөдөр урьдчилан сонгогдсон тул огноог заавал баталгаажуулна — буруу огноогоор чимээгүй хадгалахаас сэргийлнэ
    const rel = ereenDate === todayUB() ? 'Өнөөдөр' : ereenDate === daysAgoUB(1) ? 'Өчигдөр'
      : `${Math.round((Date.parse(todayUB()) - Date.parse(ereenDate)) / 86400_000)} хоногийн өмнө`
    if (!await confirmAsync({
      title: `${rows.length} ачаа «Эрээнд ирсэн» болгох уу?`,
      message: `Огноо: ${ereenDate.replace(/-/g, '.')} (${rel})\nОгноо буруу бол «Болих» дараад өөрчилнө үү.`,
      confirmLabel: 'Огноо зөв — хадгалах', danger: false,
    })) return
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/admin/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: rows.map(r => ({ trackCode: r.trackCode, status: 'EREEN_ARRIVED', phone: r.phone })),
          ereenDate,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Алдаа гарлаа'); return }
      setDone(data.count)
      setEreenDate(todayUB()); setPickDate(false)
      setDuplicates(data.duplicates ?? [])
      setAlreadyArrived({ list: data.alreadyArrived ?? [], count: data.alreadyArrivedCount ?? 0 })
      setOwnerChanges({ list: data.ownerChanges ?? [], count: data.ownerChangeCount ?? 0 })
      setRows([])
      setLastAdded('')
      setPage(1)
    } catch {
      setError('Холболтын алдаа гарлаа')
    } finally {
      setSaving(false)
      inputRef.current?.focus()
    }
  }

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  async function deleteAll() {
    setDeleteLoading(true)
    const res = await fetch('/api/admin/ereen', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: deleteInput }),
    })
    setDeleteLoading(false)
    if (res.ok) {
      const d = await res.json()
      setDeleteMsg(`✓ ${d.count} бараа устгагдлаа`)
      setDeleteModal(false)
      setDeleteInput('')
      loadList('', 1)
    } else {
      setDeleteMsg('Алдаа гарлаа')
    }
  }

  // Хайлтын / жагсаалтын үр дүн (хоёр горимд хоёуланд)
  function renderResults() {
    return (
      <>
          {searchResults !== null && (
            searchResults.length === 0
              ? <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Олдсонгүй.</p>
              : <>
                  <div className="card" style={{ overflow: 'hidden', marginBottom: '0.75rem' }}>
                    {searchResults.map(s => (
                      <ResultRow
                        key={s.id}
                        s={s}
                        label={STATUS_LABEL[s.status] ?? s.status}
                        // Утсаар хайсан бол бүх мөрөнд ижил утас — давтаж харуулахгүй
                        showContact={!(activeQ && /^\+?\d{6,}$/.test(activeQ))}
                        onDelete={s.status === 'EREEN_ARRIVED' ? async () => {
                          if (!await confirmAsync(`"${s.trackCode}" устгах уу?`)) return
                          const res = await fetch('/api/admin/ereen/recent', {
                            method: 'DELETE',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: s.id }),
                          })
                          if (res.ok) loadList(activeQ, searchPage)
                          else toast.error((await res.json().catch(() => ({}))).error || 'Устгаж чадсангүй')
                        } : undefined}
                      />
                    ))}
                  </div>
                  {searchTotal > 20 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', justifyContent: 'center' }}>
                      <button onClick={() => loadList(activeQ, searchPage - 1)} disabled={searchPage <= 1} style={{
                        height: 30, padding: '0 0.65rem', borderRadius: '8px', border: '1px solid var(--border)',
                        background: 'var(--surface)', cursor: searchPage <= 1 ? 'not-allowed' : 'pointer',
                        opacity: searchPage <= 1 ? 0.4 : 1, fontSize: '0.82rem', color: 'var(--text)', fontFamily: 'inherit',
                      }}>‹</button>
                      <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{searchPage} / {Math.ceil(searchTotal / 20)}</span>
                      <button onClick={() => loadList(activeQ, searchPage + 1)} disabled={searchPage >= Math.ceil(searchTotal / 20)} style={{
                        height: 30, padding: '0 0.65rem', borderRadius: '8px', border: '1px solid var(--border)',
                        background: 'var(--surface)', cursor: searchPage >= Math.ceil(searchTotal / 20) ? 'not-allowed' : 'pointer',
                        opacity: searchPage >= Math.ceil(searchTotal / 20) ? 0.4 : 1, fontSize: '0.82rem', color: 'var(--text)', fontFamily: 'inherit',
                      }}>›</button>
                    </div>
                  )}
                </>
          )}
      </>
    )
  }

  return (
    <>
    <div className="page-wide" style={{ maxWidth: 560 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.5rem' }}>
        <h1 className="section-title" style={{ margin: 0 }}>{ereenPlace(ereemLabel) ?? 'Эрээнд ирсэн'} — бараа оруулах</h1>
        <button onClick={() => { setDeleteModal(true); setDeleteInput(''); setDeleteMsg('') }} style={{
          background: 'none', border: '1px solid var(--danger)', borderRadius: 'var(--radius)',
          color: 'var(--danger)', cursor: 'pointer', fontSize: '0.78rem', padding: '0.3rem 0.75rem', fontFamily: 'inherit',
          whiteSpace: 'nowrap', flexShrink: 0,
        }}>
          Бүгдийг устгах
        </button>
      </div>
      {deleteMsg && <p style={{ fontSize: '0.82rem', color: deleteMsg.startsWith('✓') ? 'var(--green)' : 'var(--danger)', marginBottom: '0.75rem' }}>{deleteMsg}</p>}

      {/* Excel формат — жишээ */}
      <details style={{
        background: 'var(--accent-light)', border: '1px solid var(--accent)',
        borderRadius: 'var(--radius)', marginBottom: '0.75rem', overflow: 'hidden',
      }}>
        <summary style={{ padding: '0.6rem 0.9rem', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', color: 'var(--accent)', listStyle: 'none' }}>
          <CircleHelp size={14} strokeWidth={2.2} style={{ verticalAlign: '-2px', marginRight: 5, flexShrink: 0 }} />Excel формат — жишээ
        </summary>
        <div style={{ padding: '0 0.9rem 0.9rem' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr>
                {['A: Трак код', 'B: Утас (заавал биш, 8 орон)'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '0.3rem 0.7rem 0.3rem 0', borderBottom: '1px solid var(--border)', color: 'var(--muted)', fontWeight: 600 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[['YT8853194305559', '99001122'], ['JT5467125484093', '']].map((row, i) => (
                <tr key={i}>
                  {row.map((c, j) => <td key={j} style={{ fontFamily: 'monospace', padding: '0.25rem 0.7rem 0.25rem 0' }}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: '0.6rem', lineHeight: 1.5 }}>
            B баганад <strong>зөвхөн 8 оронтой утасны дугаар</strong> байх ёстой (хоосон байж болно). Нэр, огноо зэрэг өөр төрлийн утга орвол систем автоматаар илрүүлж анхааруулна.
          </p>
        </div>
      </details>

      {/* Excel upload */}
      <div style={{ marginBottom: '1rem' }}>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleExcel} style={{ display: 'none' }} />
        <button onClick={() => fileRef.current?.click()} style={{
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          background: 'var(--surface)', border: '1px dashed var(--border)',
          borderRadius: 'var(--radius)', padding: '0.55rem 1rem',
          cursor: 'pointer', fontSize: '0.83rem', color: 'var(--muted)', fontFamily: 'inherit',
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>
          </svg>
          Excel файл оруулах (.xlsx, .xls, .csv)
        </button>
        {xlsxMsg && <p style={{ fontSize: '0.78rem', marginTop: '0.4rem', color: xlsxMsg.startsWith('✓') ? 'var(--accent)' : 'var(--danger)' }}>{xlsxMsg}</p>}
      </div>

      {/* Mode toggle */}
      <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.75rem' }}>
        {(['track', 'track+phone'] as const).map(m => (
          <button key={m} onClick={() => setMode(m)} style={{
            padding: '0.3rem 0.85rem', borderRadius: '100px', fontSize: '0.78rem', fontFamily: 'inherit',
            border: `1px solid ${mode === m ? 'var(--accent)' : 'var(--border)'}`,
            background: mode === m ? 'var(--accent-light)' : 'var(--surface)',
            color: mode === m ? 'var(--accent)' : 'var(--muted)',
            cursor: 'pointer', fontWeight: mode === m ? 700 : 400,
          }}>
            {m === 'track' ? 'Трак код' : 'Трак + Утас'}
          </button>
        ))}
      </div>

      {/* Input */}
      <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '0.5rem', flexWrap: mode === 'track+phone' ? 'wrap' : 'nowrap' }}>
        <input
          ref={inputRef}
          className="input"
          placeholder="Трак код уншуулах эсвэл бичих..."
          value={input}
          onChange={e => { setInput(e.target.value); setLastAdded('') }}
          onPaste={e => {
            const text = e.clipboardData.getData('text')
            if (!text.includes('\n')) return // single line — let default paste handle
            e.preventDefault()
            const lines = text.split(/\r?\n/)
            // Эрээний агуулахын жагсаалт (WPS тэмдэглэл гэх мэт): "帅帅，11月1号" толгой, "1. JT…" дугаарласан мөрүүд
            const stripped = lines.map(l => l.replace(/^\s*\d+[.、)]\s*/, '').trim()).filter(Boolean) // strip "1." "2、" etc
            const codes = stripped.map(l => cleanTrackCode(l)).filter(isTrackCode)
            // Код биш мөр (огнооны толгойгоос бусад) — чимээгүй хаяхгүй, админд харуулж гараар засуулна
            const dateLine = /(\d{1,2})\s*月\s*(\d{1,2})\s*[号號日]/
            const skipped = stripped.filter(l => !isTrackCode(cleanTrackCode(l)) && !dateLine.test(l))
            // "11月1号" → Эрээнд ирсэн огноо (30 хоногийн дотор бол)
            const dm = text.match(dateLine)
            let pastedDate = ''
            if (dm) {
              const today = todayUB()
              let d = `${today.slice(0, 4)}-${dm[1].padStart(2, '0')}-${dm[2].padStart(2, '0')}`
              if (d > today) d = `${Number(today.slice(0, 4)) - 1}${d.slice(4)}`
              if (d >= daysAgoUB(30) && d <= today) { pastedDate = d; setEreenDate(d) }
            }
            if (codes.length === 0) { if (skipped.length) setLastAdded(`⚠ Трак код олдсонгүй — ${skipped.slice(0, 3).join(', ')}`); return }
            setRows(prev => {
              const existing = new Set(prev.map(r => r.trackCode))
              const newRows = codes
                .filter(c => !existing.has(c))
                .map(c => ({ trackCode: c }))
              const next = [...prev, ...newRows]
              setPage(Math.ceil(next.length / PAGE_SIZE))
              setLastAdded(`✓ ${newRows.length} трак код нэмэгдлээ`
                + (pastedDate ? ` · огноо ${pastedDate}` : '')
                + (skipped.length ? ` · ⚠ ${skipped.length} мөр код биш тул алгассан: ${skipped.slice(0, 5).join(', ')}${skipped.length > 5 ? '…' : ''} — гараар засаж нэмнэ үү` : ''))
              return next
            })
            setInput('')
            setDone(null)
          }}
          onKeyDown={async e => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (mode === 'track+phone' && input.trim().length >= MIN_LEN) {
                await lookupPhone(input.trim())
                phoneRef.current?.focus()
              } else {
                addRow()
              }
            }
          }}
          autoComplete="off"
          style={{
            minWidth: 0, flex: 1,
            borderColor: input.trim().length > 0 && input.trim().length < MIN_LEN ? 'var(--danger)' : undefined,
          }}
        />
        {mode === 'track+phone' && (
          <input
            ref={phoneRef}
            className="input"
            placeholder="Утасны дугаар"
            value={phoneInput}
            maxLength={8}
            onChange={e => setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addRow() } }}
            autoComplete="off"
            style={{ minWidth: 0, flex: '0 0 140px' }}
          />
        )}
        <button
          className="btn"
          onClick={addRow}
          disabled={input.trim().length > 0 && input.trim().length < MIN_LEN}
          style={{ flexShrink: 0 }}
        >
          Нэмэх
        </button>
      </div>

      {/* Алгассан мөртэй бол (⚠ агуулсан) улаанаар — админ гараар засаж нэмнэ */}
      <p style={{ fontSize: '0.78rem', minHeight: '1.2em', marginBottom: '1rem', overflowWrap: 'anywhere', color: lastAdded.includes('⚠') ? 'var(--danger)' : 'var(--muted)' }}>
        {lastAdded && !lastAdded.startsWith('⚠') && !lastAdded.startsWith('✓') ? `✓ Нэмэгдлээ: ${lastAdded}` : lastAdded}
      </p>

      {error && <p className="msg-error" style={{ marginBottom: '1rem' }}>{error}</p>}

      {done !== null && (
        <div className="card" style={{ marginBottom: '1.2rem' }}>
          <div className="card-row">
            <span className="msg-success" style={{ margin: 0 }}>Амжилттай хадгалагдлаа — {done} бараа</span>
          </div>
          {duplicates.length > 0 && (
            <div className="card-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.3rem' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--danger)', fontWeight: 600 }}>
                ⚠ {duplicates.length} бараа аль хэдийн Эрээнд статустай байсан:
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)', fontFamily: 'monospace', lineHeight: 1.6 }}>
                {duplicates.join(', ')}
              </span>
            </div>
          )}
          {alreadyArrived.count > 0 && (
            <div className="card-row scan-warning" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.3rem' }}>
              <strong style={{ fontSize: '0.78rem' }}>
                ⚠ {alreadyArrived.count} бараа аль хэдийн ирсэн/олгогдсон байсан — өөрчлөгдөөгүй:
              </strong>
              <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', lineHeight: 1.6 }}>
                {alreadyArrived.list.join(', ')}{alreadyArrived.count > alreadyArrived.list.length ? '…' : ''}
              </span>
            </div>
          )}
          <OwnerChangesNote changes={ownerChanges.list} count={ownerChanges.count} />
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', marginBottom: '0.6rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Нийт {rows.length} бараа</span>
            {/* Эрээнд ирсэн огноо — жш 23-нд ирснийг 25-нд оруулбал 23 гэж сонгоно (30 хоногийн дотор) */}
            {/* Нэг товшилтоор: Өнөөдөр / Өчигдөр / Сонгох (browser-ийн mm/dd/yyyy-г шууд харуулахгүй).
                Огноог чимээгүй өнөөдрөөр бөглөхгүй — ажилтан өөрөө сонгоно (хадгалсны дараа буруу огноо асуудал) */}
            <div className="ereen-date" role="radiogroup" aria-label="Эрээнд ирсэн огноо" data-testid="ereen-date">
              <span className="ereen-date-lbl">Эрээнд ирсэн огноо <span style={{ color: 'var(--danger)' }}>*</span></span>
              {([['Өнөөдөр', todayUB()], ['Өчигдөр', daysAgoUB(1)]] as const).map(([lbl, d]) => (
                <button key={lbl} type="button" role="radio" aria-checked={ereenDate === d && !pickDate}
                  className={`ereen-chip${ereenDate === d && !pickDate ? ' on' : ''}`}
                  onClick={() => { setPickDate(false); setEreenDate(d); setError('') }}>{lbl}</button>
              ))}
              {(() => { const custom = pickDate || (!!ereenDate && ereenDate !== todayUB() && ereenDate !== daysAgoUB(1)); return (
                <>
                  <button type="button" role="radio" aria-checked={custom} className={`ereen-chip${custom ? ' on' : ''}`}
                    onClick={() => { setPickDate(true); setTimeout(() => (document.getElementById('ereen-date-input') as HTMLInputElement | null)?.showPicker?.(), 0) }}>
                    {custom && ereenDate ? `${Number(ereenDate.slice(5, 7))}/${Number(ereenDate.slice(8, 10))}` : 'Сонгох'}
                  </button>
                  {custom && (
                    <input id="ereen-date-input" type="date" className="input" aria-label="Огноо сонгох" value={ereenDate} required min={daysAgoUB(30)} max={todayUB()}
                      onChange={e => setEreenDate(e.target.value)}
                      style={{ width: 'auto', padding: '0.3rem 0.5rem', fontSize: '0.82rem' }} />
                  )}
                </>
              ) })()}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={() => { setRows([]); setPage(1); inputRef.current?.focus() }} style={{
                background: 'none', border: '1px solid var(--border)', borderRadius: '8px',
                padding: '0.4rem 0.85rem', fontSize: '0.78rem', color: 'var(--muted)',
                cursor: 'pointer', fontFamily: 'inherit',
              }}>
                Цэвэрлэх
              </button>
              <button className="btn" onClick={save} disabled={saving || !ereenDate} title={!ereenDate ? 'Эрээнд ирсэн огноог сонгоно уу' : undefined} style={{ fontSize: '0.83rem', padding: '0.45rem 1.1rem' }}>
                {saving ? '...' : !ereenDate ? 'Огноо сонгоно уу' : `Хадгалах (${rows.length})`}
              </button>
            </div>
          </div>

          <div className="card" style={{ overflow: 'hidden', marginBottom: '0.75rem' }}>
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr',
              minHeight: `${ROWS * 45}px`,
            }}>
              {Array.from({ length: ROWS }, (_, row) =>
                Array.from({ length: COLS }, (_, col) => {
                  const i = col * ROWS + row          // column-first
                  const globalIdx = (page - 1) * PAGE_SIZE + i
                  const r = paged[i]
                  const isLastRow = row === ROWS - 1
                  const isLastCol = col === COLS - 1
                  return (
                    <div key={`${row}-${col}`} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '0.55rem 0.85rem',
                      borderBottom: !isLastRow ? '1px solid var(--border)' : 'none',
                      borderRight: !isLastCol ? '1px solid var(--border)' : 'none',
                      minHeight: 45,
                    }}>
                      {r ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                            <span style={{ fontSize: '0.68rem', color: 'var(--muted)', flexShrink: 0 }}>{globalIdx + 1}</span>
                            <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.trackCode}</span>
                            {r.phone && <span style={{ fontSize: '0.72rem', color: 'var(--accent)', flexShrink: 0 }}>{r.phone}</span>}
                          </div>
                          <button onClick={() => removeRow(globalIdx)} style={{
                            background: 'none', border: 'none', cursor: 'pointer',
                            color: 'var(--muted)', fontSize: '0.8rem', padding: '0.1rem 0.25rem',
                            borderRadius: '4px', lineHeight: 1, flexShrink: 0,
                          }}
                            onMouseEnter={e => (e.currentTarget.style.color = 'var(--danger)')}
                            onMouseLeave={e => (e.currentTarget.style.color = 'var(--muted)')}
                          >✕</button>
                        </>
                      ) : null}
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'space-between' }}>
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} style={{
                height: 32, padding: '0 0.75rem', borderRadius: '8px',
                border: '1px solid var(--border)', background: 'var(--surface)',
                cursor: page === 1 ? 'not-allowed' : 'pointer', opacity: page === 1 ? 0.4 : 1,
                fontSize: '0.82rem', color: 'var(--text)', fontFamily: 'inherit',
              }}>‹ Өмнөх</button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                {(() => {
                  const pages: (number | '...')[] = []
                  if (totalPages <= 7) {
                    for (let i = 1; i <= totalPages; i++) pages.push(i)
                  } else {
                    pages.push(1)
                    if (page > 3) pages.push('...')
                    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i)
                    if (page < totalPages - 2) pages.push('...')
                    pages.push(totalPages)
                  }
                  return pages.map((p, i) =>
                    p === '...' ? (
                      <span key={`e${i}`} style={{ fontSize: '0.78rem', color: 'var(--muted)', padding: '0 0.2rem' }}>…</span>
                    ) : (
                      <button key={p} onClick={() => setPage(p)} style={{
                        width: 32, height: 32, borderRadius: '8px',
                        border: '1px solid',
                        borderColor: p === page ? 'var(--accent)' : 'var(--border)',
                        background: p === page ? 'var(--accent)' : 'var(--surface)',
                        color: p === page ? 'var(--on-accent)' : 'var(--text)',
                        cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600, fontFamily: 'inherit',
                      }}>{p}</button>
                    )
                  )
                })()}
              </div>

              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} style={{
                height: 32, padding: '0 0.75rem', borderRadius: '8px',
                border: '1px solid var(--border)', background: 'var(--surface)',
                cursor: page === totalPages ? 'not-allowed' : 'pointer', opacity: page === totalPages ? 0.4 : 1,
                fontSize: '0.82rem', color: 'var(--text)', fontFamily: 'inherit',
              }}>Дараах ›</button>
            </div>
          )}
        </>
      )}

      {/* Search existing */}
      <div style={{ marginTop: '2.5rem', borderTop: '1px solid var(--border)', paddingTop: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.8rem' }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 700 }}>Бүртгэгдсэн бараа хайх</h2>
          {activeQ && (
            <button type="button" onClick={clearSearch} style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.78rem', fontFamily: 'inherit', padding: 0 }}>
              ✕ Хайлт цэвэрлэх
            </button>
          )}
        </div>
        <form onSubmit={search} style={{ display: 'flex', gap: '0.6rem', marginBottom: '1rem' }}>
          <input className="input" placeholder="Утасны дугаар эсвэл трак код"
            value={searchQ} onChange={e => setSearchQ(e.target.value)}
            style={{ minWidth: 0 }} />
          <button className="btn" type="submit" disabled={searching} style={{ flexShrink: 0 }}>
            {searching ? '...' : 'Хайх'}
          </button>
        </form>

        {activeQ ? (
          <>
            <p style={{ fontSize: '0.78rem', color: 'var(--muted)', margin: '0 0 0.5rem' }}>"{activeQ}" — {searchTotal} бараа олдлоо</p>
            {renderResults()}
          </>
        ) : (
          <>
            <button type="button" onClick={() => setListOpen(o => !o)} style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem',
              padding: '0.65rem 1rem', borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--surface)',
              cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.85rem', color: 'var(--text)', marginBottom: listOpen ? '0.6rem' : 0,
            }}>
              <span>Жагсаалтаар харах <span style={{ color: 'var(--muted)' }}>— нийт {searchTotal}</span></span>
              <span style={{ color: 'var(--muted)', transform: listOpen ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }}>▾</span>
            </button>
            {listOpen && renderResults()}
          </>
        )}
      </div>

      <StaleEreen label={ereemLabel || 'Эрээнд ирсэн'} onDeleted={() => loadList(activeQ, activeQ ? searchPage : 1)} />
    </div>

    {deleteModal && (
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: '1rem' }}>
        <div className="card" style={{ width: '100%', maxWidth: 400, padding: '1.5rem' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700, color: 'var(--danger)' }}>⚠ Бүх өгөгдөл устгагдана</h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)', marginBottom: '1rem', lineHeight: 1.6 }}>
            Эрээнд ирсэн төлөвтэй <strong style={{ color: 'var(--text)' }}>бүх бараа</strong> бүрмөсөн устгагдана. Энэ үйлдлийг буцааж болохгүй.
          </p>
          <p style={{ fontSize: '0.82rem', marginBottom: '0.5rem' }}>
            Үргэлжлүүлэхийн тулд <strong>УСТГАХ</strong> гэж бичнэ үү:
          </p>
          <input
            className="input"
            placeholder="УСТГАХ"
            value={deleteInput}
            onChange={e => setDeleteInput(e.target.value)}
            style={{ marginBottom: '1rem', borderColor: deleteInput === 'УСТГАХ' ? 'var(--danger)' : undefined }}
            autoFocus
          />
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button
              className="btn"
              onClick={deleteAll}
              disabled={deleteInput !== 'УСТГАХ' || deleteLoading}
              style={{ flex: 1, background: 'var(--danger)', borderColor: 'var(--danger)', opacity: deleteInput === 'УСТГАХ' ? 1 : 0.4 }}
            >
              {deleteLoading ? 'Устгаж байна...' : 'Устгах'}
            </button>
            <button onClick={() => setDeleteModal(false)} style={{ flex: 1, padding: '0.6rem', borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>
              Болих
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  )
}
