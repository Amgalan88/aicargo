import { NextRequest, NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { erlianConfig, erlianAuth, matchCode, ERLIAN_COOKIE } from '@/lib/erlian'

const limiter = new Ratelimit({
  redis: new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! }),
  limiter: Ratelimit.slidingWindow(10, '1 h'), prefix: 'erlian-login',
})

// Нэвтэрсэн эсэх, ямар эрхтэй (Эрээн 9-24 / 5-24, УБ)
export async function GET(req: NextRequest) {
  const auth = await erlianAuth(req)
  const cfg = auth?.role === 'ub' ? await erlianConfig() : null
  return NextResponse.json({ ok: !!auth, role: auth?.role ?? null, source: auth?.source ?? null, ubName: cfg?.ubName ?? null })
}

// POST { code } — 3 кодын алинтай тохирохыг шалгана
export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!(await limiter.limit(ip)).success) return NextResponse.json({ error: 'Олон удаа буруу оролдлоо. 1 цагийн дараа дахин оролдоно уу. / 尝试次数过多，请1小时后再试' }, { status: 429 })
  const { code } = await req.json().catch(() => ({}))
  const m = matchCode(await erlianConfig(), String(code ?? '').trim())
  if (!m) return NextResponse.json({ error: 'Код буруу байна / 密码错误' }, { status: 401 })
  const res = NextResponse.json({ ok: true, role: m.role, source: m.source })
  res.cookies.set(ERLIAN_COOKIE, m.token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 })
  return res
}

// Гарах — cookie-г устгана
export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ERLIAN_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 })
  return res
}
