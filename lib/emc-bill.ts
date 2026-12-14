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

type CargoAdmin = { id: number; email: string | null; home: boolean }
/** Каргонуудын админууд: өөрийн админ, ажилтан админ, мөн олон карготой эзэмшигч */
async function adminsOf(cargoIds: number[]): Promise<Map<number, CargoAdmin[]>> {
  const out = new Map<number, CargoAdmin[]>(cargoIds.map(id => [id, []]))
  if (!cargoIds.length) return out
  const users = await prisma.user.findMany({
    where: { role: 'ADMIN', OR: [{ cargoId: { in: cargoIds } }, { isStaffAdmin: false, ownedCargos: { some: { cargoId: { in: cargoIds } } } }] },
    select: { id: true, email: true, cargoId: true, isStaffAdmin: true, ownedCargos: { select: { cargoId: true } } },
  })
  for (const u of users) {
    out.get(u.cargoId)?.push({ id: u.id, email: u.email, home: true })
    if (!u.isStaffAdmin) for (const l of u.ownedCargos) if (l.cargoId !== u.cargoId) out.get(l.cargoId)?.push({ id: u.id, email: u.email, home: false })
  }
  return out
}

export type Reach = { push: boolean; email: boolean }
/** Каргод мэдэгдэл хүрэх эсэх — мэдэгдлээ асаасан төхөөрөмж, и-мэйл бүртгэлтэй юу */
export async function cargoReach(cargoIds: number[]): Promise<Map<number, Reach>> {
  const admins = await adminsOf(cargoIds)
  const ids = [...new Set([...admins.values()].flat().map(a => a.id))]
  const subs = new Set((await prisma.pushSubscription.findMany({ where: { userId: { in: ids } }, select: { userId: true }, distinct: ['userId'] })).map(s => s.userId))
  return new Map([...admins].map(([id, as]) => [id, { push: as.some(a => subs.has(a.id)), email: as.some(a => !!a.email) }]))
}

/** Каргоны админууд (ажилтан админ ч) — push + и-мэйл. Вэбийн төлбөр дууссан каргод ч илгээнэ.
 *  Алдаа гарсан ч үндсэн үйлдлийг зогсоохгүй. Буцаах утга: бодитоор хүрсэн эсэх */
export async function notifyCargoAdmins(cargoId: number, title: string, body: string, tag = 'emc-bill'): Promise<Reach> {
  const [cargo, map] = await Promise.all([prisma.cargo.findUnique({ where: { id: cargoId }, select: { slug: true } }), adminsOf([cargoId])])
  const admins = map.get(cargoId) ?? []
  if (!cargo || !admins.length) return { push: false, email: false }
  const link = `https://${cargo.slug}.aicargo.mn/admin/emc-bills`
  // Олон карготой эзэмшигчийн утас өөр каргоных нь хаягт бүртгэлтэй байж болно — тэгвэл энэ каргоны бүтэн хаяг
  const [push, ...mails] = await Promise.allSettled([
    sendPushToUsers(admins.map(a => ({ userId: a.id, payload: { title, body, url: a.home ? '/admin/emc-bills' : link, tag } }))),
    ...admins.filter(a => a.email).map(a => sendEmcEmail(a.email!, title, body, 'EMC · Эрээн', link)),
  ])
  for (const r of [push, ...mails]) if (r.status === 'rejected') console.error('[emc-bill-notify]', r.reason)
  return { push: push.status === 'fulfilled' && (push.value as { devices: number } | undefined)?.devices! > 0, email: mails.some(m => m.status === 'fulfilled') }
}

const REUSE_MS = 30 * 60_000
const CLAIM_MS = 20_000

async function waitBillUrl(id: number, amount: number): Promise<{ url: string } | { error: string; status: number }> {
  for (let i = 0; i < 16; i++) {
    await new Promise(r => setTimeout(r, 500))
    const b = await prisma.emcBill.findUnique({ where: { id }, select: { payUrl: true, payAmount: true } })
    if (b?.payUrl && b.payAmount === amount) return { url: b.payUrl }
  }
  return { error: 'Нэхэмжлэх үүсгэж байна. Хэдэн секундын дараа дахин дарна уу', status: 409 }
}

/** Каргоны админ QPay-ээр төлөх — EMC-ийн Byl нэхэмжлэх */
export async function startBillPay(billId: number, targetCargoId: number): Promise<{ url: string } | { error: string; status: number }> {
  const acc = emcBylAccount()
  if (!acc) return { error: 'QPay одоохондоо тохируулагдаагүй. EMC-тэй холбогдоно уу', status: 503 }
  const b = await prisma.emcBill.findFirst({ where: { id: billId, targetCargoId } })
  if (!b) return { error: 'Тооцоо олдсонгүй', status: 404 }
  if (b.paidAt) return { error: 'Аль хэдийн төлөгдсөн', status: 409 }
  if (b.amountMnt <= 0) return { error: 'Дүн буруу', status: 400 }
  if (b.payUrl && b.payAmount === b.amountMnt && b.payStartedAt && Date.now() - b.payStartedAt.getTime() < REUSE_MS) return { url: b.payUrl }
  // Зэрэг ирсэн хүсэлт (давхар дарсан, 2 төхөөрөмж) хоёр нэхэмжлэх үүсгэхгүй — эхнийх нь эзэмшинэ, бусад нь хүлээнэ
  const claim = await prisma.emcBill.updateMany({ where: { id: b.id, paidAt: null, OR: [{ payStartedAt: null }, { payStartedAt: { lt: new Date(Date.now() - CLAIM_MS) } }] }, data: { payStartedAt: new Date(), payUrl: null } })
  if (!claim.count) return waitBillUrl(b.id, b.amountMnt)
  const cargo = await prisma.cargo.findUnique({ where: { id: targetCargoId }, select: { name: true } })
  const inv = await createInvoice({
    amount: b.amountMnt,
    description: `EMC ачилт ${b.date} · ${cargo?.name ?? ''}`,
    clientReferenceId: `aicargo-emcb-${b.id}-${Date.now().toString(36)}`,
  }, acc)
  await prisma.emcBill.update({ where: { id: b.id }, data: { bylInvoiceId: inv.id, payUrl: inv.url, payAmount: b.amountMnt, payStartedAt: new Date() } })
  return { url: inv.url }
}

/** Төлөөгүй бүх (эсвэл ids — сонгосон) тооцоог нэг QPay нэхэмжлэхээр. 30 мин дотор ижил тооцоонуудтай бол хуучныг ашиглана */
export async function startAllBillPay(targetCargoId: number, ids?: number[]): Promise<{ url: string; payId: number; count: number; amount: number } | { error: string; status: number }> {
  const acc = emcBylAccount()
  if (!acc) return { error: 'QPay одоохондоо тохируулагдаагүй. EMC-тэй холбогдоно уу', status: 503 }
  const open = await prisma.emcBill.findMany({ where: { targetCargoId, paidAt: null, ...(ids ? { id: { in: ids } } : {}) }, select: { id: true, amountMnt: true }, orderBy: { id: 'asc' } })
  // Сонгосноос зөрүүтэй дүнгээр чимээгүй нэхэмжлэхгүй
  if (ids && open.length !== ids.length) return { error: 'Сонгосон тооцооны зарим нь төлөгдсөн эсвэл өөрчлөгдсөн байна. Дахин сонгоно уу', status: 409 }
  if (!open.length) return { error: 'Төлөх тооцоо алга', status: 409 }
  const snap = open.map(b => ({ id: b.id, amount: b.amountMnt }))
  const amount = snap.reduce((a, b) => a + b.amount, 0)
  const recents = await prisma.emcBillPay.findMany({ where: { targetCargoId, paidAt: null, url: { not: null }, createdAt: { gt: new Date(Date.now() - REUSE_MS) } }, orderBy: { id: 'desc' }, take: 20 })
  const key = (x: unknown) => (x as { id: number; amount: number }[]).map(b => `${b.id}:${b.amount}`).join()
  const recent = recents.find(p => key(p.bills) === key(snap))
  if (recent) return { url: recent.url!, payId: recent.id, count: snap.length, amount }
  const pay = await prisma.emcBillPay.create({ data: { targetCargoId, bills: snap, amountMnt: amount } })
  const cargo = await prisma.cargo.findUnique({ where: { id: targetCargoId }, select: { name: true } })
  const inv = await createInvoice({ amount, description: `EMC ачилт · ${snap.length} тооцоо · ${cargo?.name ?? ''}`, clientReferenceId: `aicargo-emcall-${pay.id}-${Date.now().toString(36)}` }, acc)
  await prisma.emcBillPay.update({ where: { id: pay.id }, data: { bylInvoiceId: inv.id, url: inv.url } })
  return { url: inv.url, payId: pay.id, count: snap.length, amount }
}
