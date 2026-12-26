// EMC нэгтгэлийн өгөгдөл: тэр өдрийг хүртэлх тооцоо каргоор (API болон зурагт хамт ашиглана)
import { prisma } from '@/lib/prisma'
import { billStatus, groupCargos, type BillStatus } from '@/lib/emc-bill'
import { summarizeBills, type SumTotals } from '@/lib/emc-summary'

export type SummaryBill = { id: number; date: string; volumeM3: string | null; weightKg: string | null; amountMnt: number; note: string | null; paidAt: Date | null; paidBy: string | null; status: BillStatus }
export type SummaryRow = {
  cargoId: number; cargo: { id: number; name: string; group: string }
  count: number; total: number; paid: number; unpaid: number; unpaidCount: number; overdue: number; first: string; last: string; bills: SummaryBill[]
}

export async function loadSummary(cargoId: number, to: string): Promise<{ to: string; totals: SumTotals; rows: SummaryRow[] }> {
  const [bills, group] = await Promise.all([
    prisma.emcBill.findMany({
      where: { cargoId, date: { lte: to } },
      select: { id: true, targetCargoId: true, date: true, volumeM3: true, weightKg: true, amountMnt: true, note: true, dueAt: true, paidAt: true, paidBy: true },
    }),
    groupCargos(),
  ])
  // Группээс гарсан карго ч тооцоотойгоо харагдана
  const names = new Map(group.map(c => [c.id, c]))
  const missing = [...new Set(bills.map(b => b.targetCargoId))].filter(id => !names.has(id))
  if (missing.length) for (const c of await prisma.cargo.findMany({ where: { id: { in: missing } }, select: { id: true, name: true } })) names.set(c.id, { id: c.id, name: c.name, group: '' })
  const { rows, totals } = summarizeBills(bills, to)
  return {
    to,
    totals,
    rows: rows.map(r => ({
      ...r,
      cargo: names.get(r.cargoId) ?? { id: r.cargoId, name: '—', group: '' },
      bills: r.bills.map(b => ({
        id: b.id, date: b.date, volumeM3: b.volumeM3 == null ? null : String(b.volumeM3), weightKg: b.weightKg == null ? null : String(b.weightKg),
        amountMnt: b.amountMnt, note: b.note, paidAt: b.paidAt, paidBy: b.paidBy, status: billStatus(b),
      })),
    })),
  }
}
