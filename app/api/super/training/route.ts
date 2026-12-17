import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { refreshTraining } from '@/lib/training'
import { TRAINING } from '@/lib/training-info'

// Super admin: сургалтын бүртгэл. Төлбөр хүлээж буйг Byl-ээс шалгаад жагсаана
export async function GET(req: NextRequest) {
  const user = await getVerifiedUserFromRequest(req)
  if (!user) return unauthorized()
  if (user.role !== 'SUPER_ADMIN') return forbidden()
  const event = req.nextUrl.searchParams.get('event') || TRAINING.sessions[0].key
  const pending = await prisma.trainingSignup.findMany({ where: { event, status: 'PENDING', bylInvoiceId: { not: null }, createdAt: { gt: new Date(Date.now() - 2 * 86_400_000) } }, select: { id: true }, take: 40 })
  await Promise.all(pending.map(p => refreshTraining(p.id)))
  const rows = await prisma.trainingSignup.findMany({ where: { event }, orderBy: { id: 'desc' }, select: { id: true, phone: true, status: true, amount: true, paidAt: true, createdAt: true } })
  // Нэг утас олон удаа оролдсон бол нэг мөр: төлсөн нь давамгайлна
  const by = new Map<string, (typeof rows)[number]>()
  for (const r of rows) { const o = by.get(r.phone); if (!o || (o.status !== 'PAID' && r.status === 'PAID')) by.set(r.phone, r) }
  return NextResponse.json({ event, items: [...by.values()] })
}
