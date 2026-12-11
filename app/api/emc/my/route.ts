// EMC харилцагч: өөрийн ачаа (төлөв, зураг, жин, м³, төлбөр, машин)
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcCustomer, emcNo } from '@/lib/emc'

export async function GET(req: NextRequest) {
  const me = await emcCustomer(req)
  if (!me) return NextResponse.json({ error: 'Нэвтэрнэ үү' }, { status: 401 })
  const [user, parcels] = await Promise.all([
    prisma.user.findUnique({ where: { id: me.userId }, select: { name: true, phone: true, email: true } }),
    prisma.emcParcel.findMany({ where: { userId: me.userId, cargoId: me.cargoId }, orderBy: { seq: 'desc' }, take: 300 }),
  ])
  const trucks = await prisma.emcTruck.findMany({ where: { id: { in: [...new Set(parcels.map(p => p.truckId).filter((x): x is number => !!x))] } } })
  const t = new Map(trucks.map(x => [x.id, x]))
  return NextResponse.json({
    user,
    parcels: parcels.map(p => {
      const tr = p.truckId ? t.get(p.truckId) : null
      return { ...p, no: emcNo(p.seq), truck: tr ? { name: tr.name, loadedAt: tr.loadedAt, arrivedAt: tr.arrivedAt, stage: tr.stage, stageAt: tr.stageAt } : null }
    }),
  })
}
