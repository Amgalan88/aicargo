// emc.aicargo.mn: группийн каргонуудад ачилтын тооцоо — төлөв, мэдэгдэл, QPay (EMC-ийн Byl)
import { prisma } from './prisma'
import { sendPushToUsers } from './push'
import { sendEmcEmail } from './mail'
import { createInvoice } from './byl'
import { emcBylAccount } from './emc-pay'

export const BILL_DUE_MS = 24 * 3600_000 // төлөх хугацаа 1 хоног
export const ubToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)

export type BillStatus = 'paid' | 'overdue' | 'unpaid'
export const billStatus = (b: { paidAt: Date | string | null; dueAt: Date | string }): BillStatus =>
  b.paidAt ? 'paid' : new Date(b.dueAt).getTime() < Date.now() ? 'overdue' : 'unpaid'

/** Группт (Эрээний 9-24, 5-24 агуулах) багтдаг каргонууд */
export async function groupCargos() {
  const cs = await prisma.cargo.findMany({ where: { groupId: { not: null } }, select: { id: true, name: true, group: { select: { name: true } } }, orderBy: { name: 'asc' } })
  return cs.map(c => ({ id: c.id, name: c.name, group: (c.group?.name ?? '').replace(/\s*aguulah$/i, '') }))
}

/** Каргоны админууд (ажилтан админ ч) — push + и-мэйл. Алдаа гарсан ч үндсэн үйлдлийг зогсоохгүй */
export async function notifyCargoAdmins(cargoId: number, title: string, body: string) {
  const admins = await prisma.user.findMany({ where: { cargoId, role: 'ADMIN' }, select: { id: true, email: true } })
  if (!admins.length) return
  await Promise.allSettled([
    sendPushToUsers(admins.map(a => ({ userId: a.id, payload: { title, body, url: '/admin/emc-bills', tag: 'emc-bill' } }))),
    ...admins.filter(a => a.email).map(a => sendEmcEmail(a.email!, title, body, 'EMC · Эрээн', 'https://www.aicargo.mn/admin/emc-bills')),
  ]).then(rs => rs.forEach(r => { if (r.status === 'rejected') console.error('[emc-bill-notify]', r.reason) }))
}

const REUSE_MS = 30 * 60_000

/** Каргоны админ QPay-ээр төлөх — EMC-ийн Byl нэхэмжлэх */
export async function startBillPay(billId: number, targetCargoId: number): Promise<{ url: string } | { error: string; status: number }> {
  const acc = emcBylAccount()
  if (!acc) return { error: 'QPay одоохондоо тохируулагдаагүй. EMC-тэй холбогдоно уу', status: 503 }
  const b = await prisma.emcBill.findFirst({ where: { id: billId, targetCargoId } })
  if (!b) return { error: 'Тооцоо олдсонгүй', status: 404 }
  if (b.paidAt) return { error: 'Аль хэдийн төлөгдсөн', status: 409 }
  if (b.amountMnt <= 0) return { error: 'Дүн буруу', status: 400 }
  if (b.payUrl && b.payAmount === b.amountMnt && b.payStartedAt && Date.now() - b.payStartedAt.getTime() < REUSE_MS) return { url: b.payUrl }
  const cargo = await prisma.cargo.findUnique({ where: { id: targetCargoId }, select: { name: true } })
  const inv = await createInvoice({
    amount: b.amountMnt,
    description: `EMC ачилт ${b.date} · ${cargo?.name ?? ''}`,
    clientReferenceId: `aicargo-emcb-${b.id}-${Date.now().toString(36)}`,
  }, acc)
  await prisma.emcBill.update({ where: { id: b.id }, data: { bylInvoiceId: inv.id, payUrl: inv.url, payAmount: b.amountMnt, payStartedAt: new Date() } })
  return { url: inv.url }
}
