'use client'
import Link from 'next/link'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Ticket,
  ClipboardList, PackageOpen, PackageCheck, HandCoins, History, Truck,
  Users, Megaphone, CircleHelp, Settings, Sparkles, ScrollText, SearchCheck,
  Bell, LogOut, Link2, Check, ShoppingCart, PlayCircle, CalendarClock, Ellipsis, ChevronDown, X, Gift, QrCode, Images, Receipt,
  type LucideIcon,
} from 'lucide-react'
import NavLogo from '@/app/components/NavLogo'
import ThemeToggle from '@/app/components/ThemeToggle'
import CargoSwitcher, { type SwitchCargo } from './CargoSwitcher'
import { AI_SUPPORT_ENABLED } from '@/lib/ai-feature-flag'
import { ADMIN_TUTORIALS, withVideo } from '@/lib/tutorials'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import { EMC_SLUG } from '@/lib/emc-slug'

type NavLink = { href: string; label: string; short?: string; icon: LucideIcon; count?: number; alert?: number; tuck?: boolean }

type Counts = { registered: number; ereen: number; arrived: number; batchesShipped: number; batchesArrived: number; linkNew?: number; payTodo?: number; emcBills?: number }

// Төлбөрийн хугацааны өнгө — token-оор (шөнийн горимд зохицно)
function paidInfo(paidUntil?: string | null) {
  if (!paidUntil) return null
  const d = new Date(paidUntil)
  const days = Math.floor((d.getTime() - Date.now()) / 86400000)
  const color = days < 0 ? 'var(--danger)' : days < 7 ? 'var(--orange)' : days < 30 ? 'var(--yellow)' : 'var(--green)'
  return { days, color, date: `${d.getMonth() + 1} сарын ${d.getDate()}`, short: `${d.getMonth() + 1}/${d.getDate()}` }
}

// Цэс багтахгүй үед нуух дараалал (бага нь түрүүлж «Бусад» руу)
const HIDE_ORDER = ['/admin/notify', '/admin/link-orders', '/admin/dispatch', '/admin/users', '/admin/payments', '/admin/ereen-nameless', '/admin/emc-bills']
function hidePriority(href?: string) { const i = HIDE_ORDER.indexOf(href ?? ''); return i < 0 ? -1 : i }

function isActive(pathname: string, href: string) {
  // /admin/emc нь /admin/emc/trucks-ийн угтвар — EMC-ийн «Ачаа» зөвхөн өөрийн хуудсанд идэвхтэй
  if (href === '/admin/emc') return pathname === href
  return pathname === href || pathname.startsWith(href + '/')
}

// Цэсний баруун дээд буланд жижиг улаан тоо (төлөөгүй EMC тооцоо)
function AlertDot({ n, className = '' }: { n?: number; className?: string }) {
  return n ? <sup className={`an-alert ${className}`} aria-label={`${n} төлөөгүй`}>{n > 99 ? '99+' : n}</sup> : null
}

// Утасны доод цэсний богино нэр: карго «Эрээнд ирсэн»-ийг өөр газрын нэрээр солисон бол (жш «Алтан эмээл») тэр нэр,
// «Эрээн…» гэсэн хэвээр эсвэл хэт урт бол «Эрээн»
const ereenShort = (label: string | null) => { const l = label?.trim(); return l && !/эрээн/i.test(l) && l.length <= 14 ? l : 'Эрээн' }

export default function AdminNav({
  cargoName,
  logoUrl,
  cargoSlug,
  hasGroup,
  paidUntil,
  batchEnabled,
  isStaffAdmin,
  linkOrders,
  dispatchEnabled,
  promoEnabled,
  payEnabled,
  myCargos,
  limited,
}: {
  cargoName?: string
  logoUrl?: string
  cargoSlug?: string
  hasGroup?: boolean
  paidUntil?: string | null
  batchEnabled?: boolean
  isStaffAdmin?: boolean
  // Линкээр захиалга авдаг карго
  linkOrders?: boolean
  // Ачилтын тулгалт (супер админ асаасан, туршилт)
  dispatchEnabled?: boolean
  // Промо код + шатлалтай хөнгөлөлт (туршилт)
  promoEnabled?: boolean
  // Хэрэглэгчийн QPay төлбөр (каргоны өөрийн Byl төсөл холбогдсон)
  payEnabled?: boolean
  // Нэг эзэмшигч — олон карго: эзэмшдэг каргонууд (2+ бол солих товч)
  myCargos?: SwitchCargo[]
  // Вэбийн төлбөр дууссан группийн карго: зөвхөн Эрээний агуулахын хуудсууд (lib/emc-access)
  limited?: boolean
}) {
  const pathname = usePathname()
  // Шинэ линк захиалга ирэхэд (LinkOrderAlert) цэсний тоог шинэчилнэ
  useEffect(() => {
    const refresh = () => {
      fetch('/api/admin/counts').then(r => r.ok ? r.json() : null).then(d => { if (d) setCounts(d) }).catch(() => {})
    }
    window.addEventListener('admin-counts-refresh', refresh)
    return () => window.removeEventListener('admin-counts-refresh', refresh)
  }, [])
  const router = useRouter()
  const [copied, setCopied] = useState(false)
  const [unread, setUnread] = useState(0)
  const [counts, setCounts] = useState<Counts | null>(null)
  const [arrivedLabel, setArrivedLabel] = useState<string | null>(null)
  const [ereemLabel, setEreemLabel] = useState<string | null>(null)
  const [paidOpen, setPaidOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch('/api/admin/notifications?count=1')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.count !== undefined) setUnread(d.count) })
      .catch(() => {})
    fetch('/api/admin/counts')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setCounts(d) })
      .catch(() => {})
    setMoreOpen(false)
    setSheetOpen(false)
    setPaidOpen(false)
  }, [pathname])

  // EMC тооцооны тоо: минут тутам (цонх харагдаж байвал), буцаж ирэхэд, тооцооны хуудас өөрөө мэдэгдэхэд
  const watchEmc = !!hasGroup && cargoSlug !== EMC_SLUG
  useEffect(() => {
    if (!watchEmc) return
    const set = (n: unknown) => { if (typeof n === 'number') setCounts(c => c && { ...c, emcBills: n }) }
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      fetch('/api/admin/counts?only=emc').then(r => r.ok ? r.json() : null).then(d => set(d?.emcBills)).catch(() => {})
    }
    const onCount = (e: Event) => set((e as CustomEvent).detail)
    const t = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('emc-bills-count', onCount)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('emc-bills-count', onCount) }
  }, [watchEmc])

  // Каргогийн өөрийн шошго — хуудас солигдох бүрт болон Тохиргоо хадгалагдмагц дахин татна.
  // Хоосолсон бол (null) анхдагч нэр рүү буцна.
  useEffect(() => {
    function loadLabels() {
      fetch('/api/admin/settings')
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d) { setArrivedLabel(d.arrivedLabel || null); setEreemLabel(d.ereemLabel || null) } })
        .catch(() => {})
    }
    loadLabels()
    window.addEventListener('admin-settings-saved', loadLabels)
    return () => window.removeEventListener('admin-settings-saved', loadLabels)
  }, [pathname])

  // "Бусад" цэсийг гадна дарахад хаана
  useEffect(() => {
    if (!moreOpen) return
    function onDown(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false)
    }
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setMoreOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [moreOpen])

  // Үндсэн ажлын урсгал — ачааны амьдралын мөчлөгийн дарааллаар
  // Батч горимт карго: Эрээн/Ирсэн шатгүй — Бүртгүүлсэн → УБ руу ачигдсан → Олгох → Олгосон
  const flow: NavLink[] = batchEnabled
    ? [
        { href: '/admin/registered', label: 'Бүртгүүлсэн', short: 'Бүртгэл', icon: ClipboardList, count: counts?.registered },
        { href: '/admin/batches', label: arrivedLabel || 'УБ руу ачигдсан', short: 'Ачигдсан', icon: Truck, count: counts?.batchesShipped },
        { href: '/admin/batch-handover', label: 'Ачаа олгох', short: 'Олгох', icon: HandCoins, count: counts?.batchesArrived },
        { href: '/admin/history', label: 'Олгосон', short: 'Олгосон', icon: History },
      ]
    : [
        { href: '/admin/registered', label: 'Бүртгүүлсэн', short: 'Бүртгэл', icon: ClipboardList, count: counts?.registered },
        { href: '/admin/import', label: ereemLabel || 'Эрээнд ирсэн', short: ereenShort(ereemLabel), icon: PackageOpen, count: counts?.ereen },
        { href: '/admin/arrived', label: arrivedLabel || 'Ирсэн', short: 'Ирсэн', icon: PackageCheck },
        { href: '/admin/handover', label: 'Ачаа олгох', short: 'Олгох', icon: HandCoins, count: counts?.arrived },
        { href: '/admin/history', label: 'Олгосон', short: 'Олгосон', icon: History },
      ]

  // Хоёрдогч — өдөр тутам бага хэрэглэгдэх хэсгүүд
  // tuck: QPay цэстэй каргод дунд зэргийн дэлгэцэд «Бусад» дотор орно (цэс багтахгүй болдог)
  const primaryExtra: NavLink[] = [
    ...(dispatchEnabled && !batchEnabled ? [{ href: '/admin/dispatch', label: 'Тулгалт', icon: Truck, tuck: payEnabled }] : []),
    // Группт (Эрээний агуулах) багтдаг каргод «Эрээн нэр дугааргүй» үндсэн мөрөнд, «Хэрэглэгчид» «Бусад» руу
    // «EMC тооцоо» нь «Эрээн нэр дугааргүй»-н ард, үндсэн мөрөнд — харахад амар
    ...(hasGroup ? [{ href: '/admin/ereen-nameless', label: 'Эрээн нэр дугааргүй', icon: Images }, { href: '/admin/emc-bills', label: 'EMC тооцоо', icon: Receipt, alert: counts?.emcBills }] : [{ href: '/admin/users', label: 'Хэрэглэгчид', icon: Users }]),
    // Группийн + QPay-тэй каргод цэс дүүрдэг — дунд дэлгэцэд «Линк захиалга» «Бусад» руу
    ...(linkOrders ? [{ href: '/admin/link-orders', label: 'Линк захиалга', icon: ShoppingCart, count: counts?.linkNew, tuck: payEnabled && hasGroup }] : []),
    ...(payEnabled ? [{ href: '/admin/payments', label: 'QPay төлбөр', icon: QrCode, count: counts?.payTodo }] : []),
    { href: '/admin/notify', label: 'Мэдэгдэл', icon: Megaphone, tuck: payEnabled },
  ]
  const more: NavLink[] = [
    ...(hasGroup ? [{ href: '/admin/users', label: 'Хэрэглэгчид', icon: Users }, { href: '/admin/group-search', label: 'Групп хайлт', icon: SearchCheck }] : []),
    ...(AI_SUPPORT_ENABLED ? [{ href: '/admin/ai', label: 'AI туслах', icon: Sparkles }] : []),
    { href: '/admin/faq', label: 'FAQ', icon: CircleHelp },
    ...(promoEnabled ? [{ href: '/admin/promo', label: 'Промо код', icon: Ticket }] : []),
    { href: '/admin/loyalty', label: 'Урамшуулал', icon: Gift },
    // Видео нэмэгдсэн үед л харагдана (lib/tutorials)
    ...(withVideo(ADMIN_TUTORIALS).length ? [{ href: '/admin/help', label: 'Заавар видео', icon: PlayCircle }] : []),
    { href: '/admin/settings', label: 'Тохиргоо', icon: Settings },
    ...(!isStaffAdmin ? [{ href: '/admin/audit-log', label: 'Аудит лог', icon: ScrollText }] : []),
  ]
  // emc.aicargo.mn — том багц ачааны тусдаа урсгал (трак кодгүй). Бусад каргод нөлөөлөхгүй
  if (cargoSlug === EMC_SLUG) {
    flow.splice(0, flow.length,
      { href: "/admin/emc", label: "Ачаа", short: "Ачаа", icon: PackageOpen },
      { href: "/admin/emc/trucks", label: "Машин", short: "Машин", icon: Truck },
      { href: "/admin/emc/customers", label: "Харилцагчид", short: "Харилцагч", icon: Users },
      { href: "/admin/emc/bills", label: "Тооцоо", short: "Тооцоо", icon: Receipt },
    )
    primaryExtra.splice(0, primaryExtra.length)
    // Тохиргоо: харилцагчийн footer (Facebook, WeChat QR, данс)
    flow.push({ href: "/admin/emc/settings", label: "Тохиргоо", short: "Тохиргоо", icon: Settings })
    more.splice(0, more.length, ...more.filter(l => l.href === "/admin/audit-log"))
  }
  if (limited) {
    flow.splice(0, flow.length,
      { href: '/admin/emc-bills', label: 'EMC тооцоо', icon: Receipt, alert: counts?.emcBills },
      { href: '/admin/ereen-nameless', label: 'Эрээн нэр дугааргүй', short: 'Нэр дугааргүй', icon: Images },
      { href: '/admin/billing', label: 'Вэб сунгах', icon: CalendarClock },
    )
    primaryExtra.splice(0, primaryExtra.length)
    more.splice(0, more.length)
  }
  // «Бусад», утасны «Цэс» дотор орсон цэсний анхааруулга (EMC тооцоо) гадна талд нь харагдана
  const extraAlert = primaryExtra.reduce((a, l) => a + (l.alert ?? 0), 0)
  const activeMore = more.find(l => isActive(pathname, l.href))
  const activeExtra = primaryExtra.some(l => isActive(pathname, l.href))

  // Компьютерийн цэс багтахгүй бол сүүлийн цэсүүдийг автоматаар «Бусад» руу оруулна — урт шошго
  // (жш «Нисэх каргонд ирсэн»), олон модуль, нарийн дэлгэц аль ч үед «Бусад» товч харагдсаар байна
  const navRef = useRef<HTMLElement>(null)
  const [autoHidden, setAutoHidden] = useState<string[]>([])
  const fitKey = primaryExtra.map(l => `${l.href}:${l.count ?? ''}`).join('|') + flow.map(l => `${l.label}:${l.count ?? ''}`).join('|')
  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const fit = () => {
      if (window.innerWidth <= 1100) { setAutoHidden([]); return } // таблет: CSS бүгдийг «Бусад» руу хийдэг
      nav.classList.add('an-measuring')
      const extras = Array.from(nav.querySelectorAll<HTMLElement>(':scope > .an-extra'))
      const more = nav.querySelector<HTMLElement>(':scope > .an-more')
      const right = nav.getBoundingClientRect().right - parseFloat(getComputedStyle(nav).paddingRight || '0')
      let over = (more?.getBoundingClientRect().right ?? 0) - right
      const gap = parseFloat(getComputedStyle(nav).columnGap || '0') || 0
      // Бага чухлаас нь эхэлж нууна: Мэдэгдэл → Линк захиалга → Тулгалт → Хэрэглэгчид → QPay → Эрээн нэр дугааргүй → EMC тооцоо
      const order = [...extras].sort((a, b) => hidePriority(a.dataset.href) - hidePriority(b.dataset.href))
      const hide: string[] = []
      for (const el of order) {
        if (over <= 0.5) break
        const w = el.getBoundingClientRect().width
        if (w === 0) continue // CSS-ээр нуугдсан (tuck)
        over -= w + gap; hide.push(el.dataset.href ?? '')
      }
      nav.classList.remove('an-measuring')
      setAutoHidden(prev => (prev.join() === hide.join() ? prev : hide))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(nav)
    return () => ro.disconnect()
  }, [fitKey])
  const isAuto = (href: string) => autoHidden.includes(href)
  const autoAlert = primaryExtra.some(l => l.alert && isAuto(l.href))
  const activeAuto = primaryExtra.some(l => isAuto(l.href) && isActive(pathname, l.href))

  // Утасны доод таб: урсгалын сүүлийн 4 (өдөр тутмын үйлдэл) + "Цэс"
  const mobileTabs = batchEnabled || limited ? flow : flow.slice(1)

  function copyInvite() {
    if (!cargoSlug) return
    navigator.clipboard.writeText(`https://${cargoSlug}.aicargo.mn`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function logout() {
    if (!await confirmAsync({ title: 'Гарахдаа итгэлтэй байна уу?', confirmLabel: 'Гарах', danger: false })) return
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/')
  }

  const paid = paidInfo(paidUntil)

  return (
    <header className="an">
      <div className="an-top header-accent">
        <Link href={limited ? '/admin/emc-bills' : batchEnabled ? '/admin/batches' : '/admin/import'} className="an-logo">
          <NavLogo name={cargoName} logoUrl={logoUrl} />
        </Link>
        {myCargos && myCargos.length > 1 && <CargoSwitcher cargos={myCargos} currentSlug={cargoSlug} />}
        <div className="an-actions">
          {paid && (
            <div style={{ position: 'relative' }}>
              <button
                className="an-act an-paid"
                onClick={() => setPaidOpen(o => !o)}
                aria-expanded={paidOpen}
                style={{ ['--c' as string]: paid.color }}
                title="Вэбсайтын төлбөрийн хугацаа"
              >
                <CalendarClock size={18} strokeWidth={2.2} />
                <span>{paid.days < 0 ? 'Төлбөр дууссан' : <>{paid.short}<em className="an-paid-until"> хүртэл</em></>}</span>
              </button>
              {paidOpen && (
                <>
                  <div onClick={() => setPaidOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 998 }} />
                  <div className="popover" style={{ padding: '0.85rem 1rem', minWidth: 230 }}>
                    <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--muted)', lineHeight: 1.5 }}>
                      Таны вэбсайтын төлбөр<br />
                      <strong style={{ color: 'var(--text)', fontSize: 'var(--fs-base)' }}>{paid.date} хүртэл</strong> төлөгдсөн
                    </p>
                    <p style={{ marginTop: '0.35rem', fontSize: 'var(--fs-md)', fontWeight: 700, color: paid.color }}>
                      {paid.days >= 0 ? `${paid.days} өдөр үлдсэн` : `${-paid.days} өдөр хэтэрсэн`}
                    </p>
                    <Link href="/admin/billing" onClick={() => setPaidOpen(false)} className="btn" style={{ marginTop: '0.7rem', width: '100%', padding: '0.45rem 0.8rem', fontSize: 'var(--fs-sm)' }}>
                      Сунгах · төлбөр хэрхэн тооцогдох
                    </Link>
                  </div>
                </>
              )}
            </div>
          )}
          {cargoSlug && !limited && (
            <button className="an-act an-hide-sm" onClick={copyInvite} title="Хэрэглэгчдэд илгээх урилгын линк хуулах" aria-label="Урилгын линк хуулах">
              {copied ? <Check size={18} strokeWidth={2.2} style={{ color: 'var(--green)' }} /> : <Link2 size={18} strokeWidth={2} />}
              <span>{copied ? 'Хуулсан' : 'Урилга'}</span>
            </button>
          )}
          <ThemeToggle labeled />
          {!limited && <Link href="/admin/notifications" className="an-act" aria-label={`Мэдэгдэл${unread ? ` (${unread} уншаагүй)` : ''}`} title="Мэдэгдэл">
            <Bell size={18} strokeWidth={2} />
            {unread > 0 && <b className="an-act-badge">{unread > 99 ? '99+' : unread}</b>}
            <span>Мэдэгдэл</span>
          </Link>}
          <i className="an-act-sep" aria-hidden />
          <button className="an-act" onClick={logout} title="Гарах" aria-label="Гарах">
            <LogOut size={18} strokeWidth={2} />
            <span>Гарах</span>
          </button>
        </div>
      </div>

      {/* ── Desktop / tablet цэс ── */}
      <nav ref={navRef} className="an-nav" aria-label="Админ цэс">
        <div className="an-flow">
          {flow.map(l => {
            const on = isActive(pathname, l.href)
            const Icon = l.icon
            return (
              <Link key={l.href} href={l.href} className={`an-link${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}>
                <Icon size={15} strokeWidth={2.2} />
                <span className="an-lbl-full">{l.label}</span>
                <span className="an-lbl-short">{l.short ?? l.label}</span>
                {!!l.count && <span className="an-count">{l.count > 999 ? '999+' : l.count}</span>}
                <AlertDot n={l.alert} />
              </Link>
            )
          })}
        </div>
        {!limited && <span className="an-sep" aria-hidden />}
        {primaryExtra.map(l => {
          const on = isActive(pathname, l.href)
          const Icon = l.icon
          return (
            <Link key={l.href} href={l.href} className={`an-link an-extra${l.tuck ? ' an-tuck' : ''}${isAuto(l.href) ? ' an-autohide' : ''}${on ? ' on' : ''}`} data-href={l.href} aria-current={on ? 'page' : undefined}>
              <Icon size={15} strokeWidth={2.2} />{l.label}
              {!!l.count && <span className="an-count">{l.count > 99 ? '99+' : l.count}</span>}
              <AlertDot n={l.alert} />
            </Link>
          )
        })}
        {!limited && <div ref={moreRef} className="an-more" style={{ position: 'relative', flexShrink: 0 }}>
          <button className={`an-link${activeMore || activeAuto ? ' on' : ''}${activeExtra ? ' on-tablet' : ''}`} onClick={() => setMoreOpen(o => !o)} aria-expanded={moreOpen} aria-haspopup="menu">
            {activeMore ? <><activeMore.icon size={15} strokeWidth={2.2} />{activeMore.label}</> : <><Ellipsis size={15} strokeWidth={2.2} />Бусад</>}
            <ChevronDown size={14} strokeWidth={2.2} style={{ transition: 'transform .15s', transform: moreOpen ? 'rotate(180deg)' : 'none' }} />
            <AlertDot n={extraAlert} className={autoAlert ? '' : 'an-alert-tablet'} />
          </button>
          {moreOpen && (
            <div className="popover" role="menu" style={{ left: 'auto', right: 0 }}>
              {/* Таблетад "Хэрэглэгчид/Мэдэгдэл" энд орно (CSS-ээр) */}
              {primaryExtra.map(l => {
                const Icon = l.icon
                return (
                  <Link key={l.href} href={l.href} role="menuitem" className={`popover-item an-more-extra${l.tuck ? ' an-tuck' : ''}${isAuto(l.href) ? ' an-autoshow' : ''}${isActive(pathname, l.href) ? ' active' : ''}`}>
                    <Icon size={16} strokeWidth={2} />{l.label}
                    {!!(l.count || l.alert) && <span className={`an-count${l.alert ? ' bad' : ''}`}>{l.count || l.alert}</span>}
                  </Link>
                )
              })}
              <div className={`popover-sep an-more-extra${autoHidden.length ? ' an-autoshow' : ''}`} />
              {more.map(l => {
                const Icon = l.icon
                return (
                  <Link key={l.href} href={l.href} role="menuitem" className={`popover-item${isActive(pathname, l.href) ? ' active' : ''}`}>
                    <Icon size={16} strokeWidth={2} />{l.label}
                  </Link>
                )
              })}
            </div>
          )}
        </div>}
      </nav>

      {/* ── Утасны доод таб ── */}
      <nav className="an-tabbar" aria-label="Админ цэс (утас)">
        {mobileTabs.map(l => {
          const on = isActive(pathname, l.href)
          const Icon = l.icon
          return (
            <Link key={l.href} href={l.href} className={`an-tab${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}>
              <span className="an-tab-icon">
                <Icon size={20} strokeWidth={on ? 2.4 : 2} />
                {!!(l.count || l.alert) && <span className={`an-tab-count${l.alert ? ' bad' : ''}`}>{(l.count || l.alert)! > 99 ? '99+' : l.count || l.alert}</span>}
              </span>
              {l.short ?? l.label}
            </Link>
          )
        })}
        {!limited && <button className={`an-tab${sheetOpen ? ' on' : ''}`} onClick={() => setSheetOpen(true)}>
          <span className="an-tab-icon"><Ellipsis size={20} strokeWidth={2} />{extraAlert > 0 && <span className="an-tab-count bad">{extraAlert > 99 ? '99+' : extraAlert}</span>}</span>
          Цэс
        </button>}
      </nav>

      {sheetOpen && (
        <div className="an-sheet-bg" onClick={() => setSheetOpen(false)}>
          <div className="an-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Цэс">
            <div className="an-sheet-head">
              <strong>Цэс</strong>
              <button className="icon-btn" onClick={() => setSheetOpen(false)} aria-label="Хаах"><X size={18} /></button>
            </div>
            <div className="an-sheet-label">Ачааны урсгал</div>
            <div className="an-sheet-grid">
              {flow.map(l => {
                const Icon = l.icon
                return (
                  <Link key={l.href} href={l.href} className={`an-sheet-item${isActive(pathname, l.href) ? ' on' : ''}`}>
                    <Icon size={18} strokeWidth={2} /><span>{l.label}</span>
                    {!!l.count && <span className="an-count">{l.count}</span>}
                  </Link>
                )
              })}
            </div>
            <div className="an-sheet-label">Удирдлага</div>
            <div className="an-sheet-grid">
              {[...primaryExtra, ...more].map(l => {
                const Icon = l.icon
                return (
                  <Link key={l.href} href={l.href} className={`an-sheet-item${isActive(pathname, l.href) ? ' on' : ''}`}>
                    <Icon size={18} strokeWidth={2} /><span>{l.label}</span>
                    {!!l.alert && <span className="an-count bad">{l.alert}</span>}
                  </Link>
                )
              })}
              {cargoSlug && (
                <button className="an-sheet-item" onClick={copyInvite}>
                  {copied ? <Check size={18} style={{ color: 'var(--green)' }} /> : <Link2 size={18} strokeWidth={2} />}
                  <span>{copied ? 'Хуулагдлаа' : 'Урилгын линк'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
