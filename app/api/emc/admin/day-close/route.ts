// EMC админ: өдрийн тооцоо дуусгах. GET ?date= — тооцоо үүсээгүй каргонууд, хаагдсан эсэх; POST { date } — «зөв» гэж баталгаажуулна
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'
import { groupCargos, ubToday } from '@/lib/emc-bill'

async function state(cargoId: number, date: string) {
  const [cargos, billed, closed] = await Promise.all([
    groupCargos(),
    prisma.emcBill.findMany({ where: { cargoId, date }, select: { targetCargoId: true }, distinct: ['targetCargoId'] }),
    prisma.emcDayClose.findUnique({ where: { cargoId_date: { cargoId, date } } }),
  ])
  const has = new Set(billed.map(b => b.targetCargoId))
  return { date, billedCount: has.size, missing: cargos.filter(c => !has.has(c.id)), closed: closed ? { at: closed.closedAt, by: closed.closedBy } : null }
}

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const d = req.nextUrl.searchParams.get('date')
  return NextResponse.json(await state(admin.cargoId, d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ubToday()))
}

export async function POST(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const d = (await req.json().catch(() => ({})))?.date
  const date = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ubToday()
  const s = await state(admin.cargoId, date)
  const actor = await prisma.user.findUnique({ where: { id: admin.userId }, select: { name: true } })
  await prisma.emcDayClose.upsert({
    where: { cargoId_date: { cargoId: admin.cargoId, date } },
    create: { cargoId: admin.cargoId, date, noBill: s.missing.map(c => c.id), closedBy: actor?.name ?? null },
    update: { noBill: s.missing.map(c => c.id), closedBy: actor?.name ?? null, closedAt: new Date() },
  })
  return NextResponse.json({ ok: true })
}
