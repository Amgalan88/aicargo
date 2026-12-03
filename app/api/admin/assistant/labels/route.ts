// Админы туслах — шошгоны зураг уншиж Эрээн / Ирсэн бүртгэлийн төлөвлөгөө бэлдэнэ (DB-д бичихгүй).
// POST { images: [{ mediaType, data(base64) }], command, action?: 'ereen' | 'arrived' }
// Хадгалахыг клиент админы зөвшөөрлөөр /api/admin/bulk-import (Эрээн), /api/admin/arrived (Ирсэн)-ээр хийнэ.
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { getAnthropic } from '@/lib/anthropic'
import { recordSpend, reserveQuestion } from '@/lib/assistant-budget'
import { readLabels, planLabels, IMAGE_TYPES, type VisionImage, type LabelAction } from '@/lib/assistant-vision'
import { cargoAddresses } from '@/lib/ereen-address'
import { parsePhone } from '@/lib/phone'
import { assistantLabsFor } from '@/lib/assistant-labs'

export const maxDuration = 60

const MAX_IMAGES = 8
const MAX_B64 = 1_500_000 // ~1.1MB зураг (клиент ~1280px JPEG болгож шахна)

export async function POST(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN' || !admin.cargoId) return forbidden()
  const cargoId = admin.cargoId

  const labCargo = await prisma.cargo.findUnique({ where: { id: cargoId }, select: { slug: true } })
  if (!assistantLabsFor(labCargo?.slug)) return NextResponse.json({ error: 'Энэ боломж танай каргод хараахан нээгдээгүй байна' }, { status: 403 })

  const body = await req.json().catch(() => ({}))
  const forced: LabelAction | null = body.action === 'ereen' || body.action === 'arrived' ? body.action : null

  // Өмнө уншсан мөрүүдийг (тушаал тодорхойгүй байсан) сонгосон үйлдлээр дахин тулгах — AI дуудахгүй
  if (Array.isArray(body.labels) && forced) {
    const c = await prisma.cargo.findUnique({ where: { id: cargoId }, select: { assistantEnabled: true, ereemTitle: true, ereemReceiver: true, ereemPhone: true, ereemRegion: true, ereemAddress: true, ereemAddresses: true } })
    if (!c?.assistantEnabled) return NextResponse.json({ error: 'Туслах унтраалттай байна' }, { status: 403 })
    const labels = body.labels.slice(0, 40).map((l: { image?: unknown; trackCode?: unknown; phone?: unknown }) => ({ image: Number(l?.image) || 0, trackCode: String(l?.trackCode ?? ''), phone: String(l?.phone ?? '') }))
    const price = Number(body.price) > 0 ? Math.round(Number(body.price)) : null
    const ignore = cargoAddresses(c).map(a => parsePhone(a.phone)).filter((p): p is string => !!p)
    return NextResponse.json({ action: forced, price, rows: await planLabels(cargoId, forced, labels, price, ignore) })
  }

  const images: VisionImage[] = (Array.isArray(body.images) ? body.images : [])
    .filter((x: { mediaType?: unknown; data?: unknown }) => IMAGE_TYPES.includes(x?.mediaType as VisionImage['mediaType']) && typeof x?.data === 'string' && x.data.length > 100 && x.data.length <= MAX_B64)
    .map((x: VisionImage) => ({ mediaType: x.mediaType, data: x.data }))
  if (!images.length) return NextResponse.json({ error: 'Зураг алга эсвэл хэт том байна' }, { status: 400 })
  if (images.length > MAX_IMAGES) return NextResponse.json({ error: `Нэг удаад ${MAX_IMAGES} хүртэл зураг илгээнэ үү` }, { status: 400 })
  const command = typeof body.command === 'string' ? body.command.trim().slice(0, 300) : ''

  const cargo = await prisma.cargo.findUnique({
    where: { id: cargoId },
    select: { assistantEnabled: true, ereemTitle: true, ereemReceiver: true, ereemPhone: true, ereemRegion: true, ereemAddress: true, ereemAddresses: true },
  })
  if (!cargo?.assistantEnabled) return NextResponse.json({ error: 'Туслах унтраалттай байна' }, { status: 403 })
  const client = getAnthropic()
  if (!client) return NextResponse.json({ error: 'AI одоохондоо холбогдоогүй байна' }, { status: 503 })

  // Зураг илгээлт — асуултаас тусдаа өдрийн хязгаар (lib/assistant-budget)
  const slot = await reserveQuestion(admin.userId, cargoId, new Date(), 'image')
  if (!slot.ok) return NextResponse.json({ error: slot.error }, { status: 429 })

  // Шошгон дээрх хүлээн авагчийн утас ихэвчлэн каргоных — хэрэглэгчийн утас гэж бүү ав
  const ignore = cargoAddresses(cargo).map(a => parsePhone(a.phone)).filter((p): p is string => !!p)

  try {
    const r = await readLabels(client, images, command, ignore)
    await recordSpend(cargoId, r.usd)
    const action = forced ?? r.action
    console.log(JSON.stringify({ assistant: 'labels', cargoId, userId: admin.userId, images: images.length, labels: r.labels.length, action, usd: Number(r.usd.toFixed(5)) }))
    if (!action) {
      return NextResponse.json({ action: null, price: r.price, rows: [], labels: r.labels, remaining: slot.remaining })
    }
    const rows = await planLabels(cargoId, action, r.labels, r.price, ignore)
    return NextResponse.json({ action, price: r.price, rows, remaining: slot.remaining })
  } catch (e) {
    console.error('[assistant-labels]', e)
    const refused = e instanceof Error && e.message === 'refusal'
    return NextResponse.json({ error: refused ? 'Энэ зургийг уншиж чадсангүй. Өөр зураг оролдоно уу.' : 'Зураг уншихад алдаа гарлаа. Дахин оролдоно уу.' }, { status: 502 })
  }
}
