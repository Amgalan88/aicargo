import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { recordDeletions, DELETION_SNAPSHOT_SELECT } from '@/lib/shipment-deletion'
import { Prisma } from '@prisma/client'
import { parsePhone } from '@/lib/phone'
import { parseTrackCode } from '@/lib/track-code'
import { registerShipmentForUser } from '@/lib/register-shipment'
import { auditLater } from '@/lib/audit'

const PAGE_SIZE = 20

export async function GET(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN') return forbidden()

  const q = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  const page = Math.max(1, Number(req.nextUrl.searchParams.get('page') || '1'))

  const where: any = { status: 'REGISTERED', cargoId: admin.cargoId! }
  if (q) {
    where.OR = [
      { trackCode: { contains: q.toUpperCase() } },
      { phone: { contains: q } },
      { user: { phone: { contains: q } } },
      { user: { name: { contains: q } } },
    ]
  }

  const [total, items, me] = await Promise.all([
    prisma.shipment.count({ where }),
    prisma.shipment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        trackCode: true,
        description: true,
        createdAt: true,
        phone: true,
        user: { select: { name: true, phone: true } },
      },
    }),
    // «Нэмэх» цонхонд админы өөрийн дугаар урьдчилан бөглөгдөнө
    prisma.user.findUnique({ where: { id: admin.userId }, select: { phone: true } }),
  ])

  return NextResponse.json({ items, total, page, pageSize: PAGE_SIZE, myPhone: me?.phone ?? null })
}

// DELETE { ids } — хэрэглэгчийн бүртгүүлсэн (Эрээнд хүрээгүй) ачааг устгана: буруу код, захиалгын дугаар,
// удаан хүлээгдсэн хуучин бүртгэл. Зөвхөн REGISTERED; устгалын түүх + аудитад бичнэ, хэрэглэгчид мэдэгдэхгүй.
export async function DELETE(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN') return forbidden()

  const body = await req.json().catch(() => ({}))
  const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 200) : []
  if (!ids.length) return NextResponse.json({ error: 'Ачаа сонгоно уу' }, { status: 400 })
  const cargoId = admin.cargoId!

  const deleted = await prisma.$transaction(async tx => {
    const targets = await tx.shipment.findMany({ where: { id: { in: ids }, cargoId, status: 'REGISTERED' }, select: DELETION_SNAPSHOT_SELECT })
    if (!targets.length) return []
    await recordDeletions(tx, cargoId, targets, { id: admin.userId, name: admin.name }, 'registered')
    await tx.shipment.deleteMany({ where: { id: { in: targets.map(t => t.id) }, status: 'REGISTERED' } })
    await tx.adminAuditLog.create({
      data: {
        cargoId, userId: admin.userId, userName: admin.name, action: 'shipment:registered-deleted',
        detail: `${body.via === 'assistant' ? 'AI туслахаар · ' : ''}${targets.length} ачаа · ${targets.map(t => `${t.trackCode}${(t.phone ?? t.user?.phone) ? ' · ' + (t.phone ?? t.user?.phone) : ''}`).join(', ')}`.slice(0, 1000),
      },
    })
    return targets
  })
  return NextResponse.json({ ok: true, count: deleted.length })
}

// POST { phone, trackCode, description } — админ / ажилтан админ ачаа бүртгэнэ: өөрийнхөө эсвэл утсаар хандсан харилцагчийнх.
// Дугаар нь энэ каргын хэрэглэгчийнх бол түүний «Миний ачаа»-нд шууд гарна; бүртгэлгүй дугаар бол утсаар нь хадгална
// (тэр дугаараар бүртгүүлээд кодоо оруулахад холбогдоно, Excel импорт ч утсаар нь танина).
export async function POST(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN') return forbidden()

  const body = await req.json().catch(() => ({}))
  const phone = parsePhone(body?.phone)
  if (!phone) return NextResponse.json({ error: 'Утасны дугаар буруу байна (8 оронтой)' }, { status: 400 })
  const trackCode = parseTrackCode(body?.trackCode)
  if (!trackCode) return NextResponse.json({ error: 'Трак код буруу байна. Латин үсэг, тоогоор оруулна уу' }, { status: 400 })
  const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 200) || null : null
  const cargoId = admin.cargoId!

  // Өөрийн дугаар — олон карготой эзэмшигч ч одоо сонгосон каргодоо өөрийн нэр дээр бүртгэнэ
  const me = await prisma.user.findUnique({ where: { id: admin.userId }, select: { name: true, phone: true } })
  const owner = me?.phone === phone
    ? { id: admin.userId, name: me.name }
    : await prisma.user.findFirst({ where: { phone, cargoId }, select: { id: true, name: true } })

  let shipmentId: number
  if (owner) {
    const r = await registerShipmentForUser({ userId: owner.id, cargoId, phone, trackCode, description })
    if (!r.ok) return NextResponse.json({ error: r.error.includes('таны бүртгэлд') ? 'Энэ трак код энэ дугаар дээр аль хэдийн бүртгэлтэй байна' : r.error }, { status: r.status })
    shipmentId = r.shipment.id
  } else {
    const existing = await prisma.shipment.findUnique({ where: { trackCode_cargoId: { trackCode, cargoId } }, select: { id: true } })
    if (existing) return NextResponse.json({ error: 'Энэ трак код аль хэдийн бүртгэлтэй байна' }, { status: 409 })
    try {
      shipmentId = (await prisma.shipment.create({ data: { trackCode, description, status: 'REGISTERED', userId: null, phone, cargoId }, select: { id: true } })).id
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return NextResponse.json({ error: 'Энэ трак код аль хэдийн бүртгэлтэй байна' }, { status: 409 })
      throw e
    }
  }

  const mine = owner?.id === admin.userId
  auditLater({ cargoId, userId: admin.userId, userName: admin.name, action: 'shipment:admin-registered', detail: `${trackCode} · ${phone}${mine ? ' (өөрийн)' : owner ? ` · ${owner.name}` : ' (бүртгэлгүй дугаар)'}` })
  return NextResponse.json({ ok: true, id: shipmentId, trackCode, owner: owner ? { name: owner.name, mine } : null }, { status: 201 })
}
