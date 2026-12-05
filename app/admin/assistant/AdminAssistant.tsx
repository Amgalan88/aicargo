'use client'
// Админы туслах: дэлгэцийн хаана ч чирж байрлуулдаг дүр. Хоёр талд нь том микрофон (дарж ярина)
// ба «Сонсох» (хариуг уншина) товч. Бэлэн асуулт, чөлөөт асуулт (Claude Haiku), хуудасны тайлбар,
// ачааны шошгоны зургаас Эрээнд оруулах / Ирсэн болгох (админ картан дээр зөвшөөрсний дараа л хадгална).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowRight, Camera, Mic, MoreHorizontal, Square, Volume2, X } from 'lucide-react'
import AssistantCharacter, { type AssistantPose } from './AssistantCharacter'
import PlanCard, { toPlan, rowReady, rowPrice, ACTION_LABEL, type Plan, type EditRow } from './PlanCard'
import { compressImage, micSupported, startRecording, SILENT_WAV, type AttachedImage, type Recording } from './media'
import { pageHelp } from '@/lib/assistant-pages'
import AssistantCamera from './AssistantCamera'
import { ASSISTANT_EVENT, notifyDataChanged, type AssistantSignal } from '@/lib/assistant-bus'
import type { AssistantItem } from '@/lib/assistant'
import type { LabelAction, PlanRow } from '@/lib/assistant-vision'

type Pos = { fx: number; fy: number }
type Prefs = { intro?: boolean; sleep?: boolean; hidden?: boolean; quiet?: boolean; pos?: Pos }
type Action = { label: string; run: () => void }
type Labels = { image: number; trackCode: string; phone: string }[]
type Msg = {
  q?: string; text: string; items?: AssistantItem[]; note?: string; loading?: boolean; warn?: boolean; actions?: Action[]
  plan?: Plan; choose?: { labels: Labels; price: number | null }
}
type QuickKey = 'today' | 'waiting' | 'top' | 'page'

const QUICK: { key: QuickKey; label: string }[] = [
  { key: 'today', label: 'Өнөөдрийн тойм' },
  { key: 'waiting', label: '7 хоногоос дээш аваагүй' },
  { key: 'top', label: 'Шилдэг 10 хэрэглэгч' },
  { key: 'page', label: 'Энэ хуудсыг тайлбарла' },
]
const UNKNOWN = 'Одоохондоо доорх асуултуудад хариулна. Чөлөөт асуултад хариулах боломж удахгүй нэмэгдэнэ.'
const MAX_IMAGES = 8
const MAX_REC_MS = 45_000
const HOLD_MS = 450   // дүрийг ингэж удаан барьвал ярих горим
const MIN_REC_MS = 600 // үүнээс богино бичлэг илгээхгүй

function readPrefs(key: string): Prefs {
  try { return JSON.parse(localStorage.getItem(key) || '{}') ?? {} } catch { return {} }
}
const todayUB = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))

// labs: туршилтын боломжууд (зураг, дуу, ачааны үйлдэл) энэ каргод нээлттэй эсэх (lib/assistant-labs)
export default function AdminAssistant({ userId, isOwner, cargoName, ai, labs = false }: { userId: number; isOwner: boolean; cargoName: string; ai: boolean; labs?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const storeKey = `aicargo-asst-${userId}`
  const [ready, setReady] = useState(false)
  const openRef = useRef(false)
  const [prefs, setPrefs] = useState<Prefs>({})
  const prefsRef = useRef<Prefs>({})
  const [open, setOpen] = useState(false)
  openRef.current = open
  const [forceShow, setForceShow] = useState(false)
  const [pose, setPose] = useState<AssistantPose>('idle')
  const [msg, setMsg] = useState<Msg | null>(null)
  const [step, setStep] = useState<number | null>(null)
  const [input, setInput] = useState('')
  const [imgs, setImgs] = useState<AttachedImage[]>([])
  const [camera, setCamera] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rec, setRec] = useState<'idle' | 'rec' | 'busy'>('idle')
  const [playing, setPlaying] = useState(false)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const [bubbleStyle, setBubbleStyle] = useState<CSSProperties | undefined>()
  const [menu, setMenu] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const run = useRef(0)
  // AI-тай сүүлийн 3 асуулт-хариулт (дараагийн асуултын агуулга). Туслахыг хаахад цэвэрлэнэ
  const history = useRef<{ q: string; a: string }[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const dockRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const recRef = useRef<Recording | null>(null)
  const recState = useRef<'idle' | 'rec' | 'busy'>('idle')
  const recTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pressAt = useRef(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const ttsCache = useRef(new Map<string, string>())
  const dragStart = useRef<{ px: number; py: number; left: number; top: number; w: number; h: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const pressMode = useRef<'none' | 'drag' | 'talk'>('none')
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancelOnStart = useRef(false)
  const [tail, setTail] = useState<{ side: 'above' | 'below'; style: CSSProperties } | null>(null)
  const [recVia, setRecVia] = useState<'hold' | 'tap'>('hold')
  const imgsRef = useRef<AttachedImage[]>([])
  imgsRef.current = imgs
  const vision = ai && labs
  const canMic = vision && micSupported()

  const intro = [
    { title: 'Сайн байна уу! Би танай каргоны AI туслах.', lines: [isOwner ? `${cargoName ? cargoName + ' — ' : ''}таны болон ажилтнуудын админы ажлыг хөнгөвчлөхөөр ирлээ.` : 'Таны өдөр тутмын ажлыг хөнгөвчлөхөөр ирлээ.'] },
    { title: 'Би юу чадах вэ', lines: ['Өнөөдөр хэдэн ачаа ирж, олгосныг хэлнэ', 'Удаан аваагүй ачаа, хамгийн их төлсөн хэрэглэгчдийг гаргана', 'Хуудас бүрийг яаж ашиглахыг тайлбарлана', 'Бүртгэлийн алдааг анхааруулна', ...(vision ? ['Ачааг Эрээнд оруулах, Ирсэн болгох, олгох, үнэ засах, устгах, буцаах — таны зөвшөөрлөөр'] : []), ...(ai ? ['Бусад асуултад ч хариулна, латинаар бичсэн ч ойлгоно'] : [])] },
    { title: 'Миний дүрэм', lines: ['Зөвхөн танай каргоны мэдээллийг харна', 'Таны зөвшөөрөлгүйгээр юуг ч өөрчлөхгүй', 'Мэдэхгүй зүйлээ мэдэхгүй гэнэ'] },
    { title: 'Надтай ингэж харилцана', lines: ['Над дээр дарвал асуух мөр нээгдэнэ', ...(canMic ? ['Намайг удаан дарж байхдаа ярина, тавихад илгээнэ', 'Хариуны 🔊 дээр дарвал уншиж өгнө'] : []), 'Намайг чирээд дэлгэцийн хүссэн газраа тавина', '«Унт» гэвэл унтана, дарвал сэрнэ', '«Нуугд» гэвэл буланд жижиг товч үлдэнэ', ...(isOwner ? ['Тохиргоо → «AI туслах»-аас бүх админд унтрааж болно'] : [])] },
  ]

  const savePrefs = useCallback((patch: Prefs) => {
    const next = { ...prefsRef.current, ...patch }
    prefsRef.current = next
    setPrefs(next)
    try { localStorage.setItem(storeKey, JSON.stringify(next)) } catch {}
  }, [storeKey])

  // Ярианы санах ой: сүүлийн 10 асуулт-хариу (карт дээр хийсэн үйлдэл орно). Хаах, хуудас солиход арилахгүй,
  // өдөр солигдоход (УБ) эсвэл «Шинэ яриа» дарахад шинэчлэгдэнэ. Админ бүрт тусдаа, зөвхөн энэ браузерт
  const histKey = `aicargo-asst-hist-${userId}`
  function remember(q: string, a: string) {
    history.current = [...history.current, { q: q.slice(0, 500), a: a.slice(0, 1200) }].slice(-10)
    try { localStorage.setItem(histKey, JSON.stringify({ day: todayUB(), items: history.current })) } catch {}
  }
  function newChat() {
    history.current = []
    try { localStorage.removeItem(histKey) } catch {}
    setMenu(false)
    speak({ text: 'Шинэ яриа эхэллээ.' })
  }

  const restPose = (): AssistantPose => (prefsRef.current.sleep ? 'sleep' : 'idle')
  const later = (ms: number, fn: () => void) => { clearTimeout(timer.current); const my = run.current; timer.current = setTimeout(() => { if (my === run.current) fn() }, ms) }

  // Карт гарвал бөмбөлөг рүү заасаар байна; анхааруулга бол «!» хэвээр
  function speak(m: Msg, first: AssistantPose = m.warn ? 'warn' : m.plan ? 'box' : 'talk') {
    run.current++
    setMsg(m); setStep(null); setOpen(true)
    setPose(first)
    const ms = Math.min(3200, Math.max(900, m.text.length * 35))
    later(ms, () => setPose(m.warn ? 'warn' : m.plan ? 'box' : restPose()))
  }

  function clearImages() {
    imgsRef.current.forEach(i => URL.revokeObjectURL(i.url))
    setImgs([])
  }

  function stopAudio() {
    audioRef.current?.pause()
    setPlaying(false)
  }

  function close() {
    run.current++; clearTimeout(timer.current)
    stopAudio()
    setOpen(false); setStep(null); setForceShow(false); setMenu(false)
    setPose(restPose())
  }

  // Нээхэд зөвхөн асуух мөр — мэндчилгээ, бэлэн асуулт, командууд «⋯» дотор
  function openInput() {
    savePrefs({ sleep: false, hidden: false })
    run.current++
    setMsg(null); setStep(null); setMenu(false); setOpen(true)
    setPose('hello')
    later(1200, () => setPose(restPose()))
    if (window.matchMedia?.('(pointer: fine)').matches) setTimeout(() => inputRef.current?.focus(), 30)
  }

  function startIntro(i = 0) {
    savePrefs({ sleep: false, hidden: false })
    run.current++
    setOpen(true); setMsg(null); setStep(i)
    setPose(i === 0 ? 'hello' : 'talk')
    later(i === 0 ? 2400 : 1600, () => setPose(restPose()))
  }

  function finishIntro() {
    savePrefs({ intro: true })
    openInput()
  }

  async function ask(key: QuickKey) {
    const label = QUICK.find(x => x.key === key)!.label
    savePrefs({ sleep: false })
    if (key === 'page') { speak({ q: label, text: pageHelp(pathname) }); return }
    const my = ++run.current
    setOpen(true); setStep(null)
    setMsg({ q: label, text: '', loading: true }); setPose('search')
    const started = Date.now()
    let next: Msg
    try {
      const res = await fetch(`/api/admin/assistant?q=${key}`)
      const data = await res.json().catch(() => ({}))
      next = res.ok ? { q: label, text: data.text, items: data.items, note: data.note } : { q: label, text: data.error || 'Алдаа гарлаа. Дахин оролдоно уу.' }
    } catch {
      next = { q: label, text: 'Интернэт холболтоо шалгаад дахин оролдоно уу.' }
    }
    await new Promise(r => setTimeout(r, Math.max(0, 600 - (Date.now() - started))))
    if (my === run.current) speak(next)
  }

  function sleep() { savePrefs({ sleep: true }); close(); setPose('sleep') }
  function hide() { savePrefs({ hidden: true }); close() }
  function setQuiet(on: boolean) {
    savePrefs({ quiet: on })
    speak({ text: on ? 'Чимээгүй горимд орлоо. Асуувал л хариулна, анхааруулга өгсөөр байна.' : 'Ердийн горимд буцлаа.' })
  }
  function resetPlace() {
    savePrefs({ pos: undefined })
    speak({ text: 'Байрандаа буцлаа.' })
  }

  function command(raw: string) {
    const t = raw.trim().toLowerCase()
    // Зураг хавсаргасан бол тушаал (Эрээнд оруул / Ирсэн болго, үнэ) зурагтай хамт явна
    if (imgsRef.current.length && vision) return void readImages(raw.trim())
    if (!t) return
    // Командууд зөвхөн богино бичвэрт (жш «унтаарай»); урт өгүүлбэр асуулт болж AI руу явна
    const short = t.length <= 16
    if (short && /^(унт|untr|unt)/.test(t)) return sleep()
    if (short && /^(сэр|бос|ser|bos)/.test(t)) return openInput()
    if (short && /^(нуу|nuu)/.test(t)) return hide()
    if (short && /^(чимээгүй|chimeegvi)/.test(t)) return setQuiet(true)
    if (short && /^(ердийн|чимээтэй)/.test(t)) return setQuiet(false)
    if (short && /танилцуул/.test(t)) return startIntro(0)
    const quick = QUICK.find(x => x.label.toLowerCase() === t)
    if (quick) return void ask(quick.key)
    // AI холбогдсон бол бусад бүх асуулт AI руу (түлхүүр үгээр таамаглахгүй)
    if (ai) return void askAI(raw.trim())
    if (/тойм|өнөөдөр/.test(t)) return void ask('today')
    if (/аваагүй|удсан|хүлээгд/.test(t)) return void ask('waiting')
    if (/шилдэг|их төлсөн|топ|top/.test(t)) return void ask('top')
    if (/тайлбарла|хуудас/.test(t)) return void ask('page')
    speak({ q: raw.trim(), text: UNKNOWN })
  }

  // Чөлөөт асуулт → Claude Haiku (сервер дээр хэрэгслээр DB-ээс уншина, хязгаартай)
  async function askAI(question: string) {
    savePrefs({ sleep: false })
    const my = ++run.current
    setOpen(true); setStep(null)
    setMsg({ q: question, text: '', loading: true }); setPose('search')
    let next: Msg
    try {
      const res = await fetch('/api/admin/assistant/ask', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, history: history.current, page: pathname }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.text) {
        const codes = data.plan?.rows?.length ? `\n[Карт: ${ACTION_LABEL[data.plan.action as LabelAction]} — ${data.plan.rows.map((r: PlanRow) => r.trackCode || r.read).join(', ')}]` : ''
        remember(question, data.text + codes)
        const note = data.remaining != null && data.remaining <= 5 ? `Өнөөдөр ${data.remaining} асуулт үлдлээ.` : undefined
        // AI төлөв солих карт бэлдсэн бол зурагтай ижил картаар баталгаажуулна
        next = data.plan?.rows?.length
          ? { q: question, text: data.text, plan: toPlan(data.plan.action, data.plan.rows), note }
          : { q: question, text: data.text, note }
      } else next = { q: question, text: data.error || 'Алдаа гарлаа. Дахин оролдоно уу.' }
    } catch {
      next = { q: question, text: 'Интернэт холболтоо шалгаад дахин оролдоно уу.' }
    }
    if (my === run.current) speak(next)
  }

  // ── Зураг: шошго уншиж Эрээн / Ирсэн бүртгэлийн карт бэлдэнэ (хадгалахгүй) ──
  // Утас, таблет дээр шууд камер; компьютер дээр файл сонгоно
  function openCamera() {
    if (!matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia) { fileRef.current?.click(); return }
    inputRef.current?.blur()
    setCamera(true)
  }

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files).filter(f => f.type.startsWith('image/'))
    if (!list.length) return
    const room = MAX_IMAGES - imgsRef.current.length
    if (room <= 0) { speak({ text: `Нэг удаад ${MAX_IMAGES} хүртэл зураг илгээнэ.` }); return }
    const added: AttachedImage[] = []
    for (const f of list.slice(0, room)) {
      try { added.push(await compressImage(f)) } catch { /* уншигдахгүй зураг — алгасна */ }
    }
    setImgs(prev => [...prev, ...added])
    if (list.length > room) speak({ text: `Эхний ${MAX_IMAGES} зургийг авлаа. Үлдсэнийг дараагийн удаа илгээнэ үү.` })
    else if (!open) { savePrefs({ sleep: false }); setOpen(true); setStep(null); setMsg(null) }
  }

  function planMsg(q: string, action: LabelAction, rows: PlanRow[], note?: string): Msg {
    const plan = toPlan(action, rows)
    const n = plan.rows.filter(r => rowReady(r, action)).length
    const text = rows.length
      ? `${rows.length} шошго уншлаа, ${n} нь бэлэн. Шалгаад «${ACTION_LABEL[action]}» дарна уу.`
      : 'Зурагнаас трак код олдсонгүй. Илүү ойроос, тод зураг авна уу.'
    remember(q, `${text}${rows.length ? `\n[Карт: ${ACTION_LABEL[action]} — ${rows.map(r => r.trackCode || r.read).join(', ')}]` : ''}`)
    return { q, text, plan: rows.length ? plan : undefined, note }
  }

  async function readImages(text: string, action?: LabelAction) {
    const list = imgsRef.current
    if (!list.length) return
    savePrefs({ sleep: false })
    const my = ++run.current
    const q = `${text || (action === 'ereen' ? 'Эрээнд оруул' : action === 'arrived' ? 'Ирсэн болго' : '')} · ${list.length} зураг`.replace(/^ · /, '')
    setOpen(true); setStep(null)
    setMsg({ q, text: '', loading: true }); setPose('search')
    let next: Msg
    try {
      const res = await fetch('/api/admin/assistant/labels', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: list.map(({ mediaType, data }) => ({ mediaType, data })), command: text, action }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) next = { q, text: data.error || 'Алдаа гарлаа. Дахин оролдоно уу.' }
      else {
        clearImages()
        const note = data.remaining != null && data.remaining <= 10 ? `Өнөөдөр ${data.remaining} удаа зураг илгээх эрх үлдлээ.` : undefined
        next = data.action
          ? planMsg(q, data.action, data.rows, note)
          : { q, text: `${data.labels?.length ?? 0} шошго уншлаа. Эдгээрийг юу хийх вэ?`, choose: { labels: data.labels ?? [], price: data.price ?? null }, note }
      }
    } catch {
      next = { q, text: 'Интернэт холболтоо шалгаад дахин оролдоно уу.' }
    }
    if (my === run.current) speak(next)
  }

  // Тушаал тодорхойгүй байсан: уншсан мөрийг сонгосон үйлдлээр дахин тулгана (AI дахин дуудахгүй)
  async function choose(action: LabelAction) {
    const c = msg?.choose
    if (!c) return
    const my = ++run.current
    const q = action === 'ereen' ? 'Эрээнд оруул' : 'Ирсэн болго'
    setMsg({ q, text: '', loading: true }); setPose('search')
    let next: Msg
    try {
      const res = await fetch('/api/admin/assistant/labels', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ labels: c.labels, price: c.price, action }),
      })
      const data = await res.json().catch(() => ({}))
      next = res.ok ? planMsg(q, data.action, data.rows) : { q, text: data.error || 'Алдаа гарлаа. Дахин оролдоно уу.' }
    } catch {
      next = { q, text: 'Интернэт холболтоо шалгаад дахин оролдоно уу.' }
    }
    if (my === run.current) speak(next)
  }

  function setPlanRows(rows: EditRow[]) {
    setMsg(m => (m?.plan ? { ...m, plan: { ...m.plan, rows } } : m))
  }

  // Админ зөвшөөрлөө: одоо байгаа API-аар хадгална (давхар уншуулалт, эзэн, push, аудит бүгд хэвээр)
  async function confirmPlan() {
    const plan = msg?.plan
    if (!plan || busy) return
    const rows = plan.rows.filter(r => rowReady(r, plan.action))
    if (!rows.length) return
    setBusy(true); setPose('think')
    let text: string
    let warn = false
    try {
      if (plan.action === 'ereen') {
        const res = await fetch('/api/admin/bulk-import', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: rows.map(r => ({ trackCode: r.trackCode, status: 'EREEN_ARRIVED', ...(r.phoneEdit ? { phone: r.phoneEdit } : {}) })), ereenDate: todayUB(), via: 'assistant' }),
        })
        const d = await res.json().catch(() => ({}))
        if (!res.ok) { text = d.error || 'Хадгалж чадсангүй.'; warn = true }
        else {
          text = `✓ ${d.count} ачаа Эрээнд орлоо.`
          if (d.alreadyArrivedCount) text += `\n${d.alreadyArrivedCount} нь аль хэдийн ирсэн тул хөндөөгүй.`
          if (d.ownerChangeCount) text += `\n${d.ownerChangeCount} ачааны эзэн шошгоны утсаар тогтов.`
        }
      } else if (plan.action === 'handover') {
        // Утас бүрт баримт, урамшуулал — олголтын хуудастай ижил API (нэг товч = нэг requestKey)
        const res = await fetch('/api/admin/handover', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shipmentIds: rows.map(r => r.id), requestKey: crypto.randomUUID(), via: 'assistant' }),
        })
        const d = await res.json().catch(() => ({}))
        if (!res.ok) { text = d.error || 'Олгож чадсангүй.'; warn = true }
        else {
          const total = (d.receipts ?? []).reduce((s: number, r: { grossMnt?: number }) => s + (r.grossMnt ?? 0), 0)
          text = `✓ ${d.count} ачаа олголоо.${total > 0 ? ` Нийт ₮${Math.round(total).toLocaleString('en-US')}.` : ''}`
        }
      } else if (plan.action === 'delete') {
        // Бүртгүүлсэн — нэг дор; Эрээнд — нэг нэгээр (хэрэглэгч бүртгүүлсэн бол «Бүртгүүлсэн» болж үлдэнэ)
        let done = 0
        const fails: string[] = []
        const reg = rows.filter(r => r.status === 'REGISTERED')
        if (reg.length) {
          const res = await fetch('/api/admin/registered', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: reg.map(r => r.id), via: 'assistant' }) }).catch(() => null)
          const d = await res?.json().catch(() => ({}))
          if (res?.ok) done += d.count ?? 0
          else fails.push(`Бүртгүүлсэн: ${d?.error || 'алдаа'}`)
        }
        for (const r of rows.filter(x => x.status === 'EREEN_ARRIVED')) {
          const res = await fetch('/api/admin/ereen/recent', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, via: 'assistant' }) }).catch(() => null)
          const d = await res?.json().catch(() => ({}))
          if (res?.ok) done++
          else fails.push(`${r.trackCode}: ${d?.error || 'алдаа'}`)
        }
        text = done ? `✓ ${done} ачаа устгалаа.` : 'Устгаж чадсангүй.'
        if (fails.length) { text += `\n${fails.slice(0, 5).join('\n')}`; warn = !done }
      } else {
        // Нэг нэгээр: Ирсэн болгох, үнэ засах, буцаах
        let done = 0
        const fails: string[] = []
        for (const r of rows) {
          const req: [string, RequestInit] =
            plan.action === 'arrived' ? ['/api/admin/arrived', { method: 'POST', body: JSON.stringify({ trackCode: r.trackCode, adminPrice: rowPrice(r), ...(r.phoneEdit ? { phone: r.phoneEdit } : {}), via: 'assistant' }) }]
            : plan.action === 'price' ? ['/api/admin/arrived', { method: 'PATCH', body: JSON.stringify({ id: r.id, adminPrice: rowPrice(r), via: 'assistant' }) }]
            : r.status === 'PICKED_UP' ? ['/api/admin/history', { method: 'PATCH', body: JSON.stringify({ id: r.id, via: 'assistant' }) }]
            : ['/api/admin/arrived', { method: 'DELETE', body: JSON.stringify({ id: r.id, via: 'assistant' }) }]
          const res = await fetch(req[0], { ...req[1], headers: { 'Content-Type': 'application/json' } }).catch(() => null)
          const d = await res?.json().catch(() => ({}))
          if (res?.ok && !d?.alreadyArrived) done++
          else fails.push(`${r.trackCode}: ${d?.warning || d?.error || 'алдаа'}`)
        }
        const verb = plan.action === 'arrived' ? 'Ирсэн боллоо' : plan.action === 'price' ? 'үнэ засагдлаа' : 'буцлаа'
        text = done ? `✓ ${done} ачаа ${verb}.` : `${ACTION_LABEL[plan.action]} амжилтгүй.`
        if (fails.length) { text += `\n${fails.slice(0, 5).join('\n')}`; warn = !done }
      }
    } catch {
      text = 'Интернэт холболтоо шалгаад дахин оролдоно уу.'; warn = true
    }
    setBusy(false)
    // Өгөгдөл өөрчлөгдсөн бол нээлттэй хуудас, цэсний тоо шууд шинэчлэгдэнэ (refresh хэрэггүй)
    if (!warn) notifyDataChanged()
    // AI дараагийн асуултад «сая олгосноо буцаа» гэх мэтийг ойлгохын тулд хийсэн үйлдлээ санана
    remember(`[Карт дээр «${ACTION_LABEL[plan.action]}» дарав]`, `${text}\nКод: ${rows.map(r => r.trackCode).join(', ')}`)
    // Амжилттай бол гараа өргөөд үсэрнэ, бүтэлгүй бол духаа барина
    speak({ q: msg?.q, text, warn, actions: [{ label: 'Ойлголоо', run: () => setMsg(null) }] }, warn ? 'facepalm' : 'success')
  }

  function cancelPlan() {
    const plan = msg?.plan
    if (plan) remember(`[Карт дээр «Болих» дарав]`, `${ACTION_LABEL[plan.action]} хийгээгүй.`)
    speak({ text: 'Болилоо. Юу ч өөрчлөгдсөнгүй.' })
  }

  // ── Дуу: дүрийг удаан дарж байхдаа ярина, тавихад илгээнэ ──
  function setRecState(s: 'idle' | 'rec' | 'busy') { recState.current = s; setRec(s) }

  async function startMic(via: 'hold' | 'tap' = 'hold') {
    if (recState.current !== 'idle') return
    stopAudio()
    setRecVia(via)
    cancelOnStart.current = false
    pressAt.current = Date.now()
    try {
      setRecState('busy')
      const r = await startRecording()
      // Анх удаа микрофоны зөвшөөрөл асуух хооронд гараа тавьсан — бичихгүй, яаж ярихыг хэлнэ
      if (cancelOnStart.current) {
        r.cancel(); setRecState('idle')
        speak({ text: 'Намайг удаан дарж байхдаа ярина уу — тавихад илгээнэ.' })
        return
      }
      recRef.current = r
      setRecState('rec')
      savePrefs({ sleep: false })
      run.current++; clearTimeout(timer.current)
      setPose('listen')
      clearTimeout(recTimer.current)
      recTimer.current = setTimeout(() => { if (recState.current === 'rec') void stopAndSend() }, MAX_REC_MS)
    } catch {
      setRecState('idle')
      speak({ text: 'Микрофон ашиглах зөвшөөрөл өгнө үү (браузерын хаягийн мөрний хажууд).', warn: true })
    }
  }

  async function stopAndSend() {
    const r = recRef.current
    if (!r || recState.current !== 'rec') return
    clearTimeout(recTimer.current)
    recRef.current = null
    // Санамсаргүй богино даралт — илгээхгүй
    if (Date.now() - pressAt.current < MIN_REC_MS) { r.cancel(); setRecState('idle'); setPose(restPose()); return }
    setRecState('busy')
    setPose('think')
    try {
      const { file, seconds } = await r.stop()
      const form = new FormData()
      form.append('audio', file)
      form.append('seconds', String(seconds))
      const res = await fetch('/api/admin/assistant/speech', { method: 'POST', body: form })
      const d = await res.json().catch(() => ({}))
      setRecState('idle')
      if (!res.ok) return speak({ text: d.error || 'Яриаг таньж чадсангүй.', warn: true }, 'facepalm')
      const text = String(d.text ?? '').trim()
      if (!text) return speak({ text: 'Сонсогдсонгүй. Чихэвчний гэрэл ногоон болсны дараа ярина уу.' }, 'facepalm')
      command(text)
    } catch {
      setRecState('idle')
      speak({ text: 'Дуу бичихэд алдаа гарлаа. Дахин оролдоно уу.', warn: true })
    }
  }

  // ── Сонсох: одоогийн хариуг (бөмбөлөг хаалттай бол сүүлийн хариуг) уншина ──
  const sayText = msg && !msg.loading ? [msg.text, msg.note].filter(Boolean).join('\n') : ''
  const lastAnswer = () => (history.current.at(-1)?.a ?? '').replace(/\n?\[Карт[^\]]*\]/g, '').replace(/\nКод: [\s\S]*$/, '').trim()
  async function listen() {
    if (playing) return stopAudio()
    const sayText_ = sayText || lastAnswer()
    if (!sayText_) return speak({ text: 'Сонсох хариу алга. Эхлээд надаас асуугаарай.' })
    const a = (audioRef.current ??= new Audio())
    a.onended = () => { setPlaying(false); setPose(restPose()) }
    a.onerror = () => setPlaying(false)
    // iOS: товч дарсан агшинд тоглуулахыг нээнэ
    a.src = SILENT_WAV; a.play().catch(() => {})
    setPlaying(true); setPose('think')
    try {
      let url = ttsCache.current.get(sayText_)
      if (!url) {
        const res = await fetch('/api/admin/assistant/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: sayText_ }) })
        if (!res.ok) {
          const d = await res.json().catch(() => ({}))
          setPlaying(false); setPose(restPose())
          return speak({ text: d.error || 'Уншиж чадсангүй.', warn: true })
        }
        url = URL.createObjectURL(await res.blob())
        ttsCache.current.set(sayText_, url)
      }
      a.src = url
      await a.play()
      setPose('talk')
    } catch {
      setPlaying(false); setPose(restPose())
    }
  }

  // ── Дүр дээрх хүрэлт: товш → бичих мөр, хөдөлгөвөл → чирнэ (байрлал хадгалагдана),
  //    хөдөлгөлгүй удаан барь → ярина (тавихад илгээнэ) ──
  function pressDown(e: RPointerEvent<HTMLButtonElement>) {
    const dock = dockRef.current
    if (!dock || e.button !== 0) return
    const r = dock.getBoundingClientRect()
    dragStart.current = { px: e.clientX, py: e.clientY, left: r.left, top: r.top, w: r.width, h: r.height, moved: false }
    pressMode.current = 'none'
    e.currentTarget.setPointerCapture(e.pointerId)
    clearTimeout(holdTimer.current)
    if (canMic) holdTimer.current = setTimeout(() => {
      if (pressMode.current !== 'none') return
      pressMode.current = 'talk'
      void startMic()
    }, HOLD_MS)
  }
  function pressMove(e: RPointerEvent<HTMLButtonElement>) {
    const s = dragStart.current
    if (!s || pressMode.current === 'talk') return
    const dx = e.clientX - s.px, dy = e.clientY - s.py
    if (pressMode.current !== 'drag' && Math.hypot(dx, dy) < 8) return
    if (pressMode.current !== 'drag') { run.current++; clearTimeout(timer.current); setPose('walk') } // чирэх үед алхана
    pressMode.current = 'drag'
    s.moved = true
    clearTimeout(holdTimer.current)
    setDrag({ x: clamp(s.left + dx, 4, innerWidth - s.w - 4), y: clamp(s.top + dy, 4, innerHeight - s.h - 4) })
  }
  function pressUp() {
    clearTimeout(holdTimer.current)
    const s = dragStart.current
    dragStart.current = null
    const mode = pressMode.current
    pressMode.current = 'none'
    if (mode === 'talk') {
      dragged.current = true // дараах click-ийг (бичих мөр нээх) алгасна
      if (recState.current === 'rec') void stopAndSend()
      else cancelOnStart.current = true
      return
    }
    if (mode !== 'drag' || !s) return
    dragged.current = true
    setPose(restPose())
    setDrag(d => {
      if (d) savePrefs({ pos: { fx: d.x / Math.max(1, innerWidth - s.w), fy: d.y / Math.max(1, innerHeight - s.h) } })
      return null
    })
  }

  // Товш: бөмбөлөг нээлттэй бол хаана; үгүй бол бичих мөр шууд нээгдэнэ (доор нь Ярих · Сонсох)
  function onCharacter() {
    if (dragged.current) { dragged.current = false; return }
    if (recState.current === 'rec') return void stopAndSend()
    if (open && !prefsRef.current.sleep) return close()
    openInput()
  }

  // Хулгана дээр нь очиход гараа даллана (сул үед)
  function onHover() {
    if (open || rec !== 'idle' || prefsRef.current.sleep) return
    setPose(p => (p === 'idle' ? 'hello' : p))
    later(1400, () => setPose(p => (p === 'hello' ? restPose() : p)))
  }

  function micToggle() {
    if (recState.current === 'rec') return void stopAndSend()
    void startMic('tap')
  }

  // Эхлэл: хадгалсан тохиргоо (админ бүрт тусдаа), анх удаа бол танилцуулга
  useEffect(() => {
    const p = readPrefs(storeKey)
    prefsRef.current = p
    try {
      const h = JSON.parse(localStorage.getItem(histKey) || 'null')
      history.current = h?.day === todayUB() && Array.isArray(h.items) ? h.items.slice(-10) : []
    } catch { history.current = [] }
    setPrefs(p)
    setReady(true)
    // Танилцуулга автоматаар гарахгүй — «⋯» → «Танилцуулга»
    setPose(p.sleep ? 'sleep' : 'idle')
    return () => clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey])

  // Хуудсуудын анхааруулга: унтсан, нуугдсан, чимээгүй байсан ч гарна (нуусныг түр гаргана)
  useEffect(() => {
    function onSignal(e: Event) {
      const s = (e as CustomEvent<AssistantSignal>).detail
      if (!s?.text) return
      const p = prefsRef.current
      if (s.kind === 'info' && (p.quiet || p.sleep || p.hidden || openRef.current)) return
      e.preventDefault() // хэлснийг дуудсан талд мэдэгдэнэ
      if (p.hidden) setForceShow(true)
      const href = s.href
      speak({
        text: s.text, warn: s.kind === 'warn',
        actions: [...(href ? [{ label: 'Харах', run: () => { close(); router.push(href) } }] : []), { label: href ? 'Дараа' : 'Ойлголоо', run: close }],
      }, href ? 'notify' : undefined)
    }
    window.addEventListener(ASSISTANT_EVENT, onSignal)
    return () => window.removeEventListener(ASSISTANT_EVENT, onSignal)
  })

  // Санаачлага: админ хуудас нээхэд тухайн ажилд тус болох санал (жш олгох хуудсанд — удаан аваагүй ачаа).
  // Санал бүр өдөрт нэг л удаа, өдөрт нийт 3-аас ихгүй; ярилцаж байхад, чимээгүй/унтсан/нуусан үед гаргахгүй.
  useEffect(() => {
    if (!ready || open || prefs.quiet || prefs.sleep || prefs.hidden) return
    const key = `aicargo-asst-nudge-${userId}`
    let seen: { day: string; ids: string[] } = { day: todayUB(), ids: [] }
    try { const s = JSON.parse(localStorage.getItem(key) || 'null'); if (s?.day === todayUB()) seen = s } catch {}
    if (seen.ids.length >= 3) return
    let cancelled = false
    const t = setTimeout(async () => {
      const d = await fetch(`/api/admin/assistant/nudge?page=${encodeURIComponent(pathname)}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
      const n: { id: string; text: string; ask?: string; quick?: QuickKey } | null = d?.nudge ?? null
      if (cancelled || !n || seen.ids.includes(n.id) || openRef.current) return
      try { localStorage.setItem(key, JSON.stringify({ day: seen.day, ids: [...seen.ids, n.id] })) } catch {}
      speak({
        text: n.text,
        actions: [
          { label: 'Тийм', run: () => (n.quick ? void ask(n.quick) : n.ask ? void askAI(n.ask) : close()) },
          { label: 'Дараа', run: close },
        ],
      }, 'notify')
    }, 2500)
    return () => { cancelled = true; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, ready, prefs.quiet, prefs.sleep, prefs.hidden])

  // Сул үедээ амьд мэт: хааяа гараа даллана, бодно, томруулдаг шилээр эргэн тойрноо харна.
  // Хаалттай, сонсоогүй, унтаагүй үед л; 20–40 сек тутамд нэг үйлдэл, хэдхэн секунд үргэлжилнэ.
  useEffect(() => {
    if (open || prefs.quiet || prefs.sleep || prefs.hidden || rec !== 'idle' || drag) return
    const IDLE: AssistantPose[] = ['hello', 'think', 'search', 'hello', 'listen']
    let t1: ReturnType<typeof setTimeout>, t2: ReturnType<typeof setTimeout>
    let cur: AssistantPose | null = null // одоо явж буй сул үеийн үйлдэл
    const next = () => {
      t1 = setTimeout(() => {
        if (document.hidden) return next()
        const act = IDLE[Math.floor(Math.random() * IDLE.length)]
        setPose(p => { if (p !== 'idle') return p; cur = act; return act })
        t2 = setTimeout(() => { setPose(p => (p === act ? 'idle' : p)); cur = null; next() }, act === 'hello' ? 1800 : 2500 + Math.random() * 2500)
      }, 20000 + Math.random() * 20000)
    }
    next()
    // Зөвхөн өөрийн эхлүүлсэн үйлдлээ буцаана (жш микрофон асаахад «сонсож байна»-г хөндөхгүй)
    return () => { clearTimeout(t1); clearTimeout(t2); const c = cur; if (c) setPose(p => (p === c ? 'idle' : p)) }
  }, [open, prefs.quiet, prefs.sleep, prefs.hidden, rec, drag])

  // Цэвэрлэгээ: бичлэг, дуу, зургийн URL
  useEffect(() => () => {
    recRef.current?.cancel()
    clearTimeout(recTimer.current)
    audioRef.current?.pause()
    ttsCache.current.forEach(u => URL.revokeObjectURL(u))
    imgsRef.current.forEach(i => URL.revokeObjectURL(i.url))
  }, [])

  // Хадгалсан байрлал → пиксел (цонхны хэмжээ өөрчлөгдөхөд дахин бодно)
  const [, setVp] = useState(0)
  useEffect(() => {
    const on = () => setVp(v => v + 1)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  let dockStyle: CSSProperties | undefined
  if (drag) dockStyle = { left: drag.x, top: drag.y }
  else if (prefs.pos && dockRef.current && typeof window !== 'undefined') {
    const r = dockRef.current.getBoundingClientRect()
    dockStyle = { left: clamp(prefs.pos.fx * (innerWidth - r.width), 4, innerWidth - r.width - 4), top: clamp(prefs.pos.fy * (innerHeight - r.height), 4, innerHeight - r.height - 4) }
  }

  // Бөмбөлгийг дүрийн байрлалаас хамааруулж дээр / доор, дэлгэцэн дотор байрлуулна
  useLayoutEffect(() => {
    const dock = dockRef.current
    if (!open || !dock) return
    const r = dock.getBoundingClientRect()
    const vw = innerWidth, vh = innerHeight
    // Зөвхөн бичих мөр — нарийн; хариу, карттай үед өргөн
    const w = Math.min(msg || step != null ? 340 : 300, vw - 24)
    const left = clamp(r.left + r.width / 2 - w / 2, 12, vw - w - 12)
    const above = r.top + r.height / 2 > vh / 2
    const gap = 14 // сүүлд зай
    setBubbleStyle(above
      ? { left, right: 'auto', width: w, top: 'auto', bottom: vh - r.top + gap, maxHeight: Math.min(560, r.top - 24) }
      : { left, right: 'auto', width: w, bottom: 'auto', top: r.bottom + gap, maxHeight: Math.min(560, vh - r.bottom - 24) })
    // Яриан бөмбөлгийн сүүл — дүрийн толгой руу заана (бөмбөлгийн хүрээнээс гарахгүй)
    const tx = clamp(r.left + r.width / 2, left + 22, left + w - 22)
    setTail(above
      ? { side: 'above', style: { left: tx, top: r.top - gap - 1 } }
      : { side: 'below', style: { left: tx, top: r.bottom + gap + 1 } })
  }, [open, drag, prefs.pos, msg, step, imgs.length])

  if (!ready) return null
  const visible = !prefs.hidden || forceShow

  if (!visible) {
    return (
      <button type="button" className="asst-tab" onClick={openInput}>
        <i aria-hidden="true" />Туслах
      </button>
    )
  }

  const introStep = step != null ? intro[step] : null
  return (
    <>
      {camera && <AssistantCamera count={imgs.length} max={MAX_IMAGES} last={imgs[imgs.length - 1]?.url} onShot={f => addFiles([f])} onFiles={f => void addFiles(f)} onClose={() => setCamera(false)} />}
      {open && (
        <div className="asst-bubble" style={bubbleStyle} data-bare={!introStep && !msg ? 'true' : undefined} data-warn={msg?.warn ? 'true' : undefined} role="dialog" aria-label="Туслах"
          onKeyDown={e => { if (e.key === 'Escape') close() }}
          onDragOver={e => { if (vision) e.preventDefault() }} onDrop={e => { if (!vision) return; e.preventDefault(); void addFiles(e.dataTransfer.files) }}>
          {introStep ? (
          <div className="asst-head">
            <b>Туслах</b>
            <span className="asst-steps" aria-label={`${step! + 1}/${intro.length}`}>{intro.map((_, k) => <i key={k} className={k === step ? 'on' : ''} />)}</span>
            <button type="button" className="asst-x" onClick={close} aria-label="Хаах"><X size={16} /></button>
          </div>
          ) : msg && <button type="button" className="asst-x asst-x-float" onClick={close} aria-label="Хаах"><X size={15} /></button>}

          {(introStep || msg) && <div className="asst-body" aria-live="polite">
            {introStep ? (
              <div className="asst-intro">
                <b>{introStep.title}</b>
                {introStep.lines.length === 1 ? <p className="asst-text">{introStep.lines[0]}</p> : <ul>{introStep.lines.map(l => <li key={l}>{l}</li>)}</ul>}
              </div>
            ) : msg ? (
              <>
                {msg.q && <p className="asst-q">Та: {msg.q}</p>}
                {msg.loading ? <span className="asst-typing" aria-label="Бодож байна"><i /><i /><i /></span> : (
                  <p className="asst-text">{msg.text}</p>
                )}
                {msg.items && msg.items.length > 0 && (
                  <ul className="asst-list">
                    {msg.items.map((it, i) => <li key={i}><b>{it.title}</b>{it.value && <span>{it.value}</span>}<small>{it.sub}</small></li>)}
                  </ul>
                )}
                {msg.note && <p className="asst-note">{msg.note}</p>}
              </>
            ) : null}
          </div>}

          {introStep ? (
            <div className="asst-acts">
              {step! < intro.length - 1
                ? <><button type="button" className="btn btn-sm" onClick={() => startIntro(step! + 1)}>Дараах</button><button type="button" className="btn-ghost btn-sm" onClick={finishIntro}>Алгасах</button></>
                : <button type="button" className="btn btn-sm" onClick={finishIntro}>Эхлэх</button>}
            </div>
          ) : msg?.plan ? (
            <PlanCard plan={msg.plan} busy={busy} onChange={setPlanRows} onConfirm={() => void confirmPlan()} onCancel={cancelPlan} />
          ) : msg?.choose ? (
            <div className="asst-acts">
              <button type="button" className="btn btn-sm" onClick={() => void choose('ereen')}>Эрээнд оруулах</button>
              <button type="button" className="btn btn-sm" onClick={() => void choose('arrived')}>Ирсэн болгох</button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => speak({ text: 'Болилоо.' })}>Болих</button>
            </div>
          ) : msg?.actions ? (
            <div className="asst-acts">{msg.actions.map(a => <button key={a.label} type="button" className="btn btn-sm" onClick={a.run}>{a.label}</button>)}</div>
          ) : (
            <>
              {imgs.length > 0 ? (
                <div className="asst-imgs">
                  <div className="asst-thumbs">
                    {imgs.map((im, i) => (
                      <span key={im.url} className="asst-thumb">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={im.url} alt={`Зураг ${i + 1}`} />
                        <button type="button" onClick={() => { URL.revokeObjectURL(im.url); setImgs(prev => prev.filter(x => x !== im)) }} aria-label="Зураг хасах"><X size={11} /></button>
                      </span>
                    ))}
                  </div>
                  <div className="asst-chips">
                    <button type="button" className="asst-chip" onClick={() => void readImages('', 'ereen')}>Эрээнд оруул</button>
                    <button type="button" className="asst-chip" onClick={() => void readImages('', 'arrived')}>Ирсэн болго</button>
                    <button type="button" className="asst-chip" onClick={clearImages}>Зураг арилгах</button>
                  </div>
                </div>
              ) : null}
              <form className="asst-ask" onSubmit={e => { e.preventDefault(); setMenu(false); command(input); setInput('') }}>
                {vision && (
                  <>
                    <button type="button" className="asst-cam" onClick={openCamera} aria-label="Шошгоны зураг нэмэх" title="Шошгоны зураг (Эрээнд оруулах, Ирсэн болгох)"><Camera size={17} /></button>
                    <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => { if (e.target.files) void addFiles(e.target.files); e.target.value = '' }} />
                  </>
                )}
                <input id="asst-input" ref={inputRef} value={input} onChange={e => setInput(e.target.value)}
                  onPaste={e => { const f = Array.from(e.clipboardData.files); if (vision && f.length) { e.preventDefault(); void addFiles(f) } }}
                  placeholder={imgs.length ? 'жш: Ирсэн болго, үнэ 2500' : ai ? 'Юу ч асуугаарай…' : 'Асуулт эсвэл команд…'} autoComplete="off" aria-label="Асуулт эсвэл команд" />
                <button type="button" className="asst-more" data-on={menu ? 'true' : undefined} onClick={() => setMenu(m => !m)} aria-label="Бусад" aria-expanded={menu} title="Бэлэн асуулт, тохиргоо"><MoreHorizontal size={17} /></button>
                <button type="submit" className="asst-send" aria-label="Илгээх"><ArrowRight size={16} /></button>
              </form>
              {canMic && (
                <div className="asst-tools">
                  <button type="button" className="asst-tool" data-on={rec === 'rec' ? 'true' : undefined} disabled={rec === 'busy'} onClick={micToggle}
                    title={rec === 'rec' ? 'Дарж илгээнэ' : 'Дараад ярь, дахин дарж илгээнэ (эсвэл намайг удаан дарж ярина)'}>
                    {rec === 'rec' ? <><Square size={13} fill="currentColor" /><span>Илгээх</span><i className="asst-tool-dot" aria-hidden="true" /></> : rec === 'busy' ? <><Mic size={16} /><span>Сонсож байна…</span></> : <><Mic size={16} /><span>Ярих</span></>}
                  </button>
                  <button type="button" className="asst-tool" data-on={playing ? 'true' : undefined} onClick={() => void listen()}
                    title={playing ? 'Зогсоох' : 'Сүүлийн хариуг уншуулах'}>
                    {playing ? <><Square size={13} fill="currentColor" /><span>Зогсоох</span></> : <><Volume2 size={16} /><span>Сонсох</span></>}
                  </button>
                </div>
              )}
              {menu && (
              <div className="asst-cmds">
                {QUICK.map(x => <button key={x.key} type="button" className="asst-chip asst-chip-q" onClick={() => { setMenu(false); void ask(x.key) }}>{x.label}</button>)}
                <button type="button" className="asst-chip" onClick={newChat}>Шинэ яриа</button>
                <button type="button" className="asst-chip" onClick={sleep}>Унт</button>
                <button type="button" className="asst-chip" onClick={hide}>Нуугд</button>
                <button type="button" className="asst-chip" onClick={() => setQuiet(!prefs.quiet)}>{prefs.quiet ? 'Ердийн горим' : 'Чимээгүй'}</button>
                <button type="button" className="asst-chip" onClick={() => startIntro(0)}>Танилцуулга</button>
                {prefs.pos && <button type="button" className="asst-chip" onClick={resetPlace}>Байранд нь буцаа</button>}
              </div>
              )}
            </>
          )}
        </div>
      )}
      {open && tail && <i className="asst-tail" data-side={tail.side} data-warn={msg?.warn ? 'true' : undefined} style={tail.style} aria-hidden="true" />}
      <div ref={dockRef} className="asst-dock" data-placed={dockStyle ? 'true' : undefined} data-rec={rec === 'rec' ? 'true' : undefined} style={dockStyle}>
        {rec === 'rec' && !open && <span className="asst-rec-tip" role="status"><i aria-hidden="true" />{recVia === 'tap' ? 'Сонсож байна — над дээр дарж илгээнэ' : 'Сонсож байна — тавихад илгээнэ'}</span>}
        <button type="button" className="asst-btn" onClick={onCharacter} onPointerDown={pressDown} onPointerMove={pressMove} onPointerUp={pressUp} onPointerCancel={pressUp}
          onPointerEnter={e => { if (e.pointerType === 'mouse') onHover() }}
          onContextMenu={e => e.preventDefault()}
          aria-label={open ? 'Туслахыг хаах' : 'Туслахыг нээх'}
          title={prefs.sleep ? 'Унтаж байна, дарвал сэрнэ' : canMic ? 'Дарвал бичнэ · удаан дарж ярина · чирж зөөнө' : 'Дарвал бичнэ · чирж зөөнө'}>
          <AssistantCharacter pose={pose} />
        </button>
      </div>
    </>
  )
}
