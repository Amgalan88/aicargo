// aicargo.mn/nameless — системд бүртгэлгүй каргонууд Эрээний TT сангийн эзэнгүй ачааг ЗӨВХӨН харна.
// GET ?q= — нэвтэрсэн бол жагсаалт; POST { code } — харах кодоор нэвтэрнэ (super admin тохируулна)
import { NextRequest, NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { prisma } from '@/lib/prisma'
import { erlianConfig, viewAuthed, viewCodeMatches, viewToken, NAMELESS_COOKIE } from '@/lib/erlian'
import { parseTrackCode } from '@/lib/track-code'

const limiter = new Ratelimit({
  redis: new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! }),
  limiter: Ratelimit.slidingWindow(10, '1 h'), prefix: 'nameless-view-login',
})

export async function GET(req: NextRequest) {
  if (!(await viewAuthed(req))) return NextResponse.json({ ok: false }, { status: 401 })
  const raw = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  const q = raw ? (parseTrackCode(raw) ?? raw.toUpperCase()) : ''
  const [cfg, parcels] = await Promise.all([
    erlianConfig(),
    prisma.erlianParcel.findMany({
      where: { handedAt: null, foundAt: null, ...(q ? { trackCode: { contains: q } } : {}) },
      orderBy: { createdAt: 'desc' }, take: 200,
      select: { id: true, trackCode: true, imageUrl: true, priceMnt: true, source: true, createdAt: true },
    }),
  ])
  return NextResponse.json({ ok: true, ttName: cfg.ttName, ttPhone: cfg.ttPhone, parcels })
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!(await limiter.limit(ip)).success) return NextResponse.json({ error: 'Олон удаа буруу оролдлоо. 1 цагийн дараа дахин оролдоно уу.' }, { status: 429 })
  const { code } = await req.json().catch(() => ({}))
  const cfg = await erlianConfig()
  const c = String(code ?? '').trim()
  if (!viewCodeMatches(cfg, c)) return NextResponse.json({ error: 'Код буруу байна' }, { status: 401 })
  const res = NextResponse.json({ ok: true })
  res.cookies.set(NAMELESS_COOKIE, viewToken(c), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 })
  return res
}

// Гарах
export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(NAMELESS_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 })
  return res
}
