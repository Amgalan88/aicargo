// aicargo.mn нүүр: шошгоны зураг → трак код, монгол утас уншиж аль каргоных болохыг хэлнэ (нэвтрэхгүй).
// POST { image: { mediaType, data(base64) } }. DB-д бичихгүй. AI зардалтай тул IP болон нийт өдрийн хязгаартай.
import { NextRequest, NextResponse } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { prisma } from '@/lib/prisma'
import { getAnthropic } from '@/lib/anthropic'
import { readLabels, IMAGE_TYPES, type VisionImage } from '@/lib/assistant-vision'
import { parseTrackCode } from '@/lib/track-code'
import { parsePhone } from '@/lib/phone'
import { cargoAddresses } from '@/lib/ereen-address'

export const maxDuration = 60

const MAX_B64 = 1_500_000

const redis = new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! })
const perIp = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(15, '1 d'), prefix: 'track-photo-ip' })
const global = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(500, '1 d'), prefix: 'track-photo-all' })

type TrackHit = { cargo: string; status: string; phone: string | null; name: string | null; price: number | null; updatedAt: Date }
export type PhotoItem =
  | { kind: 'track'; code: string; matches: TrackHit[] }
  | { kind: 'phone'; phone: string; cargos: { cargo: string; name: string | null; ereen: boolean }[] }

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const img = body?.image
  if (!img || !IMAGE_TYPES.includes(img.mediaType) || typeof img.data !== 'string' || img.data.length < 100 || img.data.length > MAX_B64) {
    return NextResponse.json({ error: 'Зураг алга эсвэл хэт том байна' }, { status: 400 })
  }
  const client = getAnthropic()
  if (!client) return NextResponse.json({ error: 'Зураг унших боломж одоохондоо алга' }, { status: 503 })

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const [a, b] = await Promise.all([perIp.limit(ip), global.limit('all')])
  if (!a.success || !b.success) return NextResponse.json({ error: 'Өнөөдрийн зураг шалгах хязгаар дууслаа. Трак кодоо гараар оруулна уу.' }, { status: 429 })

  let labels: { trackCode: string; phone: string }[]
  try {
    const r = await readLabels(client, [{ mediaType: img.mediaType, data: img.data } as VisionImage], '', [])
    labels = r.labels
    console.log(JSON.stringify({ trackPhoto: true, labels: labels.length, usd: Number(r.usd.toFixed(5)) }))
  } catch (e) {
    console.error('[track-photo]', e)
    return NextResponse.json({ error: 'Зураг уншихад алдаа гарлаа. Дахин оролдоно уу.' }, { status: 502 })
  }

  const codes = [...new Set(labels.map(l => parseTrackCode(l.trackCode)).filter((c): c is string => !!c))].slice(0, 6)
  const phones = [...new Set(labels.map(l => parsePhone(l.phone)).filter((p): p is string => !!p))].slice(0, 4)
  if (!codes.length && !phones.length) {
    return NextResponse.json({ error: 'Зурагнаас трак код, утас олдсонгүй. Шошгыг ойроос, тод авна уу.' }, { status: 404 })
  }

  const items: PhotoItem[] = []

  if (codes.length) {
    const rows = await prisma.shipment.findMany({
      where: { trackCode: { in: codes } },
      select: { trackCode: true, status: true, phone: true, adminPrice: true, updatedAt: true, cargo: { select: { name: true } }, user: { select: { name: true, phone: true } } },
      orderBy: { updatedAt: 'desc' },
    })
    for (const code of codes) {
      items.push({
        kind: 'track', code,
        matches: rows.filter(r => r.trackCode === code).map(r => ({
          cargo: r.cargo.name, status: r.status,
          phone: r.user?.phone || r.phone || null, name: r.user?.name || null,
          price: r.adminPrice != null ? Number(r.adminPrice) : null, updatedAt: r.updatedAt,
        })),
      })
    }
  }

  if (phones.length) {
    const [users, loose, cargos] = await Promise.all([
      prisma.user.findMany({ where: { phone: { in: phones }, role: 'USER' }, select: { phone: true, name: true, cargo: { select: { name: true } } } }),
      prisma.shipment.findMany({ where: { phone: { in: phones }, userId: null }, distinct: ['cargoId', 'phone'], select: { phone: true, cargo: { select: { name: true } } } }),
      prisma.cargo.findMany({ select: { name: true, ereemTitle: true, ereemReceiver: true, ereemPhone: true, ereemRegion: true, ereemAddress: true, ereemAddresses: true } }),
    ])
    for (const phone of phones) {
      const list: { cargo: string; name: string | null; ereen: boolean }[] = []
      const seen = new Set<string>()
      const add = (cargo: string | undefined, name: string | null, ereen: boolean) => {
        const k = `${cargo}|${ereen}`
        if (!cargo || seen.has(k)) return
        seen.add(k); list.push({ cargo, name, ereen })
      }
      // Шошгон дээрх утас каргоны Эрээний хаягийнх байвал тэр карго руу илгээсэн ачаа
      for (const c of cargos) if (cargoAddresses(c).some(x => parsePhone(x.phone) === phone)) add(c.name, null, true)
      for (const u of users) if (u.phone === phone) add(u.cargo?.name, u.name || null, false)
      for (const s of loose) if (s.phone === phone) add(s.cargo.name, null, false)
      items.push({ kind: 'phone', phone, cargos: list })
    }
  }

  return NextResponse.json({ items })
}
