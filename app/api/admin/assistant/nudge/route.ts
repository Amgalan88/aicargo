// Туслахын санаачлага: админ ямар хуудсанд ажиллаж байгааг харж, тусламж санал болгоно.
// GET /api/admin/assistant/nudge?page=/admin/handover → { nudge: { id, text, ask?, quick? } | null }
// AI ашиглахгүй (SQL тоо) — үнэгүй. Нэг санал өдөрт нэг л удаа (клиент id-аар санана).
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'

const DAY = 86_400_000
type Nudge = { id: string; text: string; ask?: string; quick?: 'today' | 'waiting' }

export async function GET(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN' || !admin.cargoId) return forbidden()
  const cargoId = admin.cargoId

  const cargo = await prisma.cargo.findUnique({ where: { id: cargoId }, select: { assistantEnabled: true } })
  if (!cargo?.assistantEnabled) return NextResponse.json({ nudge: null })

  const page = (req.nextUrl.searchParams.get('page') ?? '').replace(/\/+$/, '') || '/admin'
  const now = Date.now()
  let nudge: Nudge | null = null

  if (page === '/admin/handover') {
    const n = await prisma.shipment.count({ where: { cargoId, status: 'ARRIVED', arrivedAt: { lt: new Date(now - 7 * DAY) } } })
    if (n) nudge = { id: 'wait7', text: `7-оос дээш хоног аваагүй ${n} ачаа байна. Хэнийх болохыг харуулах уу?`, quick: 'waiting' }
  } else if (page === '/admin/arrived') {
    const n = await prisma.shipment.count({ where: { cargoId, status: 'ARRIVED', adminPrice: null } })
    if (n) nudge = { id: 'noprice', text: `Үнэгүй ${n} ачаа «Ирсэн» байна. Олгохоос өмнө үнэ тавих уу?`, ask: 'Үнэгүй Ирсэн ачаануудыг утастай нь жагсаа' }
  } else if (page === '/admin/import') {
    const n = await prisma.shipment.count({ where: { cargoId, status: 'EREEN_ARRIVED', ereenArrivedAt: { lt: new Date(now - 20 * DAY) } } })
    if (n) nudge = { id: 'ereen20', text: `Эрээнд 20-оос дээш хоног гацсан ${n} ачаа байна. Жагсаалтыг харуулах уу?`, ask: 'Эрээнд 20-оос дээш хоног байгаа ачааг жагсаа' }
  } else if (page === '/admin/registered') {
    const n = await prisma.shipment.count({ where: { cargoId, status: 'REGISTERED', createdAt: { lt: new Date(now - 30 * DAY) } } })
    if (n) nudge = { id: 'reg30', text: `30-аас дээш хоног Эрээнд ирээгүй ${n} бүртгэл байна — код буруу байж магадгүй. Харуулах уу?`, ask: '30-аас дээш хоног Эрээнд ирээгүй бүртгүүлсэн ачааг жагсаа' }
  } else if (page === '/admin') {
    nudge = { id: 'today', text: 'Сайн байна уу! Өнөөдрийн тоймыг харуулах уу?', quick: 'today' }
  }
  return NextResponse.json({ nudge })
}
