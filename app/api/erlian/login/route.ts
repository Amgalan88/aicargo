import { NextRequest, NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { erlianConfig, erlianToken, erlianRole, roleForCode, ERLIAN_COOKIE } from '@/lib/erlian'

const limiter = new Ratelimit({
  redis: new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! }),
  limiter: Ratelimit.slidingWindow(10, '1 h'), prefix: 'erlian-login',
})

// Нэвтэрсэн эсэх, ямар эрхтэй (Эрээн / УБ)
export async function GET(req: NextRequest) {
  const role = await erlianRole(req)
  const cfg = role === 'ub' ? await erlianConfig() : null
  return NextResponse.json({ ok: !!role, role, ubName: cfg?.ubName ?? null })
}

// POST { code } — Эрээний эсвэл УБ-ын кодтой тулгана
export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!(await limiter.limit(ip)).success) return NextResponse.json({ error: 'Олон удаа буруу оролдлоо. 1 цагийн дараа дахин оролдоно уу. / 尝试次数过多，请1小时后再试' }, { status: 429 })
  const { code } = await req.json().catch(() => ({}))
  const cfg = await erlianConfig()
  const c = String(code ?? '').trim()
  const role = roleForCode(cfg, c)
  if (!role) return NextResponse.json({ error: 'Код буруу байна / 密码错误' }, { status: 401 })
  const res = NextResponse.json({ ok: true, role })
  res.cookies.set(ERLIAN_COOKIE, erlianToken(role, c), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 })
  return res
}
