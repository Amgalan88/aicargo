import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { logAdminAction } from '@/lib/audit'
import { cargoBylAccount } from '@/lib/byl'
import { getPaySettings } from '@/lib/customer-pay'
import { cleanTimes, splitTimes } from '@/lib/delivery-time'

// Хэрэглэгчдийн QPay төлбөр, хүргэлтийн захиалга.
// GET — жагсаалт + тохиргоо, PUT — тохиргоо (эзэмшигч), PATCH { id } — «Хүргэсэн» / «Шийдсэн»
async function guard(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return { error: unauthorized() }
  if (admin.role !== 'ADMIN' || !admin.cargoId) return { error: forbidden() }
  const cargo = await prisma.cargo.findUnique({ where: { id: admin.cargoId }, select: { slug: true } })
  if (!cargoBylAccount(cargo?.slug)) return { error: NextResponse.json({ error: 'Энэ каргод QPay төлбөр холбогдоогүй байна' }, { status: 404 }) }
  return { admin, cargoId: admin.cargoId }
}

export async function GET(req: NextRequest) {
  const g = await guard(req)
  if (g.error) return g.error
  const select = {
    id: true, userName: true, phone: true, kind: true, status: true, items: true, goodsMnt: true, deliveryMnt: true, amount: true,
    address: true, note: true, bylInvoiceId: true, paidAt: true, departAt: true, decidedAt: true, decidedByName: true,
  } as const
  const [settings, todo, done] = await Promise.all([
    getPaySettings(g.cargoId),
    prisma.customerPayment.findMany({ where: { cargoId: g.cargoId, status: { in: ['TO_DELIVER', 'REVIEW'] } }, orderBy: { paidAt: 'asc' }, select }),
    prisma.customerPayment.findMany({ where: { cargoId: g.cargoId, status: { in: ['DONE', 'DELIVERED', 'RESOLVED'] } }, orderBy: { paidAt: 'desc' }, take: 200, select }),
  ])
  return NextResponse.json({ canEdit: !g.admin.isStaffAdmin, settings, todo, done })
}

export async function PUT(req: NextRequest) {
  const g = await guard(req)
  if (g.error) return g.error
  if (g.admin.isStaffAdmin) return forbidden()
  const body = await req.json().catch(() => ({}))
  const fee = body.deliveryFee === null || body.deliveryFee === '' ? null : Number(body.deliveryFee)
  if (fee !== null && (!Number.isInteger(fee) || fee < 0 || fee > 1_000_000)) return NextResponse.json({ error: 'Хүргэлтийн үнэ 0–1,000,000₮ байна' }, { status: 400 })
  const pct = Number(body.deliveryPct || 0)
  if (!Number.isInteger(pct) || pct < 0 || pct > 100) return NextResponse.json({ error: 'Хүргэлтийн хувь 0–100 байна' }, { status: 400 })
  const times = cleanTimes(body.deliveryTimes ?? [])
  if (times === null) return NextResponse.json({ error: 'Хүргэлт гарах цаг буруу байна' }, { status: 400 })
  // Зөвхөн хувь бичсэн бол доод үнэгүй хүргэлт
  const data = { enabled: body.enabled === true, deliveryFee: fee ?? (pct > 0 ? 0 : null), deliveryPct: pct, deliveryTimes: times }
  await prisma.customerPaySettings.upsert({ where: { cargoId: g.cargoId }, create: { cargoId: g.cargoId, ...data }, update: data })
  await logAdminAction(prisma, {
    cargoId: g.cargoId, userId: g.admin.userId, userName: g.admin.name, action: 'customer-pay:settings',
    detail: `QPay төлбөр ${data.enabled ? 'асаалттай' : 'унтраалттай'} · хүргэлт ${data.deliveryFee === null ? 'байхгүй' : `${pct}%, доод тал нь ${data.deliveryFee.toLocaleString('en-US')}₮`}${times ? ` · гарах цаг ${splitTimes(times).join(', ')}` : ''}`,
  })
  return NextResponse.json({ settings: data })
}

export async function PATCH(req: NextRequest) {
  const g = await guard(req)
  if (g.error) return g.error
  const id = Number((await req.json().catch(() => ({}))).id)
  const p = Number.isInteger(id) ? await prisma.customerPayment.findFirst({ where: { id, cargoId: g.cargoId }, select: { status: true, amount: true, phone: true } }) : null
  const next = p?.status === 'TO_DELIVER' ? 'DELIVERED' : p?.status === 'REVIEW' ? 'RESOLVED' : null
  if (!p || !next) return NextResponse.json({ error: 'Энэ төлбөр аль хэдийн шийдэгдсэн байна' }, { status: 409 })
  const r = await prisma.customerPayment.updateMany({ where: { id, cargoId: g.cargoId, status: p.status }, data: { status: next, decidedAt: new Date(), decidedByName: g.admin.name } })
  if (r.count !== 1) return NextResponse.json({ error: 'Энэ төлбөр аль хэдийн шийдэгдсэн байна' }, { status: 409 })
  await logAdminAction(prisma, {
    cargoId: g.cargoId, userId: g.admin.userId, userName: g.admin.name,
    action: next === 'DELIVERED' ? 'customer-pay:delivered' : 'customer-pay:resolved', detail: `№${id} · ${p.phone} · ₮${p.amount.toLocaleString('en-US')}`,
  })
  return NextResponse.json({ ok: true })
}
