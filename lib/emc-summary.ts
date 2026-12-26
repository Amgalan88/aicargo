// EMC нэгтгэл: сонгосон өдрийг хүртэлх (ачилтын өдрөөр) тооцоог каргоор нэгтгэнэ.
// Төлсөн / үлдэгдэл нь өнөөдрийн төлвөөр — тэр өдрийг хүртэлх ачилтаас одоо хэд нь төлөгдөөгүй байна.
export type SumBill = { id: number; date: string; amountMnt: number; paidAt: Date | string | null; dueAt: Date | string; targetCargoId: number }
export type CargoSum<B extends SumBill> = {
  cargoId: number; count: number; total: number; paid: number; unpaid: number; unpaidCount: number; overdue: number; first: string; last: string; bills: B[]
}
export type SumTotals = { count: number; total: number; paid: number; unpaid: number; unpaidCount: number; overdue: number; cargos: number; debtors: number }

export const isUbDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))

export function summarizeBills<B extends SumBill>(bills: B[], to: string, now = new Date()): { rows: CargoSum<B>[]; totals: SumTotals } {
  const m = new Map<number, CargoSum<B>>()
  for (const b of bills) {
    if (b.date > to) continue
    const r = m.get(b.targetCargoId) ?? { cargoId: b.targetCargoId, count: 0, total: 0, paid: 0, unpaid: 0, unpaidCount: 0, overdue: 0, first: b.date, last: b.date, bills: [] }
    m.set(b.targetCargoId, r)
    r.count++; r.total += b.amountMnt; r.bills.push(b)
    if (b.date < r.first) r.first = b.date
    if (b.date > r.last) r.last = b.date
    if (b.paidAt) r.paid += b.amountMnt
    else {
      r.unpaid += b.amountMnt; r.unpaidCount++
      if (new Date(b.dueAt).getTime() < now.getTime()) r.overdue += b.amountMnt
    }
  }
  const rows = [...m.values()]
  for (const r of rows) r.bills.sort((x, y) => y.date.localeCompare(x.date) || y.id - x.id)
  // Үлдэгдэл ихтэй нь дээрээ, дараа нь нийт дүнгээр
  rows.sort((a, b) => b.unpaid - a.unpaid || b.total - a.total || a.cargoId - b.cargoId)
  const sum = (k: 'count' | 'total' | 'paid' | 'unpaid' | 'unpaidCount' | 'overdue') => rows.reduce((s, r) => s + r[k], 0)
  return {
    rows,
    totals: { count: sum('count'), total: sum('total'), paid: sum('paid'), unpaid: sum('unpaid'), unpaidCount: sum('unpaidCount'), overdue: sum('overdue'), cargos: rows.length, debtors: rows.filter(r => r.unpaid > 0).length },
  }
}
