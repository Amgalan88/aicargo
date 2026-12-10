// EMC админ: машин УБ-д буусан — доторх бүх ачаа «УБ-д буусан» болж харилцагчдад мэдэгдэнэ
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcAdmin, emcNo, notifyEmc } from '@/lib/emc'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const id = Number((await params).id)
  const r = await prisma.emcTruck.updateMany({ where: { id, cargoId: admin.cargoId, status: 'LOADED' }, data: { status: 'ARRIVED', arrivedAt: new Date() } })
  if (!r.count) return NextResponse.json({ error: 'Машин олдсонгүй эсвэл аль хэдийн буусан' }, { status: 409 })
  await prisma.emcParcel.updateMany({ where: { truckId: id, cargoId: admin.cargoId }, data: { status: 'ARRIVED' } })
  const truck = await prisma.emcTruck.findUnique({ where: { id }, select: { name: true } })
  const parcels = await prisma.emcParcel.findMany({ where: { truckId: id }, select: { userId: true, seq: true } })
  const byUser = new Map<number, string[]>()
  for (const p of parcels) byUser.set(p.userId, [...(byUser.get(p.userId) ?? []), emcNo(p.seq)])
  await Promise.all([...byUser].map(([uid, nos]) => notifyEmc([uid], `${nos.join(', ')} УБ-д буулаа`, `«${truck?.name ?? ''}» машин Улаанбаатарт ирж буулаа`)))
  return NextResponse.json({ ok: true })
}
