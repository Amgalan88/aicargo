import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { cleanIds } from '@/lib/loyalty'
import { createCustomerPayment, PayError, refreshCustomerPayments } from '@/lib/customer-pay'

// Хэрэглэгч ачааныхаа төлбөрийг QPay-ээр төлөх.
// GET — сүүлийн төлбөрүүд (?check=1 бол Byl-ээс шалгана), POST — нэхэмжлэх үүсгэж төлөх холбоос буцаана
export async function GET(req: NextRequest) {
  const user = await getVerifiedUserFromRequest(req)
  if (!user) return unauthorized()
  if (!user.cargoId) return NextResponse.json({ items: [] })
  if (req.nextUrl.searchParams.get('check')) await refreshCustomerPayments(user.userId, user.cargoId)
  const items = await prisma.customerPayment.findMany({
    where: { userId: user.userId, cargoId: user.cargoId, status: { not: 'CANCELLED' } },
    orderBy: { id: 'desc' }, take: 10,
    select: { id: true, kind: true, status: true, amount: true, items: true, address: true, phone: true, departAt: true, createdAt: true },
  })
  return NextResponse.json({ items: items.map(({ items: list, ...p }) => ({ ...p, count: Array.isArray(list) ? list.length : 0 })) })
}

export async function POST(req: NextRequest) {
  const user = await getVerifiedUserFromRequest(req)
  if (!user) return unauthorized()
  if (user.role !== 'USER' || !user.cargoId) return forbidden()
  const body = await req.json().catch(() => ({}))
  const [me, cargo] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.userId }, select: { phone: true } }),
    prisma.cargo.findUnique({ where: { id: user.cargoId }, select: { id: true, slug: true, name: true } }),
  ])
  if (!me || !cargo) return unauthorized()
  try {
    const r = await createCustomerPayment({
      user: { id: user.userId, name: user.name, phone: me.phone }, cargo,
      kind: body.kind === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
      shipmentIds: cleanIds(body.shipmentIds).slice(0, 200),
      address: typeof body.address === 'string' ? body.address : undefined,
      phone: typeof body.phone === 'string' ? body.phone : undefined,
      expectedTotal: Number.isFinite(body.expectedTotal) ? Number(body.expectedTotal) : undefined,
    })
    return NextResponse.json(r)
  } catch (e) {
    if (e instanceof PayError) return NextResponse.json({ error: e.message, ...e.details }, { status: e.status })
    console.error('customer pay create', e)
    return NextResponse.json({ error: 'Төлбөрийн холбоос үүссэнгүй. Түр хүлээгээд дахин оролдоно уу' }, { status: 502 })
  }
}
