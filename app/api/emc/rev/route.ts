// EMC: өгөгдөл өөрчлөгдсөн эсэхийн хөнгөн шалгалт (хуудсууд 4 сек тутам асууна).
// Өөрчлөлт гарвал л хуудас өгөгдлөө бүтнээр нь дахин татна — refresh хийх шаардлагагүй.
// GET ?scope=my (харилцагч) | admin (админ: ачаа, машин, харилцагч)
import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { emcAdmin, emcCustomer } from '@/lib/emc'

const hash = (v: unknown) => crypto.createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 16)

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get('scope') === 'admin') {
    const admin = await emcAdmin(req)
    if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
    const [p, trucks, users] = await Promise.all([
      prisma.emcParcel.aggregate({ where: { cargoId: admin.cargoId }, _count: { id: true }, _max: { updatedAt: true, paidAt: true } }),
      prisma.emcTruck.findMany({ where: { cargoId: admin.cargoId }, select: { id: true, status: true, stage: true }, orderBy: { id: 'desc' }, take: 100 }),
      prisma.user.findMany({ where: { cargoId: admin.cargoId, role: 'USER' }, select: { id: true, name: true, email: true, phoneVerifiedAt: true } }),
    ])
    return NextResponse.json({ rev: hash([p, trucks, users]) }, { headers: { 'Cache-Control': 'no-store' } })
  }
  const me = await emcCustomer(req)
  if (!me) return NextResponse.json({ error: 'Нэвтэрнэ үү' }, { status: 401 })
  const parcels = await prisma.emcParcel.findMany({ where: { userId: me.userId }, select: { id: true, status: true, priceMnt: true, paidAt: true, updatedAt: true, truckId: true } })
  const trucks = await prisma.emcTruck.findMany({ where: { id: { in: [...new Set(parcels.map(x => x.truckId).filter((x): x is number => !!x))] } }, select: { id: true, stage: true, arrivedAt: true } })
  return NextResponse.json({ rev: hash([parcels, trucks]) }, { headers: { 'Cache-Control': 'no-store' } })
}
