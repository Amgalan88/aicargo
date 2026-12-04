import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { cargoBylAccount } from '@/lib/byl'
import { sweepCustomerPayments } from '@/lib/customer-pay'

// GET — хүргэх болон шалгах QPay захиалгууд (админы мэдэгдэл, туслахын сануулга). ?check=1 бол төлбөр орсон эсэхийг Byl-ээс шалгана
export async function GET(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN' || !admin.cargoId) return forbidden()
  const cargo = await prisma.cargo.findUnique({ where: { id: admin.cargoId }, select: { slug: true } })
  if (!cargoBylAccount(cargo?.slug)) return NextResponse.json({ items: [] })
  if (req.nextUrl.searchParams.get('check')) await sweepCustomerPayments(admin.cargoId).catch(e => console.error('customer pay sweep', e))
  const rows = await prisma.customerPayment.findMany({
    where: { cargoId: admin.cargoId, status: { in: ['TO_DELIVER', 'REVIEW'] } }, orderBy: { paidAt: 'desc' }, take: 200,
    select: { id: true, userName: true, status: true, address: true, departAt: true },
  })
  return NextResponse.json({ items: rows })
}
