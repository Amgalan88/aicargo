// AI туслахын зардлын хамгаалалт (Upstash Redis): админ өдөрт DAILY_QUESTIONS асуулт, DAILY_IMAGE_REQUESTS зураг илгээлт,
// сарын нийт зардал ба каргон бүрийн сарын зардал хязгаартай. Redis ажиллахгүй бол хүсэлтийг хаахгүй.
import { Redis } from '@upstash/redis'

// Асуулт ~$0.0005–0.0015 тул өдрийн хязгаар өндөр; зардлыг доорх сарын $ хязгаар хамгаална
export const DAILY_QUESTIONS = 100
const MONTHLY_USD = Number(process.env.ASSISTANT_MONTHLY_USD) || 30
const CARGO_MONTHLY_USD = Number(process.env.ASSISTANT_CARGO_MONTHLY_USD) || 5

// Claude Haiku 5.5 (prompt ≤100K токен), $ / 1M токен
const PRICE = { input: 0.10, output: 0.50, cacheWrite: 0.125, cacheRead: 0.01 }

export type Usage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }
export function usageUsd(u: Usage): number {
  return (u.input_tokens * PRICE.input + u.output_tokens * PRICE.output
    + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite + (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead) / 1e6
}

const url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN
const redis = url && token ? new Redis({ url, token }) : null
const ub = (now: Date) => new Date(now.getTime() + 8 * 3600_000).toISOString()

// Дуу (яриа таних, унших): асуултын тоонд орохгүй, зөвхөн сарын зардлын хязгаарыг шалгана
export async function monthlyBudgetOk(cargoId: number, now = new Date()): Promise<boolean> {
  if (!redis) return true
  try {
    const month = ub(now).slice(0, 7)
    const [total, cargo] = await Promise.all([redis.get<number>(`asst:usd:${month}`), redis.get<number>(`asst:usd:${cargoId}:${month}`)])
    return Number(total ?? 0) < MONTHLY_USD && Number(cargo ?? 0) < CARGO_MONTHLY_USD
  } catch (e) {
    console.error('[assistant-budget] check', e)
    return true
  }
}

// Шошгоны зураг уншуулах (нэг удаад 8 хүртэл зураг) — асуултаас тусдаа өдрийн хязгаар,
// зураг их оруулсан ч асуулт асуух эрх хэвээр үлдэнэ. Мөнгөний хязгаар хоёуланд нь нэг.
export const DAILY_IMAGE_REQUESTS = 100

export async function reserveQuestion(userId: number, cargoId: number, now = new Date(), kind: 'question' | 'image' = 'question'): Promise<{ ok: true; remaining: number } | { ok: false; error: string }> {
  const limit = kind === 'image' ? DAILY_IMAGE_REQUESTS : DAILY_QUESTIONS
  if (!redis) return { ok: true, remaining: limit }
  try {
    const month = ub(now).slice(0, 7)
    const [total, cargo] = await Promise.all([redis.get<number>(`asst:usd:${month}`), redis.get<number>(`asst:usd:${cargoId}:${month}`)])
    if (Number(total ?? 0) >= MONTHLY_USD || Number(cargo ?? 0) >= CARGO_MONTHLY_USD) {
      return { ok: false, error: 'Энэ сарын AI-ийн эрх дууслаа. Бэлэн асуултууд ажилласаар байна.' }
    }
    const dayKey = `asst:${kind === 'image' ? 'img' : 'q'}:${userId}:${ub(now).slice(0, 10)}`
    const used = await redis.incr(dayKey)
    if (used === 1) await redis.expire(dayKey, 2 * 86_400)
    if (used > limit) {
      return {
        ok: false,
        error: kind === 'image'
          ? `Өнөөдрийн ${limit} удаа зураг илгээх эрх дууслаа. Маргааш дахин оролдоно уу — асуулт асуух эрх хэвээр.`
          : `Өнөөдрийн ${limit} асуултын эрх дууслаа. Маргааш дахин асуугаарай. Бэлэн асуултууд ажилласаар байна.`,
      }
    }
    return { ok: true, remaining: limit - used }
  } catch (e) {
    console.error('[assistant-budget] reserve', e)
    return { ok: true, remaining: limit }
  }
}

export async function recordSpend(cargoId: number, usd: number, now = new Date()) {
  if (!redis || !(usd > 0)) return
  try {
    const month = ub(now).slice(0, 7)
    for (const key of [`asst:usd:${month}`, `asst:usd:${cargoId}:${month}`]) {
      await redis.incrbyfloat(key, usd)
      await redis.expire(key, 40 * 86_400)
    }
  } catch (e) {
    console.error('[assistant-budget] record', e)
  }
}
