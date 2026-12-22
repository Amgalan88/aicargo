'use client'
import { Pencil, CircleHelp } from 'lucide-react'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { groupArrivalBatches } from '@/lib/arrival-batches'
import ArrivalCheck from '../dispatch/ArrivalCheck'
import { useRouter } from 'next/navigation'
import * as XLSX from 'xlsx'
import { parsePhone } from '@/lib/phone'
import { cleanTrackCode, parseArrivedCode } from '@/lib/track-code'
import OwnerChangesNote, { type OwnerChange } from '../OwnerChangesNote'
import { alreadyArrivedMessage, noPriceLabel, skippedNoPhoneLabel } from '@/lib/arrival-scan'
import Combobox from '@/app/components/Combobox'
import { suggestCustomers } from '@/app/components/customer-suggest'
import { useInitialEnter } from '@/app/components/useInitialEnter'
import { assistantSay } from '@/lib/assistant-bus'

function fmtDT(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear().toString().slice(2)}.${d.getMonth() + 1}.${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

interface Form { trackCode: string; phone: string; adminPrice: string; adminNote: string; deliveryFee: string }
const EMPTY: Form = { trackCode: '', phone: '', adminPrice: '', adminNote: '', deliveryFee: '' }

interface SearchResult {
  id: number; trackCode: string; phone: string | null; adminPrice: number | null
  adminNote: string | null; createdAt: string; updatedAt?: string; description?: string | null; deliveryFee?: number | null
  user?: { name: string; phone: string } | null
  ereenArrivedAt?: string | null
  arrivedAt?: string | null
  status?: string
}

interface TodayEntry { display: string; isPhone: boolean; description: string }
interface PriorArrival { trackCode: string; status: string; arrivedAt: string | null; adminPrice: string | null }

// Улаанбаатарын өнөөдөр (YYYY-MM-DD) ба өдөр шилжүүлэх
const ubToday = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)
const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const dayLabel = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`

function CopyPhone({ phone }: { phone: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(phone)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <span onClick={copy} title="Хуулах" style={{
      fontFamily: 'monospace', fontWeight: 700, cursor: 'pointer',
      color: copied ? 'var(--green)' : 'var(--accent)',
      fontSize: '0.88rem',
    }}>{copied ? '✓ Хуулагдлаа' : phone}</span>
  )
}

// «Ирсэн» бүртгэлтэй зэрэг шинээр үүссэн (Эрээнээр дамжаагүй) — буцаахад устгагдана (lib/shipment-deletion createdWithArrival)
const ubHm = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(11, 16)
const ubHms = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(11, 19)
const isNewAtArrival = (x: { ereenArrivedAt?: string | null; arrivedAt?: string | null; createdAt: string }) =>
  !x.ereenArrivedAt && !!x.arrivedAt && new Date(x.createdAt).getTime() >= new Date(x.arrivedAt).getTime() - 5000

export default function ArrivedPage() {
  const router = useRouter()

  // Хүргэлттэй карго: том ачааны хүргэлтийн үнийг гараар бичнэ
  const [deliveryOn, setDeliveryOn] = useState(false)

  // Батч горимт каргод энэ хуудас хэрэглэгддэггүй
  useEffect(() => {
    fetch('/api/admin/settings')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.batchEnabled) router.replace('/admin/batches'); setDeliveryOn(!!d?.deliveryOn) })
      .catch(() => {})
  }, [router])

  const [form, setForm] = useState<Form>(EMPTY)
  const [result, setResult] = useState<any>(null)
  // Тулгалт (туршилт): ArrivalCheck идэвхтэй тулгалтын id-г өгнө; бүртгэл бүрийн дараа тоог шинэчилнэ
  const [dispatchId, setDispatchId] = useState<number | ''>('')
  const [checkTick, setCheckTick] = useState(0)
  const onActiveDispatch = useCallback((id: number | null) => setDispatchId(id ?? ''), [])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [phoneLocked, setPhoneLocked] = useState(false)
  const [keepPhone, setKeepPhone] = useState(false)
  const [phoneWarning, setPhoneWarning] = useState('')
  const [nameless, setNameless] = useState(false)
  const [touched, setTouched] = useState<Partial<Record<keyof Form, boolean>>>({})
  const trackRef = useRef<HTMLInputElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const priceRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const [searchQ, setSearchQ] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [editing, setEditing] = useState<SearchResult | null>(null)
  const [editForm, setEditForm] = useState({ trackCode: '', adminPrice: '', adminNote: '', phone: '', deliveryFee: '' })
  const [editLoading, setEditLoading] = useState(false)
  const [editError, setEditError] = useState('')
  const [todayList, setTodayList] = useState<TodayEntry[]>([])
  const [todayStats, setTodayStats] = useState({ count: 0, total: 0, noPrice: 0 })
  const [viewDay, setViewDay] = useState(ubToday())
  const xlsxRef = useRef<HTMLInputElement>(null)
  const [xlsxMsg, setXlsxMsg] = useState('')
  const [xlsxLoading, setXlsxLoading] = useState(false)
  const [xlsxAlready, setXlsxAlready] = useState<{ list: PriorArrival[]; count: number }>({ list: [], count: 0 })
  const [xlsxSkipped, setXlsxSkipped] = useState<string[]>([])
  const [xlsxNoPrice, setXlsxNoPrice] = useState(0)
  const [ownerChanges, setOwnerChanges] = useState<{ list: OwnerChange[]; count: number }>({ list: [], count: 0 })

  // Огноогоор bulk буцаах
  const [revertModal, setRevertModal] = useState(false)
  const [revertDate, setRevertDate] = useState('')
  const [revertPreview, setRevertPreview] = useState<SearchResult[] | null>(null)
  const [revertPreviewLoading, setRevertPreviewLoading] = useState(false)
  const [revertConfirm, setRevertConfirm] = useState('')
  const [revertLoading, setRevertLoading] = useState(false)
  const [revertMsg, setRevertMsg] = useState('')
  const [revertPick, setRevertPick] = useState<Set<string>>(new Set())
  // Импорт тус бүр (lib/arrival-batches): хэд нь буцах, устах, аль хэдийн олгогдсон
  const revertBatches = useMemo(() => groupArrivalBatches(revertPreview ?? []).map(b => {
    const arr = b.rows.filter(x => (x.status ?? 'ARRIVED') === 'ARRIVED'), toEreen = arr.filter(x => x.ereenArrivedAt).length, del = arr.filter(isNewAtArrival).length
    return { ...b, arrived: arr.length, picked: b.rows.length - arr.length, toEreen, del, toReg: arr.length - toEreen - del, sample: b.rows.slice(0, 2).map(x => x.trackCode) }
  }).map((b, i, all) => {
    // Нэг минутад хоёр импорт хийсэн бол секундтэй нь харуулна
    const sameMin = all.some(o => o !== b && o.kind === 'import' && b.kind === 'import' && ubHm(o.start) === ubHm(b.start))
    return { ...b, no: all.slice(0, i + 1).filter(o => o.kind === 'import').length, time: b.kind === 'import' ? (sameMin ? ubHms(b.start) : ubHm(b.start)) : `${ubHm(b.start)}–${ubHm(b.end)}` }
  }), [revertPreview])
  const revertPickedCount = revertBatches.filter(b => revertPick.has(b.key)).reduce((n, b) => n + b.arrived, 0)

  // Өдрийн бүртгэл: сервер тухайн өдөр (УБ) ирсэн бүртгэгдсэн ачааг (олгосон ч) буцаана
  function buildTodayList(today: SearchResult[]) {
    const map = new Map<string, Map<string, number>>()
    const nameless: TodayEntry[] = []
    for (const s of today) {
      // Утасгүй (нэр дугааргүй) ачааг утсаар нь бүлэглэх боломжгүй тул
      // тус бүрийг өөрийн трак кодоор нь тусад нь харуулна
      if (!s.phone) {
        nameless.push({ display: s.trackCode, isPhone: false, description: s.adminNote ?? '' })
        continue
      }
      if (!map.has(s.phone)) map.set(s.phone, new Map())
      const desc = s.adminNote ?? ''
      map.get(s.phone)!.set(desc, (map.get(s.phone)!.get(desc) ?? 0) + 1)
    }
    const result: TodayEntry[] = []
    for (const [phone, descMap] of map) {
      let topDesc = ''; let topCount = 0
      for (const [desc, count] of descMap) { if (count > topCount) { topCount = count; topDesc = desc } }
      result.push({ display: phone, isPhone: true, description: topDesc })
    }
    setTodayList([...result, ...nameless])
  }

  // Аргументгүй дуудвал (бүртгэсний дараа гэх мэт) өнөөдөр рүү буцна
  async function loadToday(day: string = ubToday()) {
    setViewDay(day)
    const [listRes, statsRes] = await Promise.all([
      fetch(`/api/admin/arrived/search?q=&day=${day}`),
      fetch(`/api/admin/arrived/search?stats=1&day=${day}`),
    ])
    if (listRes.ok) buildTodayList(await listRes.json())
    if (statsRes.ok) {
      const s = await statsRes.json()
      setTodayStats({ count: s.count, total: s.total, noPrice: s.noPrice })
    }
  }

  useEffect(() => { loadToday() }, [])

  function handleExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(ev.target?.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const data: string[][] = XLSX.utils.sheet_to_json(ws, { header: 1 })
        const parsedAll = data
          .map(row => {
            const phoneRaw = String(row[1] ?? '').trim()
            const phoneParsed = parsePhone(phoneRaw)
            // "5,500", "5 500₮" гэх мэт текстээр бичсэн үнийг ч уншина (өмнө нь үнэгүй болдог байсан)
            const priceRaw = typeof row[2] === 'number' ? row[2] : Number(String(row[2] ?? '').replace(/[^\d.]/g, ''))
            return {
              raw: String(row[0] ?? '').trim(),
              trackCode: parseArrivedCode(row[0]) ?? '',
              phoneRaw,
              phone: phoneParsed ?? undefined,
              price: !isNaN(priceRaw) && priceRaw > 0 ? priceRaw : undefined,
            }
          })
          .filter(r => r.raw)
        const notCodes = parsedAll.filter(r => !r.trackCode)
        if (parsedAll.length === notCodes.length) { setXlsxSkipped([]); setXlsxNoPrice(0); setXlsxMsg(`Трак код олдсонгүй${notCodes.length ? ` — эхний баганад: "${notCodes[0].raw.slice(0, 30)}"…` : ''}`); return }
        if (notCodes.length > 0) {
          const ex = notCodes.slice(0, 5).map(r => `"${r.raw.slice(0, 40)}"`).join('\n')
          const proceed = await confirmAsync(`⚠ ${notCodes.length} мөр трак код биш тул алгасна (6–60 тэмдэгт, зөвхөн үсэг, тоо, зураас):\n\n${ex}${notCodes.length > 5 ? '\n...' : ''}\n\nҮлдсэн ${parsedAll.length - notCodes.length} трак кодыг оруулах уу?`)
          if (!proceed) return
        }

        // B баганад 8 оронтой тоо биш утга (жш нэр) орсон бол баганын дараалал буруу байж магадгүй
        const badPhoneRows = parsedAll.filter(r => !!r.trackCode && r.phoneRaw && !r.phone)
        if (badPhoneRows.length > 0) {
          const examples = badPhoneRows.slice(0, 5).map(r => `${r.trackCode} → "${r.phoneRaw}"`).join('\n')
          const proceed = await confirmAsync(
            `⚠ ${badPhoneRows.length} мөрөнд утасны багана (B) 8 оронтой тоо биш байна — багана дараалал буруу байж магадгүй:\n\n${examples}${badPhoneRows.length > 5 ? '\n...' : ''}\n\nЭдгээр мөр утасгүй. Бүртгэлтэй эзэн байхгүй бол Ирсэн болохгүй. Үргэлжлүүлэх үү?`
          )
          if (!proceed) return
        }

        const rows = parsedAll.filter(r => !!r.trackCode).map(({ trackCode, phone, price }) => ({ trackCode, phone, price }))
        const byCode = new Map<string, typeof rows>()
        for (const r of rows) byCode.set(r.trackCode, [...(byCode.get(r.trackCode) ?? []), r])
        const dupes = [...byCode.entries()].filter(([, rs]) => rs.length > 1)
        if (dupes.length > 0) {
          const ex = dupes.slice(0, 5).map(([c, rs]) => `${c}: ${rs.map(r => r.phone ?? 'утасгүй').join(' / ')}`).join('\n')
          const proceed = await confirmAsync(`⚠ ${dupes.length} трак код Excel-д давхардсан байна — СҮҮЛИЙН мөр нь орно:\n\n${ex}${dupes.length > 5 ? '\n...' : ''}\n\nҮргэлжлүүлэх үү?`)
          if (!proceed) return
        }
        // Үнэгүй мөр: бүгд үнэгүй бол Эрээний жагсаалтыг андуурч оруулж байж магадгүй — тусад нь асууна
        const unpriced = [...byCode.values()].filter(rs => !rs[rs.length - 1].price).length
        if (unpriced === byCode.size) {
          const proceed = await confirmAsync(`⚠ Энэ файлын ${byCode.size} ачаа БҮГД ҮНЭГҮЙ байна (C баганад үнэ алга).\n\nЭрээний жагсаалт бол «Эрээн» хуудсаар оруулна уу — энд оруулбал ачаа Монголд ирсэн мэт олголт дээр гарч, хэрэглэгчид «ирсэн» мэдэгдэл очно.\n\nҮнэгүйгээр «Ирсэн» болгох уу?`)
          if (!proceed) return
        } else if (!await confirmAsync(`${byCode.size} бараа Ирсэн статустай болгох уу?${unpriced ? `\n\n⚠ ${unpriced} ачаа үнэгүй орно.` : ''}`)) return
        setXlsxLoading(true)
        setXlsxAlready({ list: [], count: 0 })
        setXlsxSkipped([])
        setXlsxNoPrice(0)
        const res = await fetch('/api/admin/arrived', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows, ...(dispatchId ? { dispatchId } : {}) }),
        })
        setXlsxLoading(false)
        if (res.ok) {
          const d = await res.json()
          const skipped: string[] = Array.isArray(d.skippedNoPhone) ? d.skippedNoPhone : []
          const missingPrice = Number(d.noPrice) || 0
          setXlsxAlready({ list: [...(d.alreadyArrived ?? []), ...(d.pickedUp ?? [])], count: (d.alreadyArrivedCount ?? 0) + (d.pickedUpCount ?? 0) })
          setXlsxSkipped(skipped)
          setXlsxNoPrice(missingPrice)
          const head = d.count > 0
            ? `✓ ${d.count} бараа шинээр Ирсэн статустай болсон`
            : 'Шинээр Ирсэн ачаа байхгүй'
          setXlsxMsg(head
            + (d.dispatch ? ` · Тулгалт: ${d.dispatch.inCount} сонгосонд байсан${d.dispatch.extraCount ? ` · ⚠ ${d.dispatch.extraCount} сонгосонд байгаагүй: ${d.dispatch.extra.slice(0, 5).join(', ')}${d.dispatch.extraCount > 5 ? '…' : ''}` : ''}` : ''))
          if (d.dispatch) setCheckTick(t => t + 1)
          setOwnerChanges({ list: d.ownerChanges ?? [], count: d.ownerChangeCount ?? 0 })
          loadToday()
        } else {
          const d = await res.json().catch(() => ({}))
          setXlsxMsg(d.error || 'Алдаа гарлаа')
        }
      } catch { setXlsxMsg('Файл уншихад алдаа гарлаа') }
    }
    reader.readAsArrayBuffer(file)
    e.target.value = ''
  }

  function openEdit(s: SearchResult) {
    setEditing(s)
    setEditError('')
    setEditForm({
      trackCode: s.trackCode,
      adminPrice: s.adminPrice ? String(s.adminPrice) : '',
      adminNote: s.adminNote ?? '',
      phone: s.phone ?? '',
      deliveryFee: s.deliveryFee != null ? String(s.deliveryFee) : '',
    })
  }

  async function saveEdit() {
    if (!editing) return
    setEditLoading(true)
    setEditError('')
    const res = await fetch('/api/admin/arrived', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: editing.id, ...editForm }),
    }).catch(() => null)
    setEditLoading(false)
    if (!res) { setEditError('Сүлжээний алдаа'); return }
    const updated = await res.json().catch(() => ({}))
    if (!res.ok) { setEditError(updated.error || 'Хадгалж чадсангүй'); return }
    setSearchResults(prev => prev?.map(s => s.id === editing.id ? { ...s, trackCode: updated.trackCode, adminPrice: updated.adminPrice, adminNote: updated.adminNote, phone: updated.phone, deliveryFee: updated.deliveryFee } : s) ?? null)
    setEditing(null)
  }

  async function revert(id: number) {
    if (!await confirmAsync('Энэ барааг өмнөх төлөвт нь буцаах уу? (Эрээнд уншуулж байсан бол Эрээнд ирсэн, үгүй бол Бүртгүүлсэн)')) return
    const res = await fetch('/api/admin/arrived', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    if (res.ok) setSearchResults(prev => prev?.filter(s => s.id !== id) ?? null)
  }

  function openRevertModal() {
    setRevertModal(true)
    setRevertDate('')
    setRevertPreview(null)
    setRevertConfirm('')
    setRevertMsg('')
    setRevertPick(new Set())
  }

  function pickRevertDate(date: string) {
    setRevertDate(date)
    setRevertConfirm('')
    setRevertPreview(null)
    setRevertPick(new Set())
    if (!date) return
    setRevertPreviewLoading(true)
    fetch(`/api/admin/arrived/search?date=${encodeURIComponent(date)}&withPicked=1`)
      .then(r => (r.ok ? r.json() : []))
      .then(setRevertPreview)
      .catch(() => setRevertPreview([]))
      .finally(() => setRevertPreviewLoading(false))
  }

  async function revertByDate() {
    const chosen = revertBatches.filter(b => revertPick.has(b.key) && b.arrived)
    if (revertConfirm !== 'БУЦААХ' || !revertDate || revertLoading || !chosen.length) return
    setRevertLoading(true)
    try {
      const res = await fetch('/api/admin/arrived', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: revertDate, confirm: revertConfirm, stamps: chosen.flatMap(b => b.stamps), label: chosen.map(b => b.kind === 'import' ? `${b.time} импорт (${b.arrived})` : `гараар (${b.arrived})`).join(', ') }),
      })
      const data = await res.json()
      if (!res.ok) { setRevertMsg(data.error || 'Алдаа гарлаа'); return }
      setRevertMsg(`✓ ${data.count} бараа буцлаа — Эрээнд ${data.toEreen ?? 0}, Бүртгүүлсэн ${data.toRegistered ?? 0}${data.deleted ? `, устгасан ${data.deleted}` : ''}`)
      setRevertModal(false)
      loadToday()
      setSearchResults(null)
      setSearchQ('')
    } catch {
      setRevertMsg('Холболтын алдаа гарлаа')
    } finally {
      setRevertLoading(false)
    }
  }

  async function search(e: React.FormEvent) {
    e.preventDefault()
    setSearching(true)
    const res = await fetch(`/api/admin/arrived/search?q=${encodeURIComponent(searchQ)}`)
    setSearching(false)
    if (res.ok) setSearchResults(await res.json())
  }

  function set(k: keyof Form, v: string) {
    setForm(f => ({ ...f, [k]: v }))
    setTouched(t => ({ ...t, [k]: true }))
  }

  async function lookupCode(code: string) {
    const c = cleanTrackCode(code)
    if (!c) return
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(c)}`)
      if (!res.ok) return
      const data = await res.json()
      const phone = data.user?.phone || data.phone || ''
      if (phone) {
        // Хадгалсан дугаартай зөрвөл: анхааруулга + хадгалалт автоматаар унтарна
        if (keepPhone && form.phone && phone !== form.phone) {
          const w = `Энэ трак код ${phone} дугаарт бүртгэлтэй тул хадгалсан дугаар цуцлагдлаа`
          setPhoneWarning(w)
          assistantSay({ kind: 'warn', text: w + '. Утсыг шалгаад хадгалаарай.' })
          setKeepPhone(false)
        }
        setForm(f => ({ ...f, phone }))
        setPhoneLocked(true)
      }
      else setPhoneLocked(false)
      if (data.adminPrice) setForm(f => ({ ...f, adminPrice: String(data.adminPrice) }))
      if (data.adminNote) setForm(f => ({ ...f, adminNote: data.adminNote }))
    } catch { }
  }

  const priceNum = Number(form.adminPrice)
  const valid = {
    trackCode: !!parseArrivedCode(form.trackCode),
    phone: nameless || /^\d{8}$/.test(form.phone.trim()),
    adminPrice: nameless
      ? form.adminPrice.trim() !== '' && Number.isFinite(priceNum) && priceNum > 0
      : form.adminPrice.trim() !== '' && Number.isFinite(priceNum) && priceNum >= 0,
  }
  const canSave = valid.trackCode && valid.phone && valid.adminPrice

  function fe(k: keyof typeof valid) { return touched[k] && !valid[k] }
  const priceError = nameless
    ? !valid.adminPrice && !!(touched.adminPrice || touched.trackCode)
    : fe('adminPrice')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTouched({ trackCode: true, phone: true, adminPrice: true })
    if (!canSave) return
    setLoading(true)
    setError('')
    setResult(null)
    const res = await fetch('/api/admin/arrived', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        ...(nameless ? { allowNoPhone: true } : {}),
        ...(dispatchId ? { dispatchId } : {}),
      }),
    })
    const data = await res.json()
    setLoading(false)
    if (!res.ok) { setError(data.error); assistantSay({ kind: 'warn', text: data.error || 'Хадгалж чадсангүй.' }); return }
    setResult(data)
    if (dispatchId) setCheckTick(t => t + 1)
    setForm(keepPhone ? { ...EMPTY, phone: form.phone } : EMPTY)
    setTouched({})
    setPhoneLocked(false)
    setPhoneWarning('')
    setNameless(false)
    loadToday()
    setTimeout(() => trackRef.current?.focus(), 50)
  }

  const enterToday = useInitialEnter(todayList, t => t.display)

  return (
    <div className="page-wide">
      <h1 className="section-title">Ирсэн</h1>

      {/* Тулгалт (туршилт): Эрээнээс ирэх ёстойг сонгоод бүртгэх, төгсгөлд тайлан */}
      <ArrivalCheck refreshKey={checkTick} onActive={onActiveDispatch} />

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
                {['A: Трак код', 'B: Утас (8 орон)', 'C: Үнэ'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '0.3rem 0.7rem 0.3rem 0', borderBottom: '1px solid var(--border)', color: 'var(--muted)', fontWeight: 600 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[['YT8853194305559', '99001122', '3000'], ['JT5467125484093', '99001122', '1500']].map((row, i) => (
                <tr key={i}>
                  {row.map((c, j) => <td key={j} style={{ fontFamily: 'monospace', padding: '0.25rem 0.7rem 0.25rem 0' }}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: '0.6rem', lineHeight: 1.5 }}>
            B баганад <strong>зөвхөн 8 оронтой утасны дугаар</strong> байх ёстой. Нэр, огноо зэрэг өөр төрлийн утга орвол (жш баганын дараалал андуурсан үед) систем автоматаар илрүүлж анхааруулна.
          </p>
        </div>
      </details>

      {/* Excel bulk upload */}
      <div style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <input ref={xlsxRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleExcel} style={{ display: 'none' }} />
        <button onClick={() => xlsxRef.current?.click()} disabled={xlsxLoading} style={{
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          background: 'var(--surface)', border: '1px dashed var(--border)',
          borderRadius: 'var(--radius)', padding: '0.5rem 1rem',
          cursor: 'pointer', fontSize: '0.83rem', color: 'var(--muted)', fontFamily: 'inherit',
        }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>
          </svg>
          {xlsxLoading ? 'Оруулж байна...' : 'Excel-ээр bulk оруулах'}
        </button>
        {xlsxMsg && <span style={{ fontSize: '0.8rem', color: xlsxMsg.startsWith('✓') ? 'var(--accent)' : xlsxMsg.startsWith('Шинээр') ? 'var(--muted)' : 'var(--danger)' }}>{xlsxMsg}</span>}
        <OwnerChangesNote changes={ownerChanges.list} count={ownerChanges.count} />

        <button onClick={openRevertModal} style={{
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          background: 'var(--surface)', border: '1px dashed var(--border)',
          borderRadius: 'var(--radius)', padding: '0.5rem 1rem',
          cursor: 'pointer', fontSize: '0.83rem', color: 'var(--muted)', fontFamily: 'inherit',
        }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><polyline points="3 3 3 8 8 8"/><line x1="12" y1="7" x2="12" y2="12"/><line x1="12" y1="12" x2="15" y2="15"/>
          </svg>
          Огноогоор буцаах
        </button>
        {revertMsg && <span style={{ fontSize: '0.8rem', color: revertMsg.startsWith('✓') ? 'var(--accent)' : 'var(--danger)' }}>{revertMsg}</span>}
      </div>

      {xlsxSkipped.length > 0 && (
        <div className="scan-warning" role="alert" style={{ borderRadius: 'var(--radius-sm)', padding: '0.55rem 0.8rem', marginTop: '-0.5rem', marginBottom: '0.75rem', fontSize: '0.8rem' }}>
          <strong style={{ display: 'block' }}>{skippedNoPhoneLabel(xlsxSkipped.length)}</strong>
          <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.1rem', lineHeight: 1.6 }}>
            {xlsxSkipped.map(code => (
              <li key={code}><span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{code}</span></li>
            ))}
          </ul>
        </div>
      )}
      {xlsxNoPrice > 0 && (
        <div className="scan-warning" role="alert" style={{ borderRadius: 'var(--radius-sm)', padding: '0.55rem 0.8rem', marginTop: xlsxSkipped.length ? 0 : '-0.5rem', marginBottom: '0.75rem', fontSize: '0.8rem', fontWeight: 700 }}>
          ⚠ {noPriceLabel(xlsxNoPrice)}
        </div>
      )}

      {xlsxAlready.count > 0 && (
        <details className="scan-warning" role="alert" style={{ borderRadius: 'var(--radius-sm)', padding: '0.5rem 0.8rem', marginTop: (xlsxSkipped.length || xlsxNoPrice > 0) ? 0 : '-0.5rem', marginBottom: '1.25rem', fontSize: '0.8rem' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>
            ⚠ {xlsxAlready.count} бараа аль хэдийн ирсэн байсан — ирсэн огноо, үнэ, төлөв өөрчлөгдөөгүй
          </summary>
          <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem', lineHeight: 1.6 }}>
            {xlsxAlready.list.map(x => (
              <li key={x.trackCode}><span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{x.trackCode}</span> — {alreadyArrivedMessage(x)}</li>
            ))}
            {xlsxAlready.count > xlsxAlready.list.length && <li>…</li>}
          </ul>
        </details>
      )}

      <div className="arrived-grid">
        {/* Col 1 — Search + Today list */}
        <div>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.8rem' }}>Бүртгэгдсэн бараа хайх</h2>
          <form onSubmit={search} style={{ display: 'flex', gap: '0.6rem', marginBottom: '1rem' }}>
            <Combobox ariaLabel="Утасны дугаар эсвэл трак код" placeholder="Утасны дугаар эсвэл трак код"
              value={searchQ} onChange={v => { setSearchQ(v); setSearchResults(null) }} load={suggestCustomers} />
            <button className="btn" type="submit" disabled={searching || !searchQ.trim()} style={{ flexShrink: 0 }}>
              {searching ? '...' : 'Хайх'}
            </button>
          </form>

          {searchResults !== null && (
            searchResults.length === 0
              ? <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Олдсонгүй.</p>
              : /^\d{8}$/.test(searchQ.trim())
                ? (() => {
                    // Group by date
                    const byDate = new Map<string, SearchResult[]>()
                    for (const s of searchResults) {
                      const d = s.updatedAt ? new Date(s.updatedAt).toLocaleDateString('en-CA') : '—'
                      if (!byDate.has(d)) byDate.set(d, [])
                      byDate.get(d)!.push(s)
                    }
                    const totalAll = searchResults.reduce((sum, s) => sum + (s.adminPrice ? Number(s.adminPrice) : 0), 0)
                    return (
                      <div style={{ marginBottom: '1.5rem' }}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginBottom: '0.5rem', display: 'flex', gap: '0.75rem' }}>
                          <span>Нийт <strong style={{ color: 'var(--text)' }}>{searchResults.length}</strong> бараа</span>
                          {totalAll > 0 && <span><strong style={{ color: 'var(--accent)' }}>₮{totalAll.toLocaleString()}</strong></span>}
                        </div>
                        {Array.from(byDate.entries()).map(([date, items]) => {
                          const dayTotal = items.reduce((sum, s) => sum + (s.adminPrice ? Number(s.adminPrice) : 0), 0)
                          const d = new Date(date)
                          const label = `${d.getFullYear().toString().slice(2)}.${d.getMonth()+1}.${d.getDate()}`
                          return (
                            <div key={date} className="card" style={{ overflow: 'hidden', marginBottom: '0.6rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.45rem 0.9rem', background: 'var(--surface2)', borderBottom: '1px solid var(--border)', fontSize: '0.8rem' }}>
                                <span style={{ fontWeight: 700 }}>{label} · {items.length} бараа</span>
                                {dayTotal > 0 && <span style={{ color: 'var(--accent)', fontWeight: 700 }}>₮{dayTotal.toLocaleString()}</span>}
                              </div>
                              {items.map((s, i) => (
                                <div key={s.id} style={{ padding: '0.4rem 0.9rem', borderBottom: i < items.length - 1 ? '1px solid var(--border)' : 'none', fontSize: '0.82rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <span style={{ fontFamily: 'monospace', fontWeight: 700, flex: 1 }}>{s.trackCode}</span>
                                    {s.adminPrice && <span style={{ fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>₮{Number(s.adminPrice).toLocaleString()}</span>}
                                    <button onClick={() => openEdit(s)} title="Засах" className="hit-pad" style={iconBtn} aria-label="Засах"><Pencil size={15} strokeWidth={2} /></button>
                                    <button onClick={() => revert(s.id)} title="Буцаах" className="hit-pad" aria-label="Буцаах" style={{ ...iconBtn, color: 'var(--danger)' }}>↩</button>
                                  </div>
                                  {s.adminNote && <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: '0.1rem' }}>{s.adminNote}</div>}
                                </div>
                              ))}
                            </div>
                          )
                        })}
                      </div>
                    )
                  })()
                : <div className="card" style={{ overflow: 'hidden', marginBottom: '1.5rem' }}>
                  {searchResults.map((s, i) => (
                    <div key={s.id} style={{
                      padding: '0.45rem 0.9rem',
                      borderBottom: i < searchResults.length - 1 ? '1px solid var(--border)' : 'none',
                      fontSize: '0.82rem',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.trackCode}</span>
                        {s.adminPrice && <span style={{ fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>₮{Number(s.adminPrice).toLocaleString()}</span>}
                        <button onClick={() => openEdit(s)} title="Засах" className="hit-pad" style={iconBtn} aria-label="Засах"><Pencil size={15} strokeWidth={2} /></button>
                        <button onClick={() => revert(s.id)} title="Буцаах" className="hit-pad" aria-label="Буцаах" style={{ ...iconBtn, color: 'var(--danger)' }}>↩</button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.1rem', color: 'var(--muted)', fontSize: '0.78rem' }}>
                        <span style={{ flexShrink: 0 }}>
                          {s.user ? `${s.user.name} · ${s.user.phone}` : (s.phone || '—')}
                        </span>
                        {s.adminNote && <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.adminNote}</span>}
                        {s.updatedAt && <span style={{ fontFamily: 'monospace', flexShrink: 0, marginLeft: 'auto' }}>{fmtDT(s.updatedAt)}</span>}
                      </div>
                    </div>
                  ))}
                </div>
          )}

          {(
            <>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.85rem', fontWeight: 700, color: 'var(--muted)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <button type="button" className="day-nav hit-pad" aria-label="Өмнөх өдөр" title="Өмнөх өдрийн бүртгэл" onClick={() => loadToday(shiftDay(viewDay, -1))}>‹</button>
                <span>{viewDay === ubToday() ? 'Өнөөдөр' : viewDay === shiftDay(ubToday(), -1) ? 'Өчигдөр' : dayLabel(viewDay)} бүртгэсэн</span>
                {viewDay !== ubToday() && (
                  <button type="button" className="day-nav hit-pad" aria-label="Дараагийн өдөр" title="Дараагийн өдөр" onClick={() => loadToday(shiftDay(viewDay, 1))}>›</button>
                )}
              </h2>
              {todayList.length === 0 && (
                <p style={{ fontSize: '0.82rem', color: 'var(--muted)', margin: '0 0 0.6rem' }}>Энэ өдөр «Ирсэн» бүртгэл алга.</p>
              )}
              {todayList.length > 0 && <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                <span style={{ fontSize: '0.8rem', background: 'var(--surface2)', borderRadius: '6px', padding: '0.2rem 0.6rem', color: 'var(--text)' }}>
                  {todayStats.count} бараа
                </span>
                <span style={{ fontSize: '0.8rem', background: 'var(--surface2)', borderRadius: '6px', padding: '0.2rem 0.6rem', color: 'var(--accent)', fontWeight: 700 }}>
                  ₮{todayStats.total.toLocaleString()}
                </span>
                {todayStats.noPrice > 0 && (
                  <span style={{ fontSize: '0.8rem', background: 'var(--surface2)', borderRadius: '6px', padding: '0.2rem 0.6rem', color: 'var(--danger)' }}>
                    {todayStats.noPrice} үнэгүй
                  </span>
                )}
              </div>}
              {todayList.length > 0 && <div className="card" style={{ overflow: 'hidden' }}>
                {todayList.map((t, i) => (
                  <div key={`${t.display}-${i}`} className={enterToday(t.display, i) ? 'row-enter' : undefined} style={{
                    ...(enterToday(t.display, i) ? { ['--i' as string]: i } : {}),
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '0.38rem 0.9rem', gap: '0.6rem',
                    borderBottom: i < todayList.length - 1 ? '1px solid var(--border)' : 'none',
                  }}>
                    {t.isPhone
                      ? <CopyPhone phone={t.display} />
                      : <span title="Нэр дугааргүй — трак код">
                          <CopyPhone phone={t.display} /> <span style={{ fontSize: '0.68rem', color: 'var(--muted)' }}>(нэргүй)</span>
                        </span>}
                    {t.description && (
                      <span style={{ fontSize: '0.8rem', color: 'var(--muted)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'right' }}>
                        {t.description}
                      </span>
                    )}
                  </div>
                ))}
              </div>}
            </>
          )}
        </div>

        {/* Col 2 — Form + result */}
        <div>
          <form onSubmit={submit} noValidate>
            <div className="admin-form-2col">
              <div className="form-group" style={{ margin: 0 }}>
                <label>Трак код <span style={{ color: 'var(--danger)' }}>*</span></label>
                <input ref={trackRef} className="input" placeholder="CX-2024-00123"
                  value={form.trackCode}
                  onChange={e => { set('trackCode', e.target.value); setPhoneLocked(false); setPhoneWarning('') }}
                  onBlur={e => lookupCode(e.target.value)}
                  onKeyDown={async e => { if (e.key === 'Enter') { e.preventDefault(); await lookupCode((e.target as HTMLInputElement).value); phoneRef.current?.focus() } }}
                  style={{ borderColor: fe('trackCode') ? 'var(--danger)' : undefined }} />
                {fe('trackCode') && <p style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: '0.3rem' }}>6–60 тэмдэгт, зөвхөн үсэг, тоо, зураас</p>}
              </div>

              <div style={{ margin: 0, paddingTop: '0.3rem', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <label style={{
                  display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer',
                  fontSize: '0.78rem', fontWeight: 600,
                  color: nameless ? 'var(--accent)' : 'var(--muted)',
                }}>
                  <input type="checkbox" checked={nameless}
                    onChange={e => {
                      const on = e.target.checked
                      setNameless(on)
                      if (on) {
                        setForm(f => ({ ...f, phone: '' }))
                        setPhoneLocked(false)
                        setKeepPhone(false)
                        setPhoneWarning('')
                      }
                    }}
                    style={{ accentColor: 'var(--accent)' }} />
                  Нэр дугааргүй
                </label>
                {nameless && (
                  <p style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: '0.25rem', textAlign: 'right' }}>
                    Нэр дугааргүй ачааг үнэтэй нь гараар бүртгэж болно. Excel-ээр утасгүй ачаа орохгүй.
                  </p>
                )}
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>
                  Утасны дугаар {!nameless && <span style={{ color: 'var(--danger)' }}>*</span>}
                  {phoneLocked && <span style={{ fontSize: '0.72rem', color: 'var(--muted)', marginLeft: '0.4rem' }}>— олдлоо</span>}
                </label>
                <input ref={phoneRef} className="input" type="tel" placeholder={nameless ? 'Тодорхойгүй' : '99001122'}
                  value={form.phone}
                  onChange={e => { set('phone', e.target.value); setPhoneLocked(false); setKeepPhone(false); setPhoneWarning('') }}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); priceRef.current?.focus() } }}
                  readOnly={phoneLocked}
                  disabled={nameless}
                  style={{
                    borderColor: fe('phone') ? 'var(--danger)' : undefined,
                    background: phoneLocked || nameless ? 'var(--surface2)' : undefined,
                  }} />
                {fe('phone') && <p style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: '0.3rem' }}>Утасны дугаар оруулна уу</p>}
                <label style={{
                  display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.35rem',
                  fontSize: '0.75rem', fontWeight: 500, cursor: 'pointer',
                  color: keepPhone ? 'var(--accent)' : 'var(--muted)',
                }}>
                  <input type="checkbox" checked={keepPhone}
                    disabled={nameless || !/^\d{8}$/.test(form.phone.trim())}
                    onChange={e => setKeepPhone(e.target.checked)}
                    style={{ accentColor: 'var(--accent)' }} />
                  Дугаарыг дараагийн бүртгэлд хадгалах
                </label>
                {phoneWarning && <p style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: '0.3rem' }}>{phoneWarning}</p>}
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>Үнэ (₮) <span style={{ color: 'var(--danger)' }}>*</span></label>
                <input ref={priceRef} className="input" type="number" placeholder="0" min="0"
                  value={form.adminPrice}
                  onChange={e => set('adminPrice', e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); noteRef.current?.focus() } }}
                  style={{ borderColor: priceError ? 'var(--danger)' : undefined }} />
                {priceError && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: '0.3rem' }}>
                    {nameless ? 'Нэр дугааргүй ачаанд үнэ заавал оруулна уу.' : 'Үнэ оруулна уу'}
                  </p>
                )}
              </div>

              {deliveryOn && (
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="arr-delivery">Хүргэлт (₮), том ачаанд</label>
                  <input id="arr-delivery" className="input" type="number" min="0" step="1" placeholder="хоосон бол хувиар бодно"
                    value={form.deliveryFee} onChange={e => set('deliveryFee', e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); noteRef.current?.focus() } }} />
                </div>
              )}

              <div className="form-group" style={{ margin: 0 }}>
                <label>Тайлбар</label>
                <textarea ref={noteRef} className="input" placeholder="Тэмдэглэл..." rows={1}
                  value={form.adminNote} onChange={e => set('adminNote', e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (canSave) submit(e as any) } }} />
              </div>
            </div>

            {error && <p className="msg-error" style={{ marginTop: '0.5rem' }}>{error}</p>}

            <button className="btn" type="submit" disabled={loading || !canSave}
              style={{ opacity: canSave ? 1 : 0.5, marginTop: '0.75rem' }}>
              {loading ? 'Хадгалж байна...' : 'Хадгалах'}
            </button>
          </form>

          {result?.alreadyArrived && (
            <div className="card scan-warning" role="alert" style={{ marginTop: '1.2rem', padding: '0.75rem 1rem' }}>
              <strong style={{ display: 'block', fontSize: '0.95rem' }}>⚠ {result.warning}</strong>
              <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                Ирсэн огноо, үнэ, төлөв өөрчлөгдөөгүй. Үнэ засах бол хайлтаас ✎ дарна уу.
              </span>
            </div>
          )}
          {result && (
            <div className="card" style={{ marginTop: result.alreadyArrived ? '0.5rem' : '1.2rem' }}>
              {result.inDispatch !== undefined && (
                <div className="card-row">
                  <span className="label">Тулгалт</span>
                  <strong style={{ color: result.inDispatch ? 'var(--green)' : 'var(--danger)' }}>{result.inDispatch ? '✓ Сонгосон ачаанд байсан' : '⚠ Сонгосонд байгаагүй (илүү)'}</strong>
                </div>
              )}
              {(result.phone || result.user?.phone) && (
                <div className="card-row">
                  <span className="label">Утас</span>
                  <CopyPhone phone={result.user?.phone || result.phone} />
                </div>
              )}
              <div className="card-row">
                <span className="label">Трак код</span>
                <CopyPhone phone={result.trackCode} />
              </div>
              {result.adminPrice != null && result.adminPrice !== '' && (
                <div className="card-row">
                  <span className="label">Үнэ</span>
                  <strong style={{ color: 'var(--accent)' }}>₮{Number(result.adminPrice).toLocaleString()}</strong>
                </div>
              )}
              {result.deliveryFee != null && (
                <div className="card-row">
                  <span className="label">Хүргэлт</span>
                  <strong>₮{Number(result.deliveryFee).toLocaleString()}</strong>
                </div>
              )}
              {!result.alreadyArrived && (result.adminPrice == null || result.adminPrice === '') && (
                <div className="card-row">
                  <span className="label">Үнэ</span>
                  <strong style={{ color: 'var(--danger)' }}>⚠ Үнэгүй орлоо</strong>
                </div>
              )}
              {result.adminNote && (
                <div className="card-row">
                  <span className="label">Тайлбар</span>
                  <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{result.adminNote}</span>
                </div>
              )}
            </div>
          )}
        </div>


      </div>

      {editing && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: 380, padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem', fontSize: '0.95rem', fontWeight: 700 }}>Засах — <span style={{ fontFamily: 'monospace' }}>{editing.trackCode}</span></h3>
            <div className="form-group">
              <label>Трак код</label>
              <input className="input" aria-label="Трак код" spellCheck={false} value={editForm.trackCode} onChange={e => setEditForm(f => ({ ...f, trackCode: e.target.value }))} style={{ fontFamily: 'monospace' }} />
            </div>
            <div className="form-group">
              <label>Утас</label>
              <input className="input" value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} placeholder="99001122" />
            </div>
            <div className="form-group">
              <label>Үнэ (₮)</label>
              <input className="input" type="number" min="0" value={editForm.adminPrice} onChange={e => setEditForm(f => ({ ...f, adminPrice: e.target.value }))} placeholder="0" />
            </div>
            {deliveryOn && (
              <div className="form-group">
                <label htmlFor="edit-delivery">Хүргэлт (₮), том ачаанд</label>
                <input id="edit-delivery" className="input" type="number" min="0" step="1" value={editForm.deliveryFee} onChange={e => setEditForm(f => ({ ...f, deliveryFee: e.target.value }))} placeholder="хоосон бол хувиар бодно" />
              </div>
            )}
            <div className="form-group">
              <label>Тайлбар</label>
              <textarea className="input" rows={2} value={editForm.adminNote} onChange={e => setEditForm(f => ({ ...f, adminNote: e.target.value }))} placeholder="Тэмдэглэл..." />
            </div>
            {editError && <p className="msg-error" role="alert">{editError}</p>}
            <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.5rem' }}>
              <button className="btn" onClick={saveEdit} disabled={editLoading} style={{ flex: 1 }}>{editLoading ? 'Хадгалж байна...' : 'Хадгалах'}</button>
              <button onClick={() => setEditing(null)} style={{ flex: 1, padding: '0.6rem', borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>Болих</button>
            </div>
          </div>
        </div>
      )}

      {revertModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: 480, maxHeight: '92vh', overflowY: 'auto', padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700, color: 'var(--danger)' }}>⚠ Огноогоор буцаах</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--muted)', marginBottom: '1rem', lineHeight: 1.6 }}>
              Сонгосон өдрийн <strong style={{ color: 'var(--text)' }}>сонгосон бүртгэл</strong> (Excel импорт тус бүр эсвэл гараар бүртгэсэн) өмнөх төлөвтөө буцна: Эрээнд уншуулж байсан нь <strong style={{ color: 'var(--text)' }}>Эрээнд ирсэн</strong>, бусад нь <strong style={{ color: 'var(--text)' }}>Бүртгүүлсэн</strong>. Үнэ нь цэвэрлэгдэнэ.
            </p>
            <div className="form-group">
              <label>Огноо</label>
              <input className="input" type="date" value={revertDate}
                onChange={e => pickRevertDate(e.target.value)}
                max={new Date().toLocaleDateString('en-CA')} />
            </div>
            {revertDate && (revertPreviewLoading ? <p style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>Шалгаж байна...</p>
              : revertPreview !== null && !revertBatches.length ? <p style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>Энэ өдөр Ирсэн бараа алга.</p>
              : revertBatches.length > 0 && (
                <div style={{ marginBottom: '0.9rem' }}>
                  <p style={{ fontSize: '0.82rem', margin: '0 0 0.45rem', color: 'var(--muted)' }}>Буцаах бүртгэлээ сонгоно уу{revertBatches.filter(b => b.kind === 'import').length > 1 ? ` — энэ өдөр Excel-ээр ${revertBatches.filter(b => b.kind === 'import').length} удаа оруулсан` : ''}:</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: 300, overflowY: 'auto' }}>
                    {revertBatches.map(b => {
                      const on = revertPick.has(b.key), none = b.arrived === 0
                      return (
                        <label key={b.key} style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', padding: '0.6rem 0.7rem', borderRadius: 10, cursor: none ? 'not-allowed' : 'pointer', opacity: none ? 0.55 : 1,
                          border: `1px solid ${on ? 'var(--danger)' : 'var(--border)'}`, background: on ? 'color-mix(in srgb, var(--danger) 7%, transparent)' : 'var(--surface)' }}>
                          <input type="checkbox" checked={on} disabled={none} style={{ marginTop: 3 }}
                            onChange={() => { setRevertConfirm(''); setRevertPick(p => { const n = new Set(p); if (!n.delete(b.key)) n.add(b.key); return n }) }} />
                          <span style={{ flex: 1, minWidth: 0, fontSize: '0.85rem', lineHeight: 1.45 }}>
                            <strong>{b.kind === 'import' ? `Excel импорт №${b.no} · ${b.time}` : `Гараар / сканнераар · ${b.time}`}</strong>
                            {b.kind === 'import' && <span style={{ display: 'block', color: 'var(--muted)', fontSize: '0.74rem', fontFamily: 'monospace' }}>{b.sample.join(', ')}{b.rows.length > 2 ? ' …' : ''}</span>}
                            <span style={{ display: 'block', color: 'var(--muted)', fontSize: '0.78rem' }}>
                              {none ? `${b.picked} ачаа — бүгд олгогдсон, буцахгүй` : <>{b.arrived} ачаа буцна — Эрээнд {b.toEreen}, Бүртгүүлсэн {b.toReg}{b.del ? <>, <b style={{ color: 'var(--danger)' }}>устгагдана {b.del}</b></> : null}{b.picked ? ` · олгогдсон ${b.picked} нь буцахгүй` : ''}</>}
                            </span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                  {revertBatches.some(b => b.del) && <p style={{ fontSize: '0.76rem', color: 'var(--muted)', margin: '0.45rem 0 0' }}>«Устгагдана» — энэ бүртгэлээр шинээр үүссэн (хэрэглэгч бүртгээгүй, Эрээнээр дамжаагүй) ачаа. Дахин хэрэгтэй бол тэр Excel файлаа дахин оруулна.</p>}
                </div>
              ))}
            {revertPickedCount > 0 && (
              <>
                <p style={{ fontSize: '0.82rem', marginBottom: '0.5rem' }}>
                  <strong>{revertPickedCount} ачаа</strong> буцаахын тулд <strong>БУЦААХ</strong> гэж бичнэ үү:
                </p>
                <input className="input" placeholder="БУЦААХ" value={revertConfirm}
                  onChange={e => setRevertConfirm(e.target.value)}
                  style={{ marginBottom: '1rem', borderColor: revertConfirm === 'БУЦААХ' ? 'var(--danger)' : undefined }} />
              </>
            )}
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button className="btn" onClick={revertByDate}
                disabled={revertConfirm !== 'БУЦААХ' || !revertPickedCount || revertLoading}
                style={{ flex: 1, background: 'var(--danger)', borderColor: 'var(--danger)', opacity: revertConfirm === 'БУЦААХ' ? 1 : 0.4 }}>
                {revertLoading ? 'Буцааж байна...' : revertPickedCount ? `${revertPickedCount} ачааг буцаах` : 'Буцаах'}
              </button>
              <button onClick={() => setRevertModal(false)} style={{ flex: 1, padding: '0.6rem', borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>Болих</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const iconBtn: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem 0.35rem',
  borderRadius: '4px', fontSize: '0.9rem', lineHeight: 1,
}
