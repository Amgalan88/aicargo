// EMC админ: ачааны мэдээлэл засах (жин, м³, төлбөр, тайлбар), хүлээн авсан төлөвт байхад устгах
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'

const num = (v: unknown) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null }

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const id = Number((await params).id)
  const b = await req.json().catch(() => ({}))
  const data: Record<string, unknown> = {}
  if ('description' in b) data.description = String(b.description ?? '').trim().slice(0, 500) || null
  if ('weightKg' in b) data.weightKg = num(b.weightKg)
  if ('volumeM3' in b) data.volumeM3 = num(b.volumeM3)
  if ('priceMnt' in b) {
    const p = Math.round(Number(b.priceMnt) || 0)
    if (p < 0 || p > 1_000_000_000) return NextResponse.json({ error: 'Төлбөрийн дүн буруу' }, { status: 400 })
    data.priceMnt = p
  }
  const r = await prisma.emcParcel.updateMany({ where: { id, cargoId: admin.cargoId }, data })
  if (!r.count) return NextResponse.json({ error: 'Ачаа олдсонгүй' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const id = Number((await params).id)
  const r = await prisma.emcParcel.deleteMany({ where: { id, cargoId: admin.cargoId, status: 'RECEIVED', paidAt: null } })
  if (!r.count) return NextResponse.json({ error: 'Зөвхөн ачигдаагүй, төлөгдөөгүй ачааг устгана' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
