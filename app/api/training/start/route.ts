import { NextRequest, NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { bylConfigured } from '@/lib/byl'
import { normalizePhone } from '@/lib/phone-verification'
import { startTrainingSignup } from '@/lib/training'
import { sessionOpen, trainingSession } from '@/lib/training-info'

// SMS баталгаажуулалтгүй тул нэхэмжлэх олноор үүсгэхээс IP-ээр хамгаална (гар утасны сүлжээнд олон хүн нэг IP хуваалцдаг — өргөн хязгаар)
const limiter = new Ratelimit({
  redis: new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! }),
  limiter: Ratelimit.slidingWindow(30, '10 m'), prefix: 'training-start',
})

// POST { phone, session } — QPay нэхэмжлэх (эсвэл аль хэдийн төлсөн бол шууд)
export async function POST(req: NextRequest) {
  if (!bylConfigured()) return NextResponse.json({ error: 'Онлайн төлбөр түр ажиллахгүй байна' }, { status: 503 })
  const body = await req.json().catch(() => ({}))
  const session = trainingSession(String(body.session ?? ''))
  if (!session) return NextResponse.json({ error: 'Сургалтын цагаа сонгоно уу' }, { status: 400 })
  if (!sessionOpen(session)) return NextResponse.json({ error: `${session.timeLabel} цагийн бүртгэл хаагдсан` }, { status: 410 })
  const phone = normalizePhone(String(body.phone ?? ''))
  if (!/^\d{8}$/.test(phone)) return NextResponse.json({ error: 'Утасны дугаар 8 оронтой байна' }, { status: 400 })
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!(await limiter.limit(ip)).success) return NextResponse.json({ error: 'Олон удаа оролдлоо. 10 минутын дараа дахин оролдоно уу' }, { status: 429 })
  try {
    const r = await startTrainingSignup(phone, session.key)
    if ('full' in r) return NextResponse.json({ error: `${session.timeLabel} цагийн суудал дүүрсэн` }, { status: 409 })
    return NextResponse.json(r)
  } catch (e) {
    console.error('training start', e)
    return NextResponse.json({ error: 'Төлбөрийн нэхэмжлэх үүсгэж чадсангүй. Дахин оролдоно уу' }, { status: 502 })
  }
}
