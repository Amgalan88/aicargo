// Төлбөртэй карго нээх: худалдан авалт (CargoPurchase) → төлбөр → карго үүсгэх.
// Карго нь төлбөр орсны ДАРАА л үүснэ. QPay (Byl) — webhook эсвэл «шалгах» хоёрын аль нь түрүүлсэн нь нэг л удаа үүсгэнэ.
// Данс — эзэмшигч «Төлбөр төлсөн» → super admin баталгаажуулна.
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { createInvoice, getInvoice } from '@/lib/byl'
import { PERIOD_DAYS, formatBillingDate } from '@/lib/billing'
import { COPY_FIELDS } from '@/lib/multi-cargo'

export const HOLD_QPAY_MS = 30 * 60_000 // хаяг/утсыг QPay төлөх хооронд түр захиална
export const HOLD_BANK_MS = 48 * 3600_000 // дансаар шилжүүлэх хооронд
const DAY_MS = 86_400_000

export type PurchaseStatus = 'PENDING' | 'AWAITING_APPROVAL' | 'DONE' | 'EXPIRED' | 'CONFLICT' | 'REJECTED'
export const newSecret = () => crypto.randomBytes(24).toString('hex')

// Төлбөр хүлээж буй (хугацаа нь дуусаагүй) эсвэл баталгаажуулалт хүлээж буй худалдан авалт хаяг/утсыг эзэлнэ
const activeHold = (now: Date) => ({
  OR: [
    { status: 'AWAITING_APPROVAL' },
    { status: 'PENDING', expiresAt: { gt: now } },
  ],
})

export async function slugHeld(slug: string, exceptId?: number): Promise<boolean> {
  const p = await prisma.cargoPurchase.findFirst({ where: { slug, ...activeHold(new Date()), ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } })
  return !!p
}

export async function phoneHeld(phone: string, exceptId?: number): Promise<boolean> {
  const p = await prisma.cargoPurchase.findFirst({ where: { phone, kind: 'SIGNUP', ...activeHold(new Date()), ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } })
  return !!p
}

/** Byl-д нэхэмжлэх үүсгэж худалдан авалтад холбоно. Алдаа гарвал throw. */
export async function attachQpayInvoice(p: { id: number; amount: number; cargoName: string; slug: string; kind: string }) {
  const inv = await createInvoice({
    amount: p.amount,
    description: `AiCargo карго нээх · ${p.cargoName} (${p.slug}.aicargo.mn) · эхний ${PERIOD_DAYS} хоног багтсан`,
    clientReferenceId: `aicargo-cp-${p.id}`,
    dueDate: new Date(Date.now() + 2 * 3600_000),
  })
  await prisma.cargoPurchase.update({ where: { id: p.id }, data: { bylInvoiceId: inv.id, url: inv.url } })
  return inv
}

export type FulfillResult = { result: 'done' | 'already' | 'conflict'; cargoId?: number; reason?: string }

/** Төлбөр орсон худалдан авалтаас каргог НЭГ л удаа үүсгэнэ. Хаяг/утас давхацвал CONFLICT. */
export async function fulfillPurchase(id: number, paidAt: Date, actor?: { id: number; name: string }): Promise<FulfillResult> {
  try {
    return await prisma.$transaction(async tx => {
      const [p] = await tx.$queryRaw<{ id: number; status: string }[]>`SELECT id, status FROM "CargoPurchase" WHERE id = ${id} FOR UPDATE`
      if (!p) throw new Error('purchase not found')
      if (!['PENDING', 'AWAITING_APPROVAL', 'EXPIRED'].includes(p.status)) return { result: 'already' as const }
      const pu = await tx.cargoPurchase.findUniqueOrThrow({ where: { id } })

      const conflict = async (reason: string) => {
        await tx.cargoPurchase.update({ where: { id }, data: { status: 'CONFLICT', paidAt, note: reason, ...(actor ? { decidedById: actor.id, decidedByName: actor.name } : {}) } })
        console.error(JSON.stringify({ cargoPurchase: 'conflict', id, reason }))
        return { result: 'conflict' as const, reason }
      }
      if (await tx.cargo.findUnique({ where: { slug: pu.slug }, select: { id: true } })) return conflict(`${pu.slug} хаяг өөр каргод очсон`)
      if (pu.kind === 'SIGNUP' && pu.phone && await tx.user.findUnique({ where: { phone: pu.phone }, select: { id: true } })) return conflict(`${pu.phone} утас бүртгэлтэй болсон`)

      const paidUntil = new Date(paidAt.getTime() + PERIOD_DAYS * DAY_MS)
      const amount = Number(pu.amount)
      const via = pu.method === 'BANK' ? 'данс' : 'QPay'
      let cargoId: number, userId: number, userName: string

      if (pu.kind === 'SIGNUP') {
        const cargo = await tx.cargo.create({
          data: {
            name: pu.cargoName, slug: pu.slug, ereemReceiver: '', ereemPhone: '', ereemAddress: '',
            paidUntil, aiEnabled: false, searchByPhone: pu.searchByPhone, notificationsEnabled: pu.notificationsEnabled,
            ...(pu.logoUrl ? { logoUrl: pu.logoUrl } : {}),
          },
          select: { id: true },
        })
        const admin = await tx.user.create({
          data: { name: pu.adminName ?? pu.cargoName, phone: pu.phone!, phoneVerifiedAt: new Date(), password: pu.passwordHash!, role: 'ADMIN', cargoId: cargo.id },
          select: { id: true, name: true },
        })
        cargoId = cargo.id; userId = admin.id; userName = admin.name
      } else {
        const owner = await tx.user.findUniqueOrThrow({ where: { id: pu.ownerUserId! }, select: { id: true, name: true } })
        const from = pu.copySettings && pu.fromCargoId ? await tx.cargo.findUnique({ where: { id: pu.fromCargoId }, select: COPY_FIELDS }) : null
        const cargo = await tx.cargo.create({
          data: {
            name: pu.cargoName, slug: pu.slug, ereemReceiver: '', ereemPhone: '', ereemAddress: '',
            ...(from ? { ...from, ereemAddresses: from.ereemAddresses ?? undefined, priceWeightTiers: from.priceWeightTiers ?? undefined } : {}),
            paidUntil, aiEnabled: false,
          },
          select: { id: true },
        })
        await tx.cargoOwner.create({ data: { userId: owner.id, cargoId: cargo.id } })
        if (from && pu.fromCargoId) {
          const faqs = await tx.faq.findMany({ where: { cargoId: pu.fromCargoId }, select: { question: true, answer: true, order: true } })
          if (faqs.length) await tx.faq.createMany({ data: faqs.map(f => ({ ...f, cargoId: cargo.id })) })
          await tx.adminAuditLog.create({ data: { cargoId: pu.fromCargoId, userId: owner.id, userName: owner.name, action: 'cargo:open-another', detail: `${pu.cargoName} (${pu.slug}) · ${via} ₮${amount.toLocaleString('en-US')} · тохиргоо хуулсан` } })
        } else if (pu.fromCargoId) {
          await tx.adminAuditLog.create({ data: { cargoId: pu.fromCargoId, userId: owner.id, userName: owner.name, action: 'cargo:open-another', detail: `${pu.cargoName} (${pu.slug}) · ${via} ₮${amount.toLocaleString('en-US')}` } })
        }
        cargoId = cargo.id; userId = owner.id; userName = owner.name
      }

      // Төлбөрийн түүхэнд (каргоны «Төлбөр» хэсэг, super панел) харагдана
      await tx.billingPayment.create({
        data: { cargoId, periods: 1, amount, status: 'PAID', paidAt, paidUntilBefore: null, paidUntilAfter: paidUntil, createdById: userId, createdByName: `Карго нээх · ${via} #${id}` },
      })
      await tx.adminAuditLog.create({
        data: { cargoId, userId, userName, action: 'cargo:created', detail: `Карго нээх төлбөр ${via} ₮${amount.toLocaleString('en-US')} · ${formatBillingDate(paidUntil)} хүртэл${actor ? ` · баталгаажуулсан: ${actor.name}` : ''}` },
      })
      await tx.cargoPurchase.update({
        where: { id },
        data: { status: 'DONE', cargoId, paidAt, ...(actor ? { decidedById: actor.id, decidedByName: actor.name } : {}) },
      })
      console.log(JSON.stringify({ cargoPurchase: 'done', id, kind: pu.kind, method: pu.method, cargoId, slug: pu.slug }))
      return { result: 'done' as const, cargoId }
    }, { timeout: 20_000, maxWait: 10_000 })
  } catch (e) {
    // Зэрэг өөр хүн яг тэр хаяг/утсыг авсан (unique) — төлбөр орсон тул CONFLICT болгож super admin шийднэ
    if ((e as { code?: string }).code === 'P2002') {
      await prisma.cargoPurchase.updateMany({ where: { id, status: { in: ['PENDING', 'AWAITING_APPROVAL', 'EXPIRED'] } }, data: { status: 'CONFLICT', paidAt, note: 'хаяг эсвэл утас давхацсан' } })
      return { result: 'conflict', reason: 'хаяг эсвэл утас давхацсан' }
    }
    throw e
  }
}

export type SettlePurchase = FulfillResult['result'] | 'unknown' | 'unpaid' | 'mismatch'

/** Byl нэхэмжлэх төлөгдсөн бол каргог үүсгэнэ (webhook ба «шалгах» хоёулаа дуудна). */
export async function settlePurchaseInvoice(invoiceId: number): Promise<SettlePurchase> {
  const p = await prisma.cargoPurchase.findUnique({ where: { bylInvoiceId: invoiceId }, select: { id: true, status: true, amount: true } })
  if (!p) return 'unknown'
  if (['DONE', 'CONFLICT', 'REJECTED'].includes(p.status)) return 'already'
  const inv = await getInvoice(invoiceId)
  if (inv.status !== 'paid') return 'unpaid'
  if (Math.round(Number(inv.amount)) !== Math.round(Number(p.amount))) {
    console.error('byl purchase amount mismatch', invoiceId, inv.amount, p.amount)
    return 'mismatch'
  }
  return (await fulfillPurchase(p.id, new Date(inv.updated_at || Date.now()))).result
}

/** Хуудас ачаалах/шалгах бүрт: QPay худалдан авалт төлөгдсөн эсэхийг Byl-ээс шалгана (webhook хоцорсон үед). */
export async function refreshPurchase(id: number) {
  const p = await prisma.cargoPurchase.findUnique({ where: { id }, select: { status: true, bylInvoiceId: true, method: true } })
  if (p && p.method === 'QPAY' && p.bylInvoiceId && (p.status === 'PENDING' || p.status === 'EXPIRED')) {
    try { await settlePurchaseInvoice(p.bylInvoiceId) } catch (e) { console.error('purchase refresh', id, e) }
  }
  return prisma.cargoPurchase.findUnique({ where: { id } })
}
