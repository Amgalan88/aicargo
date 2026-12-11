// emc.aicargo.mn — байгууллагуудын том багц ачаа. Зөвхөн slug === 'emc' карго; бусад каргод хамаарахгүй.
import type { NextRequest } from 'next/server'
import { prisma } from './prisma'
import { getVerifiedUserFromRequest } from './auth'
import { sendPushToUsers } from './push'
import { sendEmcEmail } from './mail'

export { EMC_SLUG } from './emc-slug'
import { EMC_SLUG } from './emc-slug'
export const EMC_STATUS: Record<string, string> = {
  RECEIVED: 'Ачигдахаар хүлээж байна',
  LOADED: 'Ачигдсан',
  ARRIVED: 'УБ-д буусан',
}
export const emcNo = (seq: number) => `#${String(seq).padStart(3, '0')}`

let emcId: number | null | undefined
export async function emcCargoId(): Promise<number | null> {
  if (emcId !== undefined) return emcId
  const c = await prisma.cargo.findUnique({ where: { slug: EMC_SLUG }, select: { id: true } })
  emcId = c?.id ?? null
  return emcId
}

export const isEmcSlug = (slug: string | null | undefined) => slug === EMC_SLUG

/** EMC каргоны админ (ажилтан админ ч) — бусад тохиолдолд null */
export async function emcAdmin(req: NextRequest) {
  const u = await getVerifiedUserFromRequest(req)
  const id = await emcCargoId()
  if (!u || u.role !== 'ADMIN' || !id || u.cargoId !== id) return null
  return { ...u, cargoId: id }
}

/** EMC-ийн харилцагч */
export async function emcCustomer(req: NextRequest) {
  const u = await getVerifiedUserFromRequest(req)
  const id = await emcCargoId()
  if (!u || u.role !== 'USER' || !id || u.cargoId !== id) return null
  return { ...u, cargoId: id }
}

/** Харилцагчдад апп мэдэгдэл (push) + и-мэйл (Resend) давхар. Алдаа гарсан ч үндсэн үйлдлийг зогсоохгүй */
export async function notifyEmc(userIds: number[], title: string, body: string) {
  const ids = [...new Set(userIds)]
  if (!ids.length) return
  const [users, cargo] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true } }),
    prisma.cargo.findUnique({ where: { slug: EMC_SLUG }, select: { name: true } }),
  ])
  await Promise.allSettled([
    sendPushToUsers(ids.map(userId => ({ userId, payload: { title, body, url: '/emc', tag: 'emc' } }))),
    ...users.filter(u => u.email).map(u => sendEmcEmail(u.email!, title, body, cargo?.name || 'EMC')),
  ]).then(rs => rs.forEach(r => { if (r.status === 'rejected') console.error('[emc-notify]', r.reason) }))
}
