import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'

// EMC (Эрээн) — энэ каргоны төлөөгүй тооцооны тоо
const openEmcBills = (cargoId: number) => prisma.emcBill.count({ where: { targetCargoId: cargoId, paidAt: null } }).catch(() => 0)

// GET /api/admin/counts — админ цэсний ажлын урсгал дээрх тоонууд (статус бүрээр). ?only=emc — зөвхөн EMC тооцоо (минут тутам шалгахад хөнгөн)
export async function GET(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN') return forbidden()
  if (!admin.cargoId) return NextResponse.json({ error: 'CargoId шаардлагатай' }, { status: 400 })

  if (req.nextUrl.searchParams.get('only') === 'emc') return NextResponse.json({ emcBills: await openEmcBills(admin.cargoId) })

  const [shipments, batches, linkNew, payTodo, emcBills] = await Promise.all([
    prisma.shipment.groupBy({
      by: ['status'],
      where: { cargoId: admin.cargoId, status: { in: ['REGISTERED', 'EREEN_ARRIVED', 'ARRIVED'] } },
      _count: { _all: true },
    }),
    prisma.batch.groupBy({
      by: ['status'],
      where: { cargoId: admin.cargoId, status: { in: ['EREEN_ARRIVED', 'ARRIVED'] } },
      _count: { _all: true },
    }),
    // Линк захиалга — үнэ илгээх хүлээж буй
    prisma.linkOrder.count({ where: { cargoId: admin.cargoId, status: 'NEW' } }),
    // QPay төлсөн — хүргэх эсвэл шалгах
    prisma.customerPayment.count({ where: { cargoId: admin.cargoId, status: { in: ['TO_DELIVER', 'REVIEW'] } } }).catch(() => 0),
    openEmcBills(admin.cargoId),
  ])

  const s = Object.fromEntries(shipments.map(r => [r.status, r._count._all]))
  const b = Object.fromEntries(batches.map(r => [r.status, r._count._all]))
  return NextResponse.json({
    registered: s.REGISTERED ?? 0,
    ereen: s.EREEN_ARRIVED ?? 0,
    arrived: s.ARRIVED ?? 0,
    batchesShipped: b.EREEN_ARRIVED ?? 0,
    batchesArrived: b.ARRIVED ?? 0,
    linkNew,
    payTodo,
    emcBills,
  })
}
