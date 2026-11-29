import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { signToken, setAuthCookie } from '@/lib/auth'
import { refreshPurchase } from '@/lib/cargo-purchase'
import { PERIOD_DAYS } from '@/lib/billing'

// GET /api/signup-cargo/status?id=&secret= — төлбөр хүлээж буй хуудас 4 сек тутам шалгана.
// Төлөгдсөн бол (webhook хоцорсон ч) Byl-ээс шалгаад каргог үүсгэнэ; бэлэн болмогц шууд нэвтрүүлнэ.
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get('id'))
  const secret = req.nextUrl.searchParams.get('secret') ?? ''
  if (!Number.isInteger(id) || id <= 0 || secret.length < 20) return NextResponse.json({ error: 'Буруу хүсэлт' }, { status: 400 })
  const own = await prisma.cargoPurchase.findFirst({ where: { id, secret, kind: 'SIGNUP' }, select: { id: true } })
  if (!own) return NextResponse.json({ error: 'Олдсонгүй' }, { status: 404 })

  const p = (await refreshPurchase(id))!
  const expired = p.status === 'EXPIRED' || (p.status === 'PENDING' && p.expiresAt < new Date())
  const res = NextResponse.json({
    status: p.status, expired, slug: p.slug, url: p.status === 'PENDING' ? p.url : null, amount: Number(p.amount), days: PERIOD_DAYS,
  })
  // Төлбөр орсноос хойш 24 цагийн дотор л энэ түлхүүрээр нэвтрүүлнэ
  if (p.status === 'DONE' && p.cargoId && p.phone && p.paidAt && Date.now() - p.paidAt.getTime() < 86_400_000) {
    const admin = await prisma.user.findUnique({ where: { phone: p.phone }, select: { id: true, cargoId: true, tokenVersion: true } })
    if (admin && admin.cargoId === p.cargoId) {
      setAuthCookie(res, signToken({ userId: admin.id, role: 'ADMIN', cargoId: p.cargoId, tokenVersion: admin.tokenVersion ?? 0 }))
    }
  }
  return res
}
