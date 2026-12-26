// EMC админ: GET ?to=YYYY-MM-DD — тэр өдрийг хүртэлх (ачилтын өдрөөр) тооцоо каргоор нэгтгэж, задаргаатай
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'
import { billStatus, groupCargos, ubToday } from '@/lib/emc-bill'
import { isUbDate, summarizeBills } from '@/lib/emc-summary'

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const q = req.nextUrl.searchParams.get('to')
  const to = isUbDate(q) ? q : ubToday()
  const [bills, group] = await Promise.all([
    prisma.emcBill.findMany({
      where: { cargoId: admin.cargoId, date: { lte: to } },
      select: { id: true, targetCargoId: true, date: true, volumeM3: true, weightKg: true, amountMnt: true, note: true, dueAt: true, paidAt: true, paidBy: true },
    }),
    groupCargos(),
  ])
  // Группээс гарсан карго ч тооцоотойгоо харагдана
  const names = new Map(group.map(c => [c.id, c]))
  const missing = [...new Set(bills.map(b => b.targetCargoId))].filter(id => !names.has(id))
  if (missing.length) for (const c of await prisma.cargo.findMany({ where: { id: { in: missing } }, select: { id: true, name: true } })) names.set(c.id, { id: c.id, name: c.name, group: '' })
  const { rows, totals } = summarizeBills(bills, to)
  return NextResponse.json({
    to,
    totals,
    rows: rows.map(r => ({
      ...r,
      cargo: names.get(r.cargoId) ?? { id: r.cargoId, name: '—', group: '' },
      bills: r.bills.map(b => ({ id: b.id, date: b.date, volumeM3: b.volumeM3, weightKg: b.weightKg, amountMnt: b.amountMnt, note: b.note, paidAt: b.paidAt, paidBy: b.paidBy, status: billStatus(b) })),
    })),
  })
}
