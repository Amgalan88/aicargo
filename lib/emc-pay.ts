// emc.aicargo.mn: ачааны төлбөр Byl (QPay)-ээр. Түлхүүр: BYL_EMC_PROJECT_ID / BYL_EMC_TOKEN / BYL_EMC_WEBHOOK_SECRET.
// Webhook: https://emc.aicargo.mn/api/pay/byl-webhook (каргоны webhook-той ижил хаяг, slug-аар ялгана).
import { prisma } from './prisma'
import { cargoBylAccount, createInvoice, getInvoice } from './byl'
import { EMC_SLUG } from './emc-slug'
import { emcNo } from './emc'

const REUSE_MS = 30 * 60_000

export const emcBylAccount = () => cargoBylAccount(EMC_SLUG)

/** Нэхэмжлэх үүсгэнэ (30 мин дотор ижил дүнтэй бол хуучныг дахин ашиглана). Буцаах: QPay холбоос */
export async function startEmcPay(parcelId: number, userId: number): Promise<{ url: string } | { error: string; status: number }> {
  const acc = emcBylAccount()
  if (!acc) return { error: 'Төлбөрийн систем тохируулагдаагүй', status: 503 }
  const p = await prisma.emcParcel.findFirst({ where: { id: parcelId, userId } })
  if (!p) return { error: 'Ачаа олдсонгүй', status: 404 }
  if (p.paidAt) return { error: 'Аль хэдийн төлөгдсөн', status: 409 }
  if (p.priceMnt <= 0) return { error: 'Төлбөрийн дүн хараахан тавигдаагүй', status: 400 }
  if (p.payUrl && p.payAmount === p.priceMnt && p.payStartedAt && Date.now() - p.payStartedAt.getTime() < REUSE_MS) return { url: p.payUrl }
  // Зэрэг ирсэн хүсэлт хоёр нэхэмжлэх үүсгэхгүй
  const claim = await prisma.emcParcel.updateMany({ where: { id: p.id, paidAt: null, OR: [{ payStartedAt: null }, { payStartedAt: { lt: new Date(Date.now() - 20_000) } }] }, data: { payStartedAt: new Date(), payUrl: null } })
  if (!claim.count) {
    for (let i = 0; i < 16; i++) {
      await new Promise(r => setTimeout(r, 500))
      const q = await prisma.emcParcel.findUnique({ where: { id: p.id }, select: { payUrl: true, payAmount: true } })
      if (q?.payUrl && q.payAmount === p.priceMnt) return { url: q.payUrl }
    }
    return { error: 'Нэхэмжлэх үүсгэж байна. Хэдэн секундын дараа дахин дарна уу', status: 409 }
  }
  const inv = await createInvoice({
    amount: p.priceMnt,
    description: `EMC · ${emcNo(p.seq)} ачааны төлбөр`,
    clientReferenceId: `aicargo-emc-${p.id}-${Date.now().toString(36)}`,
  }, acc)
  await prisma.emcParcel.update({ where: { id: p.id }, data: { bylInvoiceId: inv.id, payUrl: inv.url, payAmount: p.priceMnt, payStartedAt: new Date() } })
  return { url: inv.url }
}

export type EmcSettle = 'unknown' | 'unpaid' | 'mismatch' | 'already' | 'paid'

/** Byl-ээс нэхэмжлэхийн төлөвийг шалгаж, төлөгдсөн бол ачааг «Төлсөн» болгоно */
export async function settleEmcInvoice(invoiceId: number): Promise<EmcSettle> {
  const p = await prisma.emcParcel.findUnique({ where: { bylInvoiceId: invoiceId } })
  if (!p) return settleEmcBill(invoiceId)
  if (p.paidAt) return 'already'
  const acc = emcBylAccount()
  if (!acc) throw new Error('EMC Byl түлхүүр алга')
  const inv = await getInvoice(invoiceId, acc)
  if (inv.status !== 'paid') return 'unpaid'
  if (Math.round(Number(inv.amount)) !== p.payAmount) {
    console.error('emc byl amount mismatch', invoiceId, inv.amount, p.payAmount)
    return 'mismatch'
  }
  await prisma.emcParcel.updateMany({ where: { id: p.id, paidAt: null }, data: { paidAt: new Date(inv.updated_at || Date.now()) } })
  return 'paid'
}

/** Хуудаснаас давтан шалгах — нээлттэй нэхэмжлэхтэй бол Byl-ээс төлөвийг авна */
export async function refreshEmcPay(parcelId: number, userId: number): Promise<boolean> {
  const p = await prisma.emcParcel.findFirst({ where: { id: parcelId, userId }, select: { paidAt: true, bylInvoiceId: true } })
  if (!p) return false
  if (p.paidAt) return true
  if (!p.bylInvoiceId || !emcBylAccount()) return false
  return (await settleEmcInvoice(p.bylInvoiceId).catch(() => 'unpaid')) === 'paid'
}

/** Каргоны ачилтын тооцоо (EmcBill) — QPay төлөгдсөн бол «Төлсөн» */
export async function settleEmcBill(invoiceId: number): Promise<EmcSettle> {
  const b = await prisma.emcBill.findUnique({ where: { bylInvoiceId: invoiceId } })
  if (!b) return settleEmcBillPay(invoiceId)
  if (b.paidAt) return 'already'
  const acc = emcBylAccount()
  if (!acc) throw new Error('EMC Byl түлхүүр алга')
  const inv = await getInvoice(invoiceId, acc)
  if (inv.status !== 'paid') return 'unpaid'
  if (Math.round(Number(inv.amount)) !== b.payAmount) {
    console.error('emc bill amount mismatch', invoiceId, inv.amount, b.payAmount)
    return 'mismatch'
  }
  await prisma.emcBill.updateMany({ where: { id: b.id, paidAt: null }, data: { paidAt: new Date(inv.updated_at || Date.now()), paidBy: 'QPay' } })
  return 'paid'
}

/** Каргоны админы хуудаснаас давтан шалгах */
export async function refreshBillPay(billId: number, targetCargoId: number): Promise<boolean> {
  const b = await prisma.emcBill.findFirst({ where: { id: billId, targetCargoId }, select: { paidAt: true, bylInvoiceId: true } })
  if (!b) return false
  if (b.paidAt) return true
  if (!b.bylInvoiceId || !emcBylAccount()) return false
  return (await settleEmcBill(b.bylInvoiceId).catch(() => 'unpaid')) === 'paid'
}

/** «Бүгдийг төлөх» нэхэмжлэх төлөгдвөл тэр үед багтсан бүх тооцоог «Төлсөн» болгоно */
export async function settleEmcBillPay(invoiceId: number): Promise<EmcSettle> {
  const pay = await prisma.emcBillPay.findUnique({ where: { bylInvoiceId: invoiceId } })
  if (!pay) return settleByReference(invoiceId)
  if (pay.paidAt) return 'already'
  const acc = emcBylAccount()
  if (!acc) throw new Error('EMC Byl түлхүүр алга')
  const inv = await getInvoice(invoiceId, acc)
  if (inv.status !== 'paid') return 'unpaid'
  if (Math.round(Number(inv.amount)) !== pay.amountMnt) {
    console.error('emc bill-pay amount mismatch', invoiceId, inv.amount, pay.amountMnt)
    return 'mismatch'
  }
  const at = new Date(inv.updated_at || Date.now())
  const ids = (pay.bills as { id: number }[]).map(x => x.id)
  await prisma.$transaction([
    prisma.emcBillPay.update({ where: { id: pay.id }, data: { paidAt: at } }),
    prisma.emcBill.updateMany({ where: { id: { in: ids }, targetCargoId: pay.targetCargoId, paidAt: null }, data: { paidAt: at, paidBy: 'QPay' } }),
  ])
  return 'paid'
}

export async function refreshAllPay(payId: number, targetCargoId: number): Promise<boolean> {
  const p = await prisma.emcBillPay.findFirst({ where: { id: payId, targetCargoId }, select: { paidAt: true, bylInvoiceId: true } })
  if (!p) return false
  if (p.paidAt) return true
  if (!p.bylInvoiceId || !emcBylAccount()) return false
  return (await settleEmcBillPay(p.bylInvoiceId).catch(() => 'unpaid')) === 'paid'
}

/** DB-д хадгалагдаагүй нэхэмжлэх (жш давхар үүссэн) төлөгдвөл client_reference_id-аар аль тооцоо/ачаа болохыг олж,
 *  дүн таарвал «Төлсөн» болгоно — төлбөр төөрөхгүй */
export async function settleByReference(invoiceId: number): Promise<EmcSettle> {
  const acc = emcBylAccount()
  if (!acc) return 'unknown'
  const inv = await getInvoice(invoiceId, acc)
  if (inv.status !== 'paid') return 'unpaid'
  const ref = inv.client_reference_id ?? '', amount = Math.round(Number(inv.amount)), at = new Date(inv.updated_at || Date.now())
  let m = ref.match(/^aicargo-emcb-(\d+)-/)
  if (m) {
    const b = await prisma.emcBill.findUnique({ where: { id: Number(m[1]) } })
    if (!b) return 'unknown'
    if (b.paidAt) return 'already'
    if (amount !== b.amountMnt) { console.error('emc ref bill mismatch', invoiceId, amount, b.amountMnt); return 'mismatch' }
    await prisma.emcBill.updateMany({ where: { id: b.id, paidAt: null }, data: { paidAt: at, paidBy: 'QPay', bylInvoiceId: invoiceId } })
    return 'paid'
  }
  m = ref.match(/^aicargo-emc-(\d+)-/)
  if (m) {
    const p = await prisma.emcParcel.findUnique({ where: { id: Number(m[1]) } })
    if (!p) return 'unknown'
    if (p.paidAt) return 'already'
    if (amount !== p.priceMnt) { console.error('emc ref parcel mismatch', invoiceId, amount, p.priceMnt); return 'mismatch' }
    await prisma.emcParcel.updateMany({ where: { id: p.id, paidAt: null }, data: { paidAt: at, bylInvoiceId: invoiceId } })
    return 'paid'
  }
  console.error('emc webhook: unknown invoice', invoiceId, ref)
  return 'unknown'
}
