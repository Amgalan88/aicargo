// EMC харилцагч: ачааны төлбөр. Одоохондоо ТУРШИЛТЫН (mock) QPay — бодит мөнгө авахгүй.
// Byl бэлэн болмогц энд нэхэмжлэх үүсгэж, webhook-оор paidAt тавина.
// POST { id } → туршилтын нэхэмжлэх; POST { id, confirm: true } → төлсөн гэж тэмдэглэнэ
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcCustomer, emcNo } from '@/lib/emc'

export async function POST(req: NextRequest) {
  const me = await emcCustomer(req)
  if (!me) return NextResponse.json({ error: 'Нэвтэрнэ үү' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const id = Number(b?.id)
  const p = await prisma.emcParcel.findFirst({ where: { id, userId: me.userId, cargoId: me.cargoId } })
  if (!p) return NextResponse.json({ error: 'Ачаа олдсонгүй' }, { status: 404 })
  if (p.paidAt) return NextResponse.json({ error: 'Аль хэдийн төлөгдсөн' }, { status: 409 })
  if (p.priceMnt <= 0) return NextResponse.json({ error: 'Төлбөрийн дүн хараахан тавигдаагүй' }, { status: 400 })
  if (!b?.confirm) return NextResponse.json({ mock: true, invoice: `MOCK-${p.id}`, amount: p.priceMnt, no: emcNo(p.seq) })
  await prisma.emcParcel.update({ where: { id: p.id }, data: { paidAt: new Date() } })
  return NextResponse.json({ ok: true, mock: true })
}
