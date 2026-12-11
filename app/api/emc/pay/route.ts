// EMC харилцагч: ачааны төлбөр.
// Byl (BYL_EMC_*) тохируулсан бол жинхэнэ QPay нэхэмжлэх; үгүй бол ТУРШИЛТЫН горим (бодит мөнгө авахгүй).
// POST { id } → { url } (Byl) эсвэл { mock: true, amount } ; POST { id, confirm: true } → зөвхөн туршилтын горимд
// GET ?id= → { paid } — QPay-ээс буцаж ирэхэд/хүлээх үед төлөгдсөн эсэх
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcCustomer, emcNo } from '@/lib/emc'
import { emcBylAccount, startEmcPay, refreshEmcPay } from '@/lib/emc-pay'

export async function POST(req: NextRequest) {
  const me = await emcCustomer(req)
  if (!me) return NextResponse.json({ error: 'Нэвтэрнэ үү' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const id = Number(b?.id)

  if (emcBylAccount()) {
    try {
      const r = await startEmcPay(id, me.userId)
      if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status })
      return NextResponse.json({ url: r.url })
    } catch (e) {
      console.error('[emc-pay]', e)
      return NextResponse.json({ error: 'QPay нэхэмжлэх үүсгэж чадсангүй. Дахин оролдоно уу' }, { status: 502 })
    }
  }

  const p = await prisma.emcParcel.findFirst({ where: { id, userId: me.userId, cargoId: me.cargoId } })
  if (!p) return NextResponse.json({ error: 'Ачаа олдсонгүй' }, { status: 404 })
  if (p.paidAt) return NextResponse.json({ error: 'Аль хэдийн төлөгдсөн' }, { status: 409 })
  if (p.priceMnt <= 0) return NextResponse.json({ error: 'Төлбөрийн дүн хараахан тавигдаагүй' }, { status: 400 })
  if (!b?.confirm) return NextResponse.json({ mock: true, invoice: `MOCK-${p.id}`, amount: p.priceMnt, no: emcNo(p.seq) })
  await prisma.emcParcel.update({ where: { id: p.id }, data: { paidAt: new Date() } })
  return NextResponse.json({ ok: true, mock: true })
}

export async function GET(req: NextRequest) {
  const me = await emcCustomer(req)
  if (!me) return NextResponse.json({ error: 'Нэвтэрнэ үү' }, { status: 401 })
  const id = Number(req.nextUrl.searchParams.get('id'))
  return NextResponse.json({ paid: Number.isInteger(id) ? await refreshEmcPay(id, me.userId) : false })
}
