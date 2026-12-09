import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest } from '@/lib/auth'

// Нэвтэрсэн энгийн хэрэглэгчид бусдын утас, нэрийг буцаахгүй.
// Нэвтрээгүй трак хайлт эзнийг нь харуулна (эзэмшигчийн шийдвэр, 2026-12-09).
const PUBLIC_SELECT = {
  trackCode: true, description: true, status: true,
  adminPrice: true, adminNote: true, createdAt: true, updatedAt: true,
  cargo: { select: { name: true } },
} as const

const ADMIN_SELECT = {
  ...PUBLIC_SELECT,
  phone: true,
  user: { select: { name: true, phone: true } },
} as const

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params
  const q = code.toUpperCase().trim()

  const authUser = await getVerifiedUserFromRequest(req)
  const isAdmin = authUser?.role === 'ADMIN' || authUser?.role === 'SUPER_ADMIN'

  // Super admin (aicargo.mn нүүрнээс): бүх каргоос хайж, бүртгүүлсэн хэрэглэгчийн утсыг харуулна
  if (authUser?.role === 'SUPER_ADMIN') {
    const shipment = await prisma.shipment.findFirst({
      where: { trackCode: q },
      select: ADMIN_SELECT,
      orderBy: { updatedAt: 'desc' },
    })
    if (!shipment) return NextResponse.json({ error: 'Бараа олдсонгүй' }, { status: 404 })
    return NextResponse.json(shipment)
  }

  // Logged-in user: scope to their cargo only
  if (authUser?.cargoId) {
    const shipment = await prisma.shipment.findFirst({
      where: { trackCode: q, cargoId: authUser.cargoId },
      select: isAdmin ? ADMIN_SELECT : PUBLIC_SELECT,
      orderBy: { updatedAt: 'desc' },
    })
    if (!shipment) return NextResponse.json({ error: 'Бараа олдсонгүй' }, { status: 404 })
    return NextResponse.json(shipment)
  }

  // Public search: use subdomain slug to find cargo + group
  const slug = req.headers.get('x-cargo-slug')
  let cargoIds: number[] | null = null

  if (slug) {
    const cargo = await (prisma.cargo as any).findUnique({
      where: { slug },
      select: { id: true, groupId: true },
    })
    if (cargo) {
      if (cargo.groupId) {
        const groupCargos = await (prisma.cargo as any).findMany({
          where: { groupId: cargo.groupId },
          select: { id: true },
        })
        cargoIds = groupCargos.map((c: any) => c.id)
      } else {
        cargoIds = [cargo.id]
      }
    }
  }

  const where = cargoIds
    ? { trackCode: q, cargoId: { in: cargoIds } }
    : { trackCode: q }

  const shipment = await prisma.shipment.findFirst({
    where,
    select: ADMIN_SELECT,
    orderBy: { updatedAt: 'desc' },
  })

  if (!shipment) return NextResponse.json({ error: 'Бараа олдсонгүй' }, { status: 404 })
  return NextResponse.json(shipment)
}
