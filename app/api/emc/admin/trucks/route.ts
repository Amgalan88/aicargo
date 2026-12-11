// EMC админ: машин. GET — жагсаалт; POST { name, parcelIds } — хүлээж буй ачааг нэг машинд ачина
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcAdmin, emcNo, notifyEmc } from '@/lib/emc'

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const trucks = await prisma.emcTruck.findMany({ where: { cargoId: admin.cargoId }, orderBy: { loadedAt: 'desc' }, take: 100 })
  const parcels = await prisma.emcParcel.findMany({ where: { truckId: { in: trucks.map(t => t.id) } }, select: { truckId: true, seq: true } })
  // stage, stageAt нь trucks-д аль хэдийн орсон
  return NextResponse.json({ trucks: trucks.map(t => ({ ...t, nos: parcels.filter(p => p.truckId === t.id).map(p => emcNo(p.seq)).sort() })) })
}

export async function POST(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const name = String(b?.name ?? '').trim().slice(0, 60)
  const ids = (Array.isArray(b?.parcelIds) ? b.parcelIds : []).map(Number).filter(Number.isInteger)
  if (!name) return NextResponse.json({ error: 'Машины дугаар/нэр оруулна уу' }, { status: 400 })
  if (!ids.length) return NextResponse.json({ error: 'Ачих ачаагаа сонгоно уу' }, { status: 400 })

  const result = await prisma.$transaction(async tx => {
    const truck = await tx.emcTruck.create({ data: { cargoId: admin.cargoId, name } })
    const r = await tx.emcParcel.updateMany({ where: { id: { in: ids }, cargoId: admin.cargoId, status: 'RECEIVED' }, data: { status: 'LOADED', truckId: truck.id } })
    if (!r.count) throw new Error('none')
    return truck
  }).catch(e => (e instanceof Error && e.message === 'none' ? null : Promise.reject(e)))
  if (!result) return NextResponse.json({ error: 'Сонгосон ачаа аль хэдийн ачигдсан байна' }, { status: 409 })

  // Харилцагч бүрт өөрийн ачааны дугааруудаар
  const loaded = await prisma.emcParcel.findMany({ where: { truckId: result.id }, select: { userId: true, seq: true } })
  const byUser = new Map<number, string[]>()
  for (const p of loaded) byUser.set(p.userId, [...(byUser.get(p.userId) ?? []), emcNo(p.seq)])
  await Promise.all([...byUser].map(([uid, nos]) => notifyEmc([uid], `${nos.join(', ')} ачигдлаа`, `Таны ачаа «${name}» машинд хамт ачигдаж УБ руу гарлаа`)))
  return NextResponse.json({ ok: true, id: result.id, count: loaded.length })
}
