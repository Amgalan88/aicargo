// EMC админ: тооцоо — гараар «Төлсөн» болгох/буцаах, дүн засах, устгах (төлөгдөөгүй бол)
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const id = Number((await params).id)
  const b = await req.json().catch(() => ({}))
  const bill = await prisma.emcBill.findFirst({ where: { id, cargoId: admin.cargoId } })
  if (!bill) return NextResponse.json({ error: 'Тооцоо олдсонгүй' }, { status: 404 })
  if ('paid' in b) {
    if (b.paid && bill.paidAt) return NextResponse.json({ ok: true })
    if (!b.paid && bill.paidBy === 'QPay') return NextResponse.json({ error: 'QPay-ээр төлөгдсөн тооцоог буцаахгүй' }, { status: 409 })
    const actor = await prisma.user.findUnique({ where: { id: admin.userId }, select: { name: true } })
    await prisma.emcBill.update({ where: { id }, data: b.paid ? { paidAt: new Date(), paidBy: `Гараар · ${actor?.name ?? 'админ'}` } : { paidAt: null, paidBy: null } })
    return NextResponse.json({ ok: true })
  }
  if ('amountMnt' in b) {
    if (bill.paidAt) return NextResponse.json({ error: 'Төлөгдсөн тооцооны дүнг өөрчлөхгүй' }, { status: 409 })
    const a = Math.round(Number(b.amountMnt))
    if (!Number.isFinite(a) || a <= 0) return NextResponse.json({ error: 'Дүн буруу' }, { status: 400 })
    await prisma.emcBill.update({ where: { id }, data: { amountMnt: a } })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'Юу өөрчлөхөө заана уу' }, { status: 400 })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const id = Number((await params).id)
  const r = await prisma.emcBill.deleteMany({ where: { id, cargoId: admin.cargoId, paidAt: null } })
  if (!r.count) return NextResponse.json({ error: 'Зөвхөн төлөгдөөгүй тооцоог устгана' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
