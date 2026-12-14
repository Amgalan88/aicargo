// Группийн каргоны админ: EMC-ээс ирсэн ачилтын тооцоо. GET — жагсаалт (?refresh=id — QPay төлөгдсөн эсэх);
// POST { id } — нэг, { ids } — сонгосон хэд хэдэн, { all } — бүх тооцооны QPay холбоос (EMC-ийн Byl)
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { billStatus, startBillPay, startAllBillPay } from '@/lib/emc-bill'
import { refreshBillPay, refreshAllPay, emcBylAccount } from '@/lib/emc-pay'

async function guard(req: NextRequest) {
  const u = await getVerifiedUserFromRequest(req)
  if (!u) return { error: unauthorized() }
  if (u.role !== 'ADMIN' || !u.cargoId) return { error: forbidden() }
  const c = await prisma.cargo.findUnique({ where: { id: u.cargoId }, select: { groupId: true } })
  if (!c?.groupId) return { error: NextResponse.json({ error: 'Групп байхгүй' }, { status: 403 }) }
  return { cargoId: u.cargoId }
}

export async function GET(req: NextRequest) {
  const g = await guard(req); if ('error' in g) return g.error
  const all = Number(req.nextUrl.searchParams.get('refreshAll'))
  if (Number.isInteger(all) && all > 0) return NextResponse.json({ paid: await refreshAllPay(all, g.cargoId) })
  const refresh = Number(req.nextUrl.searchParams.get('refresh'))
  if (Number.isInteger(refresh) && refresh > 0) return NextResponse.json({ paid: await refreshBillPay(refresh, g.cargoId) })
  const bills = await prisma.emcBill.findMany({
    where: { targetCargoId: g.cargoId }, orderBy: [{ date: 'desc' }, { id: 'desc' }], take: 200,
    select: { id: true, date: true, volumeM3: true, weightKg: true, rateM3: true, rateKg: true, amountMnt: true, note: true, ledgerPhotos: true, goodsPhotos: true, dueAt: true, paidAt: true, paidBy: true, createdAt: true },
  })
  // EMC-ээс ирсэн уншаагүй мэдэгдлүүд
  const notices = await prisma.notification.findMany({ where: { cargoId: g.cargoId, type: 'EMC', read: false, archived: false }, orderBy: { id: 'desc' }, take: 5, select: { id: true, body: true, createdAt: true } })
  const rows = bills.map(b => ({ ...b, status: billStatus(b) }))
  const open = rows.filter(b => b.status !== 'paid')
  return NextResponse.json({ bills: rows, notices, qpay: !!emcBylAccount(), totals: { unpaid: open.reduce((a, b) => a + b.amountMnt, 0), overdue: open.filter(b => b.status === 'overdue').reduce((a, b) => a + b.amountMnt, 0), openCount: open.length } })
}

export async function POST(req: NextRequest) {
  const g = await guard(req); if ('error' in g) return g.error
  const body = await req.json().catch(() => ({}))
  try {
    // Сонгосон (эсвэл төлөөгүй бүх) тооцоо нэг нэхэмжлэхээр
    if (body?.all || body?.ids !== undefined) {
      let ids: number[] | undefined
      if (body.ids !== undefined) {
        ids = Array.isArray(body.ids) ? [...new Set<number>(body.ids)] : []
        if (!ids.length || ids.length > 200 || !ids.every(x => Number.isInteger(x) && x > 0)) return NextResponse.json({ error: 'Төлөх тооцоогоо сонгоно уу' }, { status: 400 })
      }
      const a = await startAllBillPay(g.cargoId, ids)
      if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
      return NextResponse.json(a)
    }
    const r = await startBillPay(Number(body?.id), g.cargoId)
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status })
    return NextResponse.json({ url: r.url })
  } catch (e) {
    console.error('[emc-bill-pay]', e)
    return NextResponse.json({ error: 'QPay нэхэмжлэх үүсгэж чадсангүй. Дахин оролдоно уу' }, { status: 502 })
  }
}
