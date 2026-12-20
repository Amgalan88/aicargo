// emc.aicargo.mn: өдрийн ачилтын тооцооны тайлан (Эрээний захиралд) — карго бүрээр нэгтгэж, тооцоогүй каргонуудыг жагсаана
import { prisma } from './prisma'
import { groupCargos } from './emc-bill'

export type ReportRow = { cargo: string; group: string; m3: number; kg: number; amount: number; bills: number; paid: number }
export type DayReport = {
  date: string
  rows: ReportRow[]
  totals: { cargos: number; m3: number; kg: number; amount: number; paid: number }
  missing: { name: string; group: string }[]
  closed: boolean
}

// Урт салбарын нэрийг тайланд товчлох
export const shortCargo = (n: string) => n
  .replace(/^Эрээнээс MGL карго - Эрдэнэт салбар - Сор карго$/, 'Сор карго (MGL · Эрдэнэт)')
  .replace(/^Эрээнээс MGL карго · (.+?)( салбар)?$/, 'MGL карго · $1')
  .replace(/^AZ CARGO-Ereenees MGL \/ саппоро салбар$/, 'AZ CARGO (саппоро салбар)')

// hide — зөвхөн тайлангийн зурагт харуулахгүй каргонууд (группээс хасахгүй)
export async function dayReport(cargoId: number, date: string, hide: Set<number> = new Set()): Promise<DayReport> {
  const [bills, cargos, close] = await Promise.all([
    prisma.emcBill.findMany({ where: { cargoId, date }, select: { targetCargoId: true, volumeM3: true, weightKg: true, amountMnt: true, paidAt: true } }),
    groupCargos(),
    prisma.emcDayClose.findUnique({ where: { cargoId_date: { cargoId, date } } }),
  ])
  const cn = new Map(cargos.map(c => [c.id, c]))
  const by = new Map<number, ReportRow>()
  for (const b of bills) {
    if (hide.has(b.targetCargoId)) continue
    const c = cn.get(b.targetCargoId)
    const e = by.get(b.targetCargoId) ?? { cargo: c ? shortCargo(c.name) : `#${b.targetCargoId}`, group: c?.group ?? '', m3: 0, kg: 0, amount: 0, bills: 0, paid: 0 }
    e.m3 += Number(b.volumeM3 ?? 0); e.kg += Number(b.weightKg ?? 0); e.amount += b.amountMnt; e.bills++
    if (b.paidAt) e.paid += b.amountMnt
    by.set(b.targetCargoId, e)
  }
  const rows = [...by.values()].sort((a, b) => b.amount - a.amount)
  return {
    date, rows,
    totals: rows.reduce((t, r) => ({ cargos: t.cargos + 1, m3: t.m3 + r.m3, kg: t.kg + r.kg, amount: t.amount + r.amount, paid: t.paid + r.paid }), { cargos: 0, m3: 0, kg: 0, amount: 0, paid: 0 }),
    missing: cargos.filter(c => !by.has(c.id) && !hide.has(c.id)).map(c => ({ name: shortCargo(c.name), group: c.group })),
    closed: !!close,
  }
}
