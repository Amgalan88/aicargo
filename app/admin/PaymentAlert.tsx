'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Truck, X } from 'lucide-react'
import { assistantSay } from '@/lib/assistant-bus'
import { deliveryReminder, type TodoPayment } from '@/lib/delivery-remind'

// QPay-ээр төлсөн хүргэлтийн захиалга ирмэгц баруун дээд буланд мэдэгдэнэ. Админ эзгүй байхад ирснийг ч орж ирэхэд нь харуулна:
// харсан захиалгыг энэ төхөөрөмж санана. Туслах асаалттай бол хүргэлтийг сануулна (lib/delivery-remind).
const POLL_MS = 20_000
const SEEN = 'aicargo-pay-seen', SAID = 'aicargo-pay-said'
const PAGE = '/admin/payments'

const read = <T,>(key: string): T[] => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const write = (key: string, v: unknown[]) => { try { localStorage.setItem(key, JSON.stringify(v.slice(-300))) } catch {} }

export default function PaymentAlert({ remind }: { remind: boolean }) {
  const pathname = usePathname()
  const onPage = pathname.startsWith(PAGE)
  const [items, setItems] = useState<TodoPayment[]>([])
  const [seen, setSeen] = useState<number[]>([])

  useEffect(() => {
    let stop = false, busy = false, known = ''
    async function poll() {
      if (stop || busy || document.hidden) return
      busy = true
      try {
        const res = await fetch('/api/admin/payments/todo?check=1')
        if (!res.ok || stop) return
        const list: TodoPayment[] = (await res.json()).items
        setSeen(read<number>(SEEN))
        setItems(list)
        const ids = list.map(p => p.id).join()
        if (ids !== known) { known = ids; window.dispatchEvent(new Event('admin-counts-refresh')) }
        if (!remind) return
        const said = read<string>(SAID)
        const r = deliveryReminder(list, said)
        // Туслах ярилцаж байвал хэлэхгүй — дараагийн шалгалтаар дахин оролдоно
        if (r && assistantSay({ kind: 'info', text: r.text, href: PAGE })) write(SAID, [...said, ...r.keys])
      } catch {} finally { busy = false }
    }
    const first = setTimeout(poll, 1500)
    const t = setInterval(poll, POLL_MS)
    const onVisible = () => { if (!document.hidden) poll() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { stop = true; clearTimeout(first); clearInterval(t); document.removeEventListener('visibilitychange', onVisible) }
  }, [remind])

  const fresh = items.filter(p => !seen.includes(p.id))
  const close = () => { const next = [...new Set([...read<number>(SEEN), ...items.map(p => p.id)])]; write(SEEN, next); setSeen(next) }
  // Жагсаалтаа нээсэн бол харсанд тооцно
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (onPage && fresh.length) close() }, [onPage, fresh.length])

  if (!fresh.length || onPage) return null
  const review = fresh.every(p => p.status === 'REVIEW')
  return (
    <div className="loa" role="status" aria-live="polite">
      <span className="loa-ic"><Truck size={18} strokeWidth={2.2} /><i aria-hidden /></span>
      <div className="loa-body">
        <b>{review ? 'QPay төлбөр шалгах' : 'Шинэ хүргэлт'}</b>
        <span>{fresh.length > 1 ? `${fresh.length} захиалга` : [fresh[0].userName, fresh[0].address].filter(Boolean).join(' · ')}</span>
      </div>
      <Link href={PAGE} className="loa-go" onClick={close}>Харах</Link>
      <button type="button" className="loa-x" aria-label="Хаах" onClick={close}><X size={16} /></button>
    </div>
  )
}
