// Хүргэлтийн үнэ. Хэрэглэгчийн дэлгэц, сервер хоёулаа үүгээр бодно.
// Гараар үнэ тавьсан (том) ачаа — тэр дүнгээр. Бусад ачаа — дүнгийн хувиар, нийт нь доод үнээс багагүй.
export interface DeliveryRate { deliveryFee: number | null; deliveryPct: number } // deliveryFee = доод үнэ ₮, null = хүргэлтгүй

export function deliveryFeeFor(items: { price: number; deliveryFee?: number | null }[], r: DeliveryRate): number {
  const manual = items.reduce((s, i) => s + (i.deliveryFee ?? 0), 0)
  const rest = items.filter(i => i.deliveryFee == null)
  if (!rest.length) return manual
  return Math.max(r.deliveryFee ?? 0, manual + Math.round(Math.round(rest.reduce((s, i) => s + i.price, 0)) * r.deliveryPct / 100))
}

/** Админы гараар бичсэн хүргэлтийн үнэ: хоосон → null (хувиар бодно), буруу → undefined */
export function parseDeliveryFee(raw: unknown): number | null | undefined {
  const s = String(raw ?? '').replace(/[₮,\s]/g, '')
  if (!s) return null
  const n = Number(s)
  return Number.isInteger(n) && n >= 0 && n <= 10_000_000 ? n : undefined
}
