// Баримтын одоогийн бодит дүн. HandoverReceipt.netMnt нь олголтын мөчийн хуулбар (хэзээ ч өөрчлөгдөхгүй).
// Олгосны дараа үнэ засах, ачааг баримтаас салгах бүр ShipmentPriceChange мөр (receiptId-тай) үлдээдэг тул
// бодит цэвэр дүн = netMnt + Σ(шинэ үнэ − хуучин үнэ − VIP хөнгөлөлтийн зөрүү). Зарцуулсан оноо баримтад тогтмол.
import { Prisma } from '@prisma/client'
import type { Db } from './loyalty'

const GROSS = Prisma.sql`coalesce(pc."newPrice", 0) - coalesce(pc."oldPrice", 0)`
const NET = Prisma.sql`coalesce(pc."newPrice", 0) - coalesce(pc."oldPrice", 0) - pc."vipDiscountDeltaMnt"`

/** receiptId → цэвэр дүнгийн зөрүү (₮). Өөрчлөлтгүй баримт map-д орохгүй. */
export async function receiptNetDeltas(db: Db, cargoId: number, receiptIds: number[]): Promise<Map<number, number>> {
  const ids = [...new Set(receiptIds.filter(Number.isInteger))]
  if (!ids.length) return new Map()
  const rows = await db.$queryRaw<{ id: number; d: number }[]>(Prisma.sql`
    SELECT pc."receiptId" AS id, sum(${NET})::float AS d
    FROM "ShipmentPriceChange" pc
    WHERE pc."cargoId" = ${cargoId} AND pc."receiptId" = ANY(${ids}::int[])
    GROUP BY 1`)
  return new Map(rows.map(r => [r.id, r.d]))
}

/** Хүчинтэй баримтуудын зөрүүний нийлбэр — хугацаа/утасны шүүлтээр, утсаар бүлэглэсэн. */
export async function receiptNetDeltaSum(db: Db, cargoId: number, f: { from?: Date; to?: Date; phones?: string[] } = {}) {
  const rows = await db.$queryRaw<{ phone: string | null; d: number }[]>(Prisma.sql`
    SELECT r.phone, sum(${NET})::float AS d
    FROM "ShipmentPriceChange" pc
    JOIN "HandoverReceipt" r ON r.id = pc."receiptId" AND r."cargoId" = pc."cargoId"
    WHERE pc."cargoId" = ${cargoId} AND r."voidedAt" IS NULL
      ${f.from ? Prisma.sql`AND r."createdAt" >= ${f.from}` : Prisma.empty}
      ${f.to ? Prisma.sql`AND r."createdAt" <= ${f.to}` : Prisma.empty}
      ${f.phones ? Prisma.sql`AND r.phone = ANY(${f.phones}::text[])` : Prisma.empty}
    GROUP BY r.phone`)
  const byPhone = new Map<string, number>()
  let total = 0
  for (const r of rows) { total += r.d; if (r.phone) byPhone.set(r.phone, (byPhone.get(r.phone) ?? 0) + r.d) }
  return { total, byPhone }
}

/** SQL хэсэг: баримт бүрийн (gross, vip, net) зөрүү — LEFT JOIN-д ашиглана (alias: adj, түлхүүр "receiptId"). */
export function receiptAdjJoin(cargoId: number) {
  return Prisma.sql`LEFT JOIN (
    SELECT pc."receiptId", sum(${GROSS})::float AS g, sum(pc."vipDiscountDeltaMnt")::float AS v, sum(${NET})::float AS n
    FROM "ShipmentPriceChange" pc WHERE pc."cargoId" = ${cargoId} AND pc."receiptId" IS NOT NULL GROUP BY 1
  ) adj ON adj."receiptId" = r.id`
}
