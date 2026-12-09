import { NextRequest, NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import crypto from 'crypto'
import { erlianConfig, erlianToken, erlianAuthed, ERLIAN_COOKIE } from '@/lib/erlian'

const limiter = new Ratelimit({
  redis: new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! }),
  limiter: Ratelimit.slidingWindow(10, '1 h'), prefix: 'erlian-login',
})

// Нэвтэрсэн эсэх (хуудас ачаалахад)
export async function GET(req: NextRequest) {
  return NextResponse.json({ ok: await erlianAuthed(req) })
}

// POST { code } — super admin-ын тохируулсан кодтой тулгана
export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!(await limiter.limit(ip)).success) return NextResponse.json({ error: 'Олон удаа буруу оролдлоо. 1 цагийн дараа дахин оролдоно уу. / 尝试次数过多，请1小时后再试' }, { status: 429 })
  const { code } = await req.json().catch(() => ({}))
  const cfg = await erlianConfig()
  const a = Buffer.from(String(code ?? '').trim()), b = Buffer.from(cfg.code)
  if (!cfg.code || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: 'Код буруу байна / 密码错误' }, { status: 401 })
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ERLIAN_COOKIE, erlianToken(cfg.code), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 })
  return res
}
