// Хүргэлт гарах цагууд: "11:00,17:00" (Улаанбаатарын цаг, өдөр бүр). Хоосон бол цаг заахгүй.
const UB_MS = 8 * 3600_000, DAY_MS = 86_400_000

export const splitTimes = (s: string | null | undefined) => (s ? s.split(',').filter(Boolean) : [])

/** Админы оруулсан цагууд → эрэмбэлсэн, давхардалгүй. Буруу бол null */
export function cleanTimes(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null
  const list = [...new Set(raw.map(String).filter(Boolean))].sort()
  return list.length <= 12 && list.every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ? list.join(',') : null
}

/** now-ээс хойших хамгийн ойрын гарах цаг (өнөөдөр эсвэл маргааш) */
export function nextDeparture(times: string | null | undefined, now = new Date()): Date | null {
  const dayStart = Math.floor((now.getTime() + UB_MS) / DAY_MS) * DAY_MS - UB_MS
  const at = splitTimes(times).map(t => dayStart + (Number(t.slice(0, 2)) * 60 + Number(t.slice(3))) * 60_000)
  if (!at.length) return null
  return new Date(at.find(t => t > now.getTime()) ?? at[0] + DAY_MS)
}

/** Харуулахад: day 0 = өнөөдөр, 1 = маргааш, бусад нь date-ээр */
export function departParts(d: Date | string, now = new Date()) {
  const ub = new Date(new Date(d).getTime() + UB_MS)
  return {
    day: Math.floor(ub.getTime() / DAY_MS) - Math.floor((now.getTime() + UB_MS) / DAY_MS),
    date: `${ub.getUTCMonth() + 1}/${ub.getUTCDate()}`,
    time: ub.toISOString().slice(11, 16),
  }
}
