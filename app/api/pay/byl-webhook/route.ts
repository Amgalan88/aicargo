import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { cargoBylAccount, verifySignature } from '@/lib/byl'
import { settleCustomerInvoice } from '@/lib/customer-pay'
import { settleEmcInvoice } from '@/lib/emc-pay'
import { EMC_SLUG } from '@/lib/emc-slug'

// Каргоны өөрийн Byl төслийн webhook: хэрэглэгчийн төлбөр ормогц ачааг олгоно.
// Аль каргоных болохыг хаягаас (darkhan.aicargo.mn) мэдэж, тэр каргоны нууц түлхүүрээр гарын үсгийг шалгана.
export async function POST(req: NextRequest) {
  const raw = await req.text()
  const slug = req.headers.get('x-cargo-slug')
  const acc = cargoBylAccount(slug)
  if (!acc || !verifySignature(raw, req.headers.get('byl-signature'), acc.webhookSecret)) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 })
  }
  let ev: { type?: string; data?: { object?: { id?: number } } } = {}
  try { ev = JSON.parse(raw) } catch { return NextResponse.json({ ok: true }) }
  const invoiceId = Number(ev.data?.object?.id)
  if (ev.type !== 'invoice.paid' || !Number.isInteger(invoiceId)) {
    if (slug === EMC_SLUG) console.log(JSON.stringify({ bylWebhook: 'emc', ignored: ev.type ?? null, invoiceId }))
    return NextResponse.json({ ok: true, ignored: ev.type ?? null })
  }

  try {
    // emc.aicargo.mn — том багц ачааны төлбөр (EmcParcel)
    if (slug === EMC_SLUG) {
      const result = await settleEmcInvoice(invoiceId)
      console.log(JSON.stringify({ bylWebhook: 'emc', type: ev.type, invoiceId, result }))
      return NextResponse.json({ ok: true, result })
    }
    const p = await prisma.customerPayment.findUnique({ where: { bylInvoiceId: invoiceId }, select: { cargoId: true } })
    const cargo = p && await prisma.cargo.findUnique({ where: { id: p.cargoId }, select: { slug: true } })
    if (cargo?.slug !== slug) return NextResponse.json({ ok: true, result: 'unknown' })
    return NextResponse.json({ ok: true, result: await settleCustomerInvoice(invoiceId) })
  } catch (e) {
    console.error('customer pay webhook', e)
    // 5xx буцаавал Byl дахин илгээнэ
    return NextResponse.json({ error: 'settle failed' }, { status: 500 })
  }
}
