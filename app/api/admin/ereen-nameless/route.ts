// Группт (Эрээний агуулах) багтдаг каргоны админ: Эрээнд аль ч каргод олдоогүй тул TT санд
// хадгалсан ачаа (aicargo.mn/erlian) — зураг, трак код, үнэ, огноо
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { erlianConfig } from '@/lib/erlian'
import { parseTrackCode } from '@/lib/track-code'

export async function GET(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN' || !admin.cargoId) return forbidden()
  const cargo = await prisma.cargo.findUnique({ where: { id: admin.cargoId }, select: { groupId: true } })
  if (!cargo?.groupId) return NextResponse.json({ error: 'Групп байхгүй' }, { status: 403 })

  const raw = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  const q = raw ? (parseTrackCode(raw) ?? raw.toUpperCase()) : ''
  const [cfg, parcels] = await Promise.all([
    erlianConfig(),
    prisma.erlianParcel.findMany({
      // Эзэн нь Эрээнд олдсон ачаа эзэнгүй биш — харуулахгүй
      where: { foundAt: null, ...(q ? { trackCode: { contains: q } } : {}) },
      orderBy: { createdAt: 'desc' }, take: 200,
      select: { id: true, trackCode: true, phone: true, imageUrl: true, priceMnt: true, source: true, createdAt: true, handedAt: true, handedPhone: true },
    }),
  ])
  return NextResponse.json({ ttName: cfg.ttName, ttPhone: cfg.ttPhone, parcels })
}
