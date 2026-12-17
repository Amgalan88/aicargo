// EMC админ: группийн каргонуудад ачилтын тооцоо. GET ?status=unpaid|overdue|paid|all&date= ; POST — шинэ тооцоо
import { NextRequest, NextResponse } from 'next/server'
import { v2 as cloudinary } from 'cloudinary'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'
import { validImage } from '@/lib/label-read'
import { BILL_DUE_MS, billStatus, cargoReach, groupCargos, notifyCargoAdmins, ubToday } from '@/lib/emc-bill'

export const maxDuration = 60

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const num = (v: unknown) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null }
const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const status = req.nextUrl.searchParams.get('status') || 'all'
  const date = req.nextUrl.searchParams.get('date')
  const now = new Date()
  const where = {
    cargoId: admin.cargoId,
    ...(date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? { date } : {}),
    ...(status === 'paid' ? { paidAt: { not: null } } : status === 'unpaid' ? { paidAt: null, dueAt: { gte: now } } : status === 'overdue' ? { paidAt: null, dueAt: { lt: now } } : {}),
  }
  const [bills, cargos, open, last, perCargo] = await Promise.all([
    // Төлөөгүй нь бүгд, төлсөн нь сүүлд төлөгдсөн 300 — хуучин өр жагсаалтаас хэзээ ч унахгүй
    Promise.all([
      prisma.emcBill.findMany({ where: { AND: [where, { paidAt: null }] }, orderBy: [{ date: 'desc' }, { id: 'desc' }] }),
      prisma.emcBill.findMany({ where: { AND: [where, { paidAt: { not: null } }] }, orderBy: [{ paidAt: 'desc' }, { id: 'desc' }], take: 300 }),
    ]).then(([a, b]) => [...a, ...b].sort((x, y) => y.date.localeCompare(x.date) || y.id - x.id)),
    groupCargos(),
    prisma.emcBill.findMany({ where: { cargoId: admin.cargoId, paidAt: null }, select: { amountMnt: true, dueAt: true } }),
    // Карго бүрт сүүлд хэрэглэсэн үнэ — шинэ тооцоонд автоматаар бөглөнө
    prisma.emcBill.findMany({ where: { cargoId: admin.cargoId }, distinct: ['targetCargoId'], orderBy: { id: 'desc' }, select: { targetCargoId: true, rateM3: true, rateKg: true } }),
    // Каргоор: төлөөгүй тооцоонууд (хоцорсныг тусад нь)
    prisma.emcBill.findMany({ where: { cargoId: admin.cargoId, paidAt: null }, select: { targetCargoId: true, amountMnt: true, dueAt: true } }),
  ])
  const names = new Map(cargos.map(c => [c.id, c]))
  const reach = await cargoReach(cargos.map(c => c.id))
  const overdue = open.filter(b => b.dueAt < now)
  return NextResponse.json({
    bills: bills.map(b => ({ ...b, status: billStatus(b), cargo: names.get(b.targetCargoId) ?? { id: b.targetCargoId, name: '—', group: '' } })),
    cargos: cargos.map(c => ({ ...c, reach: reach.get(c.id) })),
    byCargo: Object.values(perCargo.reduce<Record<number, { cargo: { id: number; name: string; group: string }; count: number; unpaid: number; overdue: number; overdueCount: number }>>((m, b) => {
      const e = m[b.targetCargoId] ??= { cargo: names.get(b.targetCargoId) ?? { id: b.targetCargoId, name: '—', group: '' }, count: 0, unpaid: 0, overdue: 0, overdueCount: 0 }
      e.count++; e.unpaid += b.amountMnt
      if (b.dueAt < now) { e.overdue += b.amountMnt; e.overdueCount++ }
      return m
    }, {})).sort((a, b) => b.unpaid - a.unpaid),
    lastRates: Object.fromEntries(last.map(l => [l.targetCargoId, { rateM3: l.rateM3, rateKg: l.rateKg }])),
    totals: { unpaid: open.reduce((a, b) => a + b.amountMnt, 0), unpaidCount: open.length, overdue: overdue.reduce((a, b) => a + b.amountMnt, 0), overdueCount: overdue.length },
  })
}

export async function POST(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const target = Number(b?.targetCargoId)
  const cargo = Number.isInteger(target) ? await prisma.cargo.findFirst({ where: { id: target, groupId: { not: null } }, select: { id: true, name: true } }) : null
  if (!cargo) return NextResponse.json({ error: 'Каргогоо сонгоно уу' }, { status: 400 })
  const date = typeof b?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : ubToday()
  const volumeM3 = num(b?.volumeM3), weightKg = num(b?.weightKg)
  const rateM3 = Math.max(0, Math.round(Number(b?.rateM3) || 0)), rateKg = Math.max(0, Math.round(Number(b?.rateKg) || 0))
  const calc = Math.round((volumeM3 ?? 0) * rateM3 + (weightKg ?? 0) * rateKg)
  const amountMnt = b?.amountMnt != null && b.amountMnt !== '' ? Math.round(Number(b.amountMnt)) : calc
  if (!Number.isFinite(amountMnt) || amountMnt <= 0 || amountMnt > 2_000_000_000) return NextResponse.json({ error: 'Дүн буруу — м³ / кг, үнээ шалгана уу' }, { status: 400 })
  const ledger = (Array.isArray(b?.ledgerImages) ? b.ledgerImages : []).map(validImage).filter(Boolean).slice(0, 6)
  const goods = (Array.isArray(b?.goodsImages) ? b.goodsImages : []).map(validImage).filter(Boolean).slice(0, 6)
  const up = (imgs: { mediaType: string; data: string }[], kind: string) => Promise.all(imgs.map(i =>
    cloudinary.uploader.upload(`data:${i.mediaType};base64,${i.data}`, { folder: `emc/${admin.cargoId}/bills/${kind}` }).then(r => r.secure_url)))
  const [ledgerPhotos, goodsPhotos] = await Promise.all([up(ledger, 'ledger'), up(goods, 'goods')])
  const actor = await prisma.user.findUnique({ where: { id: admin.userId }, select: { name: true } })
  const bill = await prisma.emcBill.create({
    data: {
      cargoId: admin.cargoId, targetCargoId: cargo.id, date, volumeM3, weightKg, rateM3, rateKg, amountMnt,
      note: String(b?.note ?? '').trim().slice(0, 500) || null, ledgerPhotos, goodsPhotos,
      dueAt: new Date(Date.now() + BILL_DUE_MS), createdBy: actor?.name ?? null,
    },
  })
  const parts = [volumeM3 ? `${volumeM3} м³` : null, weightKg ? `${weightKg} кг` : null].filter(Boolean).join(' + ')
  const openCount = await prisma.emcBill.count({ where: { targetCargoId: cargo.id, paidAt: null } })
  const reached = await notifyCargoAdmins(cargo.id, `EMC ачилтын тооцоо · ${mnt(amountMnt)}`, `${date} ачилт${parts ? ` (${parts})` : ''} — 24 цагийн дотор төлнө үү${openCount > 1 ? ` · нийт ${openCount} тооцоо төлөөгүй` : ''}`)
  return NextResponse.json({ ok: true, id: bill.id, reached: reached.push || reached.email })
}
