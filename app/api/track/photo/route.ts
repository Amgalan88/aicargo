// aicargo.mn нүүр: шошгоны зураг → трак код, монгол утас уншиж аль каргоных болохыг хэлнэ (нэвтрэхгүй).
// POST { image: { mediaType, data(base64) } }. DB-д бичихгүй. AI зардалтай тул IP болон нийт өдрийн хязгаартай.
import { NextRequest, NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { validImage, readLabelImage } from '@/lib/label-read'
import { lookupCodes, lookupPhones } from '@/lib/cargo-lookup'

export const maxDuration = 60

const redis = new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! })
const perIp = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(15, '1 d'), prefix: 'track-photo-ip' })
const global = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(500, '1 d'), prefix: 'track-photo-all' })

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const img = validImage(body?.image)
  if (!img) return NextResponse.json({ error: 'Зураг алга эсвэл хэт том байна' }, { status: 400 })

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const [a, b] = await Promise.all([perIp.limit(ip), global.limit('all')])
  if (!a.success || !b.success) return NextResponse.json({ error: 'Өнөөдрийн зураг шалгах хязгаар дууслаа. Трак кодоо гараар оруулна уу.' }, { status: 429 })

  const r = await readLabelImage(img, 'landing')
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status })
  if (!r.codes.length && !r.phones.length) {
    return NextResponse.json({ error: 'Зурагнаас трак код, утас олдсонгүй. Шошгыг ойроос, тод авна уу.' }, { status: 404 })
  }
  return NextResponse.json({ items: [...await lookupCodes(r.codes), ...await lookupPhones(r.phones)] })
}
