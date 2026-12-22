// «Огноогоор буцаах»: тухайн өдрийн «Ирсэн» бүртгэлийг Excel импорт тус бүрээр, гараар бүртгэснийг тусад нь бүлэглэнэ.
// Excel импорт бүх мөрөнд НЭГ ижил arrivedAt бичдэг (app/api/admin/arrived PUT) тул ≥2 ачаатай ижил цаг = нэг импорт.
// Ганц ачаатай цагууд — гараар / сканнераар нэг нэгээр нь бүртгэсэн.

export type BatchRow = { arrivedAt?: string | Date | null }
export type ArrivalBatch<T> = { key: string; kind: 'import' | 'manual'; start: string; end: string; stamps: string[]; rows: T[] }

export function groupArrivalBatches<T extends BatchRow>(rows: T[]): ArrivalBatch<T>[] {
  const byStamp = new Map<number, T[]>()
  for (const r of rows) {
    if (!r.arrivedAt) continue
    const t = new Date(r.arrivedAt).getTime()
    if (!Number.isFinite(t)) continue
    const l = byStamp.get(t); if (l) l.push(r); else byStamp.set(t, [r])
  }
  const iso = (t: number) => new Date(t).toISOString()
  const imports: ArrivalBatch<T>[] = []
  const manual: { t: number; rows: T[] }[] = []
  for (const t of [...byStamp.keys()].sort((a, b) => a - b)) {
    const g = byStamp.get(t)!
    if (g.length < 2) { manual.push({ t, rows: g }); continue }
    // Файл бүр нэг хүсэлтээр (нэг цагаар) орно — хэдхэн секундын зайтай хоёр файл ч тусдаа импорт
    imports.push({ key: `import:${iso(t)}`, kind: 'import', start: iso(t), end: iso(t), stamps: [iso(t)], rows: [...g] })
  }
  const out = [...imports]
  if (manual.length) out.push({ key: 'manual', kind: 'manual', start: iso(manual[0].t), end: iso(manual[manual.length - 1].t), stamps: manual.map(m => iso(m.t)), rows: manual.flatMap(m => m.rows) })
  return out
}
