// Хэрэглэгч ачааныхаа төлбөрийг QPay-ээр (каргоны ӨӨРИЙН Byl төсөл рүү) төлнө: өөрөө авах эсвэл хүргүүлэх.
// Мөнгө ормогц ачаа «Олгосон» болно (performHandover — баримт, урамшуулал админы олголттой адил).
// Webhook болон «шалгах» хоёулаа settleCustomerInvoice дуудна — хэд дуудсан ч нэг л удаа олгоно (requestKey).
// Төлөх хооронд үнэ/төлөв нь өөрчлөгдсөн бол олгохгүй, REVIEW болгож админ шийднэ — орсон мөнгө хэзээ ч алдагдахгүй.
import { prisma } from '@/lib/prisma'
import { cargoBylAccount, createInvoice, getInvoice } from '@/lib/byl'
import { deliveryFeeFor, type DeliveryRate } from '@/lib/delivery-fee'
import { nextDeparture } from '@/lib/delivery-time'
import { LoyaltyError, performHandover, quoteHandover } from '@/lib/loyalty'

export type PayKind = 'PICKUP' | 'DELIVERY'
export interface PayItem { id: number; trackCode: string; description: string | null; price: number; deliveryFee: number | null }
export interface PaySettings extends DeliveryRate { enabled: boolean; deliveryTimes: string }

const REUSE_MS = 20 * 3600_000 // Byl нэхэмжлэх 24 цаг хүчинтэй
const MAX_PER_DAY = 20
// Мөнгө орж болох төлөвүүд: CANCELLED-ийн хуучин холбоосоор ч төлж болно. PAID = олголт нь дуусаагүй (дахин оролдоно)
const OPEN = ['PENDING', 'CANCELLED', 'PAID']

export class PayError extends Error {
  constructor(message: string, public status = 400, public details?: Record<string, unknown>) { super(message) }
}

export async function getPaySettings(cargoId: number): Promise<PaySettings> {
  const s = await prisma.customerPaySettings.findUnique({ where: { cargoId }, select: { enabled: true, deliveryFee: true, deliveryPct: true, deliveryTimes: true } })
  return s ?? { enabled: false, deliveryFee: null, deliveryPct: 0, deliveryTimes: '' }
}

/** Хэрэглэгчид харагдах тохиргоо. Түлхүүргүй эсвэл унтраалттай карго → null */
export async function customerPayFor(cargo: { id: number; slug: string }): Promise<PaySettings | null> {
  if (!cargoBylAccount(cargo.slug)) return null
  const s = await getPaySettings(cargo.id)
  return s.enabled ? s : null
}

export async function createCustomerPayment(args: {
  user: { id: number; name: string; phone: string }
  cargo: { id: number; slug: string; name: string }
  kind: PayKind; shipmentIds: number[]; address?: string; phone?: string; expectedTotal?: number
}): Promise<{ id: number; url: string }> {
  const { user, cargo, kind, shipmentIds } = args
  const acc = cargoBylAccount(cargo.slug)
  const cfg = await customerPayFor(cargo)
  if (!acc || !cfg) throw new PayError('Онлайн төлбөр идэвхгүй байна', 403)
  if (!shipmentIds.length) throw new PayError('Ачаагаа сонгоно уу')
  const address = kind === 'DELIVERY' ? (args.address ?? '').trim().slice(0, 300) : null
  const phone = (args.phone ?? '').trim() || user.phone
  if (kind === 'DELIVERY') {
    if (cfg.deliveryFee == null) throw new PayError('Хүргэлт идэвхгүй байна', 403)
    if (!address || address.length < 5) throw new PayError('Хүргүүлэх хаягаа бичнэ үү')
    if (!/^\d{8}$/.test(phone)) throw new PayError('Утасны дугаар 8 оронтой байна')
  }

  // Өмнөх нэхэмжлэх нь аль хэдийн төлөгдсөн байж болзошгүй — давхар төлүүлэхгүй
  if ((await refreshCustomerPayments(user.id, cargo.id)) > 0) throw new PayError('Таны өмнөх төлбөр орсон байна. Жагсаалтаа шалгана уу', 409, { paid: true })

  // Мөнгө нь орсон ч админ шийдээгүй байгаа ачаанд дахин төлүүлэхгүй
  const stuck = await prisma.customerPayment.findMany({ where: { userId: user.id, cargoId: cargo.id, status: { in: ['PAID', 'REVIEW'] } }, select: { items: true } })
  if (stuck.some(p => (p.items as unknown as PayItem[]).some(i => shipmentIds.includes(i.id)))) throw new PayError('Энэ ачааны төлбөр орсон, карго шалгаж байна', 409, { paid: true })

  const rows = await prisma.shipment.findMany({
    where: { id: { in: shipmentIds }, userId: user.id, cargoId: cargo.id, status: 'ARRIVED', batchId: null, adminPrice: { gt: 0 } },
    select: { id: true, trackCode: true, description: true, adminNote: true, adminPrice: true, deliveryFee: true }, orderBy: { id: 'asc' },
  })
  if (rows.length !== shipmentIds.length) throw new PayError('Ачааны мэдээлэл өөрчлөгдсөн байна. Хуудсаа шинэчилнэ үү', 409, { stale: true })

  const quote = await quoteHandover(prisma, { cargoId: cargo.id, actor: { id: user.id, name: user.name, phone: null }, shipmentIds: rows.map(r => r.id) })
  const expectedNet = Object.fromEntries(quote.groups.map(g => [g.ownerKey, g.quote.netMnt]))
  const goodsMnt = Math.round(Object.values(expectedNet).reduce((s, n) => s + n, 0))
  const items: PayItem[] = rows.map(r => ({
    id: r.id, trackCode: r.trackCode, description: [r.description?.trim(), r.adminNote?.trim()].filter(Boolean).join(' · ') || null,
    price: Number(r.adminPrice), deliveryFee: r.deliveryFee,
  }))
  // Хөнгөлөлттэй бол хувийг хөнгөлсөн дүнгээс бодно
  const ratio = goodsMnt / items.reduce((s, i) => s + i.price, 0)
  const deliveryMnt = kind === 'DELIVERY' ? deliveryFeeFor(items.map(i => ({ ...i, price: i.price * ratio })), cfg) : 0
  const amount = goodsMnt + deliveryMnt
  if (amount <= 0) throw new PayError('Төлөх дүн алга')
  // Хэрэглэгчийн дэлгэцэд харагдсан дүнгээс өөр дүн нэхэмжлэхгүй
  if (args.expectedTotal !== undefined && args.expectedTotal !== amount) throw new PayError(`Төлөх дүн ${amount.toLocaleString('en-US')}₮ болж шинэчлэгдлээ. Шалгаад дахин дарна уу`, 409, { total: amount, fee: deliveryMnt })

  const pending = await prisma.customerPayment.findMany({ where: { userId: user.id, cargoId: cargo.id, status: 'PENDING' }, orderBy: { id: 'desc' } })
  const key = (p: { kind: string; amount: number; address: string | null; phone: string; items: unknown }) =>
    JSON.stringify([p.kind, p.amount, p.address, p.phone, (p.items as unknown as PayItem[]).map(i => i.id)])
  const same = pending.find(p => p.url && Date.now() - p.createdAt.getTime() < REUSE_MS && key(p) === key({ kind, amount, address, phone, items }))
  if (same) return { id: same.id, url: same.url! }

  const today = await prisma.customerPayment.count({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 86_400_000) } } })
  if (today >= MAX_PER_DAY) throw new PayError('Өнөөдөр хэт олон удаа оролдсон байна. Каргодоо хандана уу', 429)

  if (pending.length) await prisma.customerPayment.updateMany({ where: { id: { in: pending.map(p => p.id) }, status: 'PENDING' }, data: { status: 'CANCELLED' } })
  const p = await prisma.customerPayment.create({
    data: {
      cargoId: cargo.id, userId: user.id, userName: user.name, phone, kind, address,
      items: items as unknown as object[], expectedNet, goodsMnt, deliveryMnt, amount,
    },
    select: { id: true },
  })
  const inv = await createInvoice({
    amount,
    description: `${cargo.name} · ${items.length} ачаа${deliveryMnt ? ' + хүргэлт' : ''} · №${p.id}`,
    clientReferenceId: `aicargo-pay-${p.id}`,
  }, acc)
  await prisma.customerPayment.update({ where: { id: p.id }, data: { bylInvoiceId: inv.id, url: inv.url } })
  return { id: p.id, url: inv.url }
}

export type SettleCustomer = 'unknown' | 'unpaid' | 'mismatch' | 'already' | 'done' | 'review'

/** Нэхэмжлэх төлөгдсөн бол ачааг олгоно. Түр зуурын алдаанд throw — webhook дахин ирж, эсвэл дараагийн шалгалт үргэлжлүүлнэ. */
export async function settleCustomerInvoice(invoiceId: number): Promise<SettleCustomer> {
  const p = await prisma.customerPayment.findUnique({ where: { bylInvoiceId: invoiceId } })
  if (!p) return 'unknown'
  if (!OPEN.includes(p.status)) return 'already'
  const cargo = await prisma.cargo.findUnique({ where: { id: p.cargoId }, select: { slug: true } })
  const acc = cargoBylAccount(cargo?.slug)
  if (!acc) throw new Error(`customer pay ${p.id}: Byl түлхүүр алга (${cargo?.slug})`)

  if (p.status !== 'PAID') {
    const inv = await getInvoice(invoiceId, acc)
    if (inv.status !== 'paid') return 'unpaid'
    if (Math.round(Number(inv.amount)) !== p.amount) {
      console.error('byl customer amount mismatch', invoiceId, inv.amount, p.amount)
      return 'mismatch'
    }
    await prisma.customerPayment.updateMany({ where: { id: p.id, status: { in: ['PENDING', 'CANCELLED'] } }, data: { status: 'PAID', paidAt: new Date(inv.updated_at || Date.now()) } })
  }

  const items = p.items as unknown as PayItem[]
  let problem: string | null = null
  try {
    const r = await performHandover(prisma, {
      cargoId: p.cargoId, actor: { id: p.userId, name: `${p.userName} · QPay`, phone: null },
      shipmentIds: items.map(i => i.id), requestKey: `qpay-payment-${p.id}`, expectedNet: p.expectedNet as Record<string, number>,
    })
    if (r.count !== items.length) problem = r.count ? `${items.length} ачааны ${r.count} нь л олгогдов, бусад нь өмнө нь олгогдсон байна` : 'Ачаа төлбөр орохоос өмнө олгогдсон эсвэл төлөв нь өөрчлөгдсөн байна'
  } catch (e) {
    if (!(e instanceof LoyaltyError)) throw e
    problem = 'Төлөх хооронд ачааны үнэ эсвэл төлөв өөрчлөгдсөн тул олгогдоогүй'
  }

  const status = problem ? 'REVIEW' : p.kind === 'DELIVERY' ? 'TO_DELIVER' : 'DONE'
  const departAt = status === 'TO_DELIVER' ? nextDeparture((await getPaySettings(p.cargoId)).deliveryTimes) : null
  const claim = await prisma.customerPayment.updateMany({ where: { id: p.id, status: 'PAID' }, data: { status, note: problem, departAt } })
  if (claim.count !== 1) return 'already'
  await prisma.adminAuditLog.create({
    data: {
      cargoId: p.cargoId, userId: p.userId, userName: p.userName, action: problem ? 'customer-pay:review' : 'customer-pay:paid',
      detail: [`QPay ₮${p.amount.toLocaleString('en-US')}`, `${items.length} ачаа`, p.deliveryMnt ? 'хүргэлттэй' : 'өөрөө авсан', p.phone, problem].filter(Boolean).join(' · '),
    },
  }).catch(e => console.error('customer pay audit', e))
  return problem ? 'review' : 'done'
}

/** Webhook хоцорсон үед: хэрэглэгчийн сүүлийн нэхэмжлэхүүдийг Byl-ээс шалгана. Шинээр орсон төлбөрийн тоо. */
export async function refreshCustomerPayments(userId: number, cargoId: number): Promise<number> {
  const list = await prisma.customerPayment.findMany({
    where: { userId, cargoId, status: { in: OPEN }, bylInvoiceId: { not: null }, createdAt: { gt: new Date(Date.now() - 2 * 86_400_000) } },
    orderBy: { id: 'desc' }, take: 4, select: { bylInvoiceId: true },
  })
  const results = await Promise.all(list.map(p => settleCustomerInvoice(p.bylInvoiceId!).catch(e => { console.error('customer pay refresh', p.bylInvoiceId, e); return 'unpaid' as const })))
  return results.filter(r => r === 'done' || r === 'review').length
}

/** Webhook ирээгүй ч төлсөн захиалга админд хүрнэ: каргоны төлөгдөөгүй нэхэмжлэхүүдийг ээлжлэн Byl-ээс шалгана.
 *  updatedAt = сүүлд шалгасан цаг: сүүлийн нэг цагийнхыг минут тутам, хуучныг 30 минут тутам, нэг удаад 5-ыг. */
export async function sweepCustomerPayments(cargoId: number, now = Date.now()): Promise<void> {
  const ago = (ms: number) => new Date(now - ms)
  const due = await prisma.customerPayment.findMany({
    where: {
      cargoId, status: { in: OPEN }, bylInvoiceId: { not: null },
      OR: [
        { createdAt: { gt: ago(3600_000) }, updatedAt: { lt: ago(60_000) } },
        { createdAt: { gt: ago(7 * 86_400_000), lte: ago(3600_000) }, updatedAt: { lt: ago(1800_000) } },
      ],
    },
    orderBy: { id: 'desc' }, take: 5, select: { id: true, bylInvoiceId: true, updatedAt: true },
  })
  await Promise.all(due.map(async p => {
    // Олон админ зэрэг нээлттэй байсан ч нэг нь л шалгана
    const claim = await prisma.customerPayment.updateMany({ where: { id: p.id, updatedAt: p.updatedAt }, data: { updatedAt: new Date(now) } })
    if (claim.count) await settleCustomerInvoice(p.bylInvoiceId!)
  }).map(t => t.catch(e => console.error('customer pay sweep', cargoId, e))))
}
