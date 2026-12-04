// Туслахын хүргэлтийн сануулга: өдөрт нэг удаа нийт тоо, гарах цаг болоход (1 цагийн өмнөөс) дахин нэг удаа.
import { departParts } from './delivery-time'

export interface TodoPayment { id: number; userName: string; status: string; address: string | null; departAt: string | null }

const SOON_MS = 3600_000

/** Хэлэх зүйлгүй бол null. keys — хэлсний дараа санах түлхүүрүүд */
export function deliveryReminder(items: TodoPayment[], said: string[], now = new Date()): { text: string; keys: string[] } | null {
  const list = items.filter(p => p.status === 'TO_DELIVER')
  if (!list.length) return null
  const day = `day:${new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10)}`
  const left = (p: TodoPayment) => (p.departAt ? new Date(p.departAt).getTime() - now.getTime() : Infinity)
  const soon = list.filter(p => left(p) > 0 && left(p) <= SOON_MS)
  const fresh = soon.filter(p => !said.includes(`soon:${p.id}`))
  if (fresh.length) {
    const at = departParts(soon.map(p => p.departAt!).sort()[0], now).time
    return { text: `${at}-д хүргэлт гарна. ${soon.length} захиалга бэлдээрэй.`, keys: [day, ...soon.map(p => `soon:${p.id}`)] }
  }
  if (said.includes(day)) return null
  const late = list.filter(p => left(p) <= 0).length
  return { text: `Хүргэх ${list.length} захиалга байна.${late ? ` ${late} нь гарах цагаасаа хоцорсон.` : ''}`, keys: [day] }
}
