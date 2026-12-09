// /erlian: трак код (бичсэн) эсвэл шошгоны зургаар аль каргоных болохыг хайна. TT санд байгааг ч харуулна.
import { NextRequest, NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { prisma } from '@/lib/prisma'
import { erlianAuthed } from '@/lib/erlian'
import { validImage, readLabelImage } from '@/lib/label-read'
import { lookupCodes, lookupPhones, hasHit } from '@/lib/cargo-lookup'
import { parseTrackCode } from '@/lib/track-code'

export const maxDuration = 60

const photoLimit = new Ratelimit({
  redis: new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! }),
  limiter: Ratelimit.slidingWindow(1000, '1 d'), prefix: 'erlian-photo',
})

export async function POST(req: NextRequest) {
  if (!(await erlianAuthed(req))) return NextResponse.json({ error: 'Код оруулна уу / 请输入密码' }, { status: 401 })
  const body = await req.json().catch(() => ({}))

  let codes: string[] = [], phones: string[] = []
  if (body?.image) {
    const img = validImage(body.image)
    if (!img) return NextResponse.json({ error: 'Зураг хэт том байна / 图片过大' }, { status: 400 })
    if (!(await photoLimit.limit('all')).success) return NextResponse.json({ error: 'Өнөөдрийн хязгаар дууслаа / 今日次数已用完' }, { status: 429 })
    const r = await readLabelImage(img, 'erlian')
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status })
    codes = r.codes; phones = r.phones
  } else {
    const code = parseTrackCode(body?.code)
    if (!code) return NextResponse.json({ error: 'Трак код буруу / 单号有误' }, { status: 400 })
    codes = [code]
  }

  const items = [...await lookupCodes(codes), ...await lookupPhones(phones)]
  const tt = codes.length ? await prisma.erlianParcel.findMany({ where: { trackCode: { in: codes } }, select: { trackCode: true, priceMnt: true, createdAt: true } }) : []
  return NextResponse.json({ codes, phones, items, found: hasHit(items), tt })
}
