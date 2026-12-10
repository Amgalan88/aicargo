import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized } from '@/lib/auth'
import { parseTrackCode } from '@/lib/track-code'
import { maskTrackCode } from '@/lib/mask-track-code'

// Эзэн (утас/хэрэглэгч) тодорхойгүйгээр УБ-д ирсэн ачааг жагсаана/трак кодоор
// хайна — хэрэглэгч өөрийн ачааг эзэнгүй жагсаалтаас олоод компанидаа
// мэдэгдэх боломжтой. Query хоосон бол бүгдийг харуулна.
// EREEN_ARRIVED-ийг оруулаагүй нь санаатай: Эрээнд ирэх үед ихэнх ачаанд
// утас/эзэн байхгүй байх нь энгийн үзэгдэл (эзэнгүй биш, зүгээр хараахан
// холбогдоогүй) тул тэдгээрийг оруулбал жагсаалт хэт их дэмий бүртгэлээр дүүрнэ.
export async function GET(req: NextRequest) {
  const user = await getVerifiedUserFromRequest(req)
  if (!user) return unauthorized()
  if (!user.cargoId) return NextResponse.json([])

  // Жагсаалтад код нуугдмал (maskTrackCode). Хайлт зөвхөн БҮТЭН кодоор — хэсэгчилсэн
  // хайлтаар нэг нэг тэмдэгт тааж нуусан кодыг сэргээх боломжгүй болгоно.
  const raw = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  const q = raw ? parseTrackCode(raw) : ''
  if (raw && !q) return NextResponse.json([])

  const shipments = await prisma.shipment.findMany({
    where: {
      cargoId: user.cargoId,
      userId: null,
      phone: null,
      status: 'ARRIVED',
      archived: false,
      ...(q ? { trackCode: q } : {}),
    },
    select: { id: true, trackCode: true, description: true, status: true, adminPrice: true, updatedAt: true },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  })
  if (!q) return NextResponse.json(shipments.map(s => ({ ...s, trackCode: maskTrackCode(s.trackCode) })))

  // Бүтэн кодоор хайсан бол хэрэглэгч кодыг аль хэдийн мэдэж байна.
  // Эрээний TT сангийн ачааг энгийн хэрэглэгчид харуулахгүй — зөвхөн админ, ажилтан админ
  // («Эрээн нэр дугааргүй», 2026-12-10 эзэмшигчийн шийдвэр)
  return NextResponse.json(shipments)
}
