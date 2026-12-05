// Сургалтын бүртгэл: утас (Verify.MN) → QPay (AiCargo-ийн үндсэн Byl төсөл) → «Төлсөн».
// Webhook болон «шалгах» хоёулаа settleTrainingInvoice дуудна — давхар бүртгэхгүй.
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { createInvoice, getInvoice } from '@/lib/byl'
import { TRAINING } from '@/lib/training-info'

const REUSE_MS = 30 * 60_000

export async function startTrainingSignup(phone: string) {
  const event = TRAINING.key
  const paid = await prisma.trainingSignup.findFirst({ where: { event, phone, status: 'PAID' } })
  if (paid) return { id: paid.id, secret: paid.secret, status: 'PAID' as const, url: null }
  const open = await prisma.trainingSignup.findFirst({ where: { event, phone, status: 'PENDING', createdAt: { gt: new Date(Date.now() - REUSE_MS) }, url: { not: null } }, orderBy: { id: 'desc' } })
  if (open) return { id: open.id, secret: open.secret, status: 'PENDING' as const, url: open.url }
  const row = await prisma.trainingSignup.create({ data: { event, phone, amount: TRAINING.price, secret: crypto.randomBytes(24).toString('hex') } })
  const inv = await createInvoice({
    amount: TRAINING.price,
    description: `AiCargo сургалт «${TRAINING.title}» · ${TRAINING.dateLabel} ${TRAINING.timeLabel} · ${phone}`,
    clientReferenceId: `aicargo-tr-${row.id}`,
    dueDate: new Date(Date.now() + 2 * 3600_000),
  })
  await prisma.trainingSignup.update({ where: { id: row.id }, data: { bylInvoiceId: inv.id, url: inv.url } })
  return { id: row.id, secret: row.secret, status: 'PENDING' as const, url: inv.url }
}

export type SettleTraining = 'unknown' | 'already' | 'unpaid' | 'mismatch' | 'done'

export async function settleTrainingInvoice(invoiceId: number): Promise<SettleTraining> {
  const t = await prisma.trainingSignup.findUnique({ where: { bylInvoiceId: invoiceId } })
  if (!t) return 'unknown'
  if (t.status === 'PAID') return 'already'
  const inv = await getInvoice(invoiceId)
  if (inv.status !== 'paid') return 'unpaid'
  if (Math.round(Number(inv.amount)) !== t.amount) { console.error('training amount mismatch', invoiceId, inv.amount, t.amount); return 'mismatch' }
  const r = await prisma.trainingSignup.updateMany({ where: { id: t.id, status: 'PENDING' }, data: { status: 'PAID', paidAt: new Date(inv.updated_at || Date.now()) } })
  return r.count ? 'done' : 'already'
}

/** Webhook хоцорсон үед Byl-ээс шалгаад буцаана */
export async function refreshTraining(id: number) {
  const t = await prisma.trainingSignup.findUnique({ where: { id } })
  if (t?.status === 'PENDING' && t.bylInvoiceId) {
    try { await settleTrainingInvoice(t.bylInvoiceId) } catch (e) { console.error('training refresh', id, e) }
    return prisma.trainingSignup.findUnique({ where: { id } })
  }
  return t
}
