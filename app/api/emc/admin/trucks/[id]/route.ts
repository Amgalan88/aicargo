// EMC админ: замд яваа машин.
// POST {} эсвэл { action: 'arrive' } — УБ-д буусан: доторх бүх ачаа «УБ-д буусан», харилцагчдад мэдэгдэнэ
// POST { action: 'stage', stage: 'CN_CUSTOMS' | 'MN_CUSTOMS' | 'CLEARED' } — гаалийн дэд төлөв, харилцагчдад мэдэгдэнэ
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcAdmin, emcNo, notifyEmc } from '@/lib/emc'
import { isEmcStage, EMC_STAGE_LABEL } from '@/lib/emc-slug'

async function notifyTruck(truckId: number, title: (nos: string) => string, body: string) {
  const parcels = await prisma.emcParcel.findMany({ where: { truckId }, select: { userId: true, seq: true } })
  const byUser = new Map<number, string[]>()
  for (const p of parcels) byUser.set(p.userId, [...(byUser.get(p.userId) ?? []), emcNo(p.seq)])
  await Promise.all([...byUser].map(([uid, nos]) => notifyEmc([uid], title(nos.join(', ')), body)))
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const id = Number((await params).id)
  const b = await req.json().catch(() => ({}))
  const truck = await prisma.emcTruck.findFirst({ where: { id, cargoId: admin.cargoId }, select: { name: true, status: true, stage: true } })
  if (!truck) return NextResponse.json({ error: 'Машин олдсонгүй' }, { status: 404 })

  if (b?.action === 'stage') {
    if (!isEmcStage(b.stage)) return NextResponse.json({ error: 'Төлөв буруу' }, { status: 400 })
    if (truck.status !== 'LOADED') return NextResponse.json({ error: 'Машин аль хэдийн УБ-д буусан' }, { status: 409 })
    if (truck.stage === b.stage) return NextResponse.json({ ok: true })
    await prisma.emcTruck.update({ where: { id }, data: { stage: b.stage, stageAt: new Date() } })
    const label = EMC_STAGE_LABEL[b.stage as keyof typeof EMC_STAGE_LABEL]
    const body = { CN_CUSTOMS: 'Хятадын гаалийн шалгалтад байна', MN_CUSTOMS: 'Монголын гаалийн шалгалтад байна', CLEARED: 'гаалиас гарлаа — удахгүй УБ-д буух' }[b.stage as keyof typeof EMC_STAGE_LABEL]
    await notifyTruck(id, nos => `${nos} · ${label}`, `Таны ачаа «${truck.name}» машинтай ${body}`)
    return NextResponse.json({ ok: true })
  }

  const r = await prisma.emcTruck.updateMany({ where: { id, cargoId: admin.cargoId, status: 'LOADED' }, data: { status: 'ARRIVED', arrivedAt: new Date() } })
  if (!r.count) return NextResponse.json({ error: 'Машин аль хэдийн буусан' }, { status: 409 })
  await prisma.emcParcel.updateMany({ where: { truckId: id, cargoId: admin.cargoId }, data: { status: 'ARRIVED' } })
  await notifyTruck(id, nos => `${nos} УБ-д буулаа`, `«${truck.name}» машин Улаанбаатарт ирж буулаа`)
  return NextResponse.json({ ok: true })
}
