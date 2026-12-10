// /erlian: аль ч каргод олдоогүй ачааг TT каргоны эзэнгүй ачааны санд хадгална (зураг + трак код + ₮ үнэ).
import { NextRequest, NextResponse } from 'next/server'
import { v2 as cloudinary } from 'cloudinary'
import { prisma } from '@/lib/prisma'
import { erlianAuth, erlianRole, erlianActor, erlianLog } from '@/lib/erlian'
import { validImage } from '@/lib/label-read'
import { parseTrackCode } from '@/lib/track-code'
import { parsePhone } from '@/lib/phone'

export const maxDuration = 60

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

export async function POST(req: NextRequest) {
  const auth = await erlianAuth(req)
  if (auth?.role !== 'erlian') return NextResponse.json({ error: 'Код оруулна уу / 请输入密码' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const trackCode = parseTrackCode(body?.trackCode)
  if (!trackCode) return NextResponse.json({ error: 'Трак код буруу / 单号有误' }, { status: 400 })
  const priceMnt = Math.round(Number(body?.priceMnt))
  if (!Number.isFinite(priceMnt) || priceMnt <= 0 || priceMnt > 10_000_000) return NextResponse.json({ error: 'Үнийг ₮-өөр оруулна уу / 请输入价格（图格里克）' }, { status: 400 })
  const img = validImage(body?.image)
  if (!img) return NextResponse.json({ error: 'Зураг алга / 缺少图片' }, { status: 400 })

  // Хурдны тулд: каргод бүртгэлтэй эсэхийн шалгалт, зургийн upload зэрэг явна. Клиент зургийг аль хэдийн
  // ~1400px JPEG болгож шахсан тул Cloudinary дээр дахин боловсруулахгүй (upload-ыг удаашруулдаг байв)
  const [taken, up] = await Promise.all([
    prisma.shipment.findFirst({ where: { trackCode }, select: { cargo: { select: { name: true } } } }),
    cloudinary.uploader.upload(`data:${img.mediaType};base64,${img.data}`, { folder: 'erlian-tt' }),
  ])
  if (taken) {
    void cloudinary.uploader.destroy(up.public_id).catch(() => {})
    return NextResponse.json({ error: `${taken.cargo.name} каргод бүртгэлтэй / 已登记` }, { status: 409 })
  }
  const phone = parsePhone(body?.phone) ?? null
  const row = await prisma.erlianParcel.upsert({
    where: { trackCode },
    create: { trackCode, phone, imageUrl: up.secure_url, priceMnt, source: auth.source },
    update: { phone, imageUrl: up.secure_url, priceMnt, source: auth.source },
  })
  await erlianLog(await erlianActor(auth), 'save', trackCode, `₮${priceMnt.toLocaleString('en-US')}${phone ? ` · ${phone}` : ''}`)
  return NextResponse.json({ ok: true, id: row.id })
}

// TT санд хадгалсан сүүлийн ачаа (Эрээний ажилтанд)
export async function GET(req: NextRequest) {
  // Эрээн: сүүлд хадгалсан; УБ: олгох (state=open) / олгосон (state=handed), трак кодоор хайна
  const role = await erlianRole(req)
  if (!role) return NextResponse.json({ error: 'Код оруулна уу / 请输入密码' }, { status: 401 })
  const state = req.nextUrl.searchParams.get('state')
  const raw = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  const q = raw ? (parseTrackCode(raw) ?? raw.toUpperCase()) : ''
  const parcels = await prisma.erlianParcel.findMany({
    where: {
      ...(q ? { trackCode: { contains: q } } : {}),
      ...(state === 'open' ? { handedAt: null, foundAt: null } : state === 'handed' ? { handedAt: { not: null } } : state === 'found' ? { handedAt: null, foundAt: { not: null } } : {}),
    },
    orderBy: state === 'handed' ? { handedAt: 'desc' } : state === 'found' ? { foundAt: 'desc' } : { createdAt: 'desc' }, take: 100,
    select: { id: true, trackCode: true, imageUrl: true, priceMnt: true, source: true, createdAt: true, handedAt: true, handedPhone: true, handedBy: true, foundAt: true, foundBy: true },
  })
  return NextResponse.json({ parcels })
}
