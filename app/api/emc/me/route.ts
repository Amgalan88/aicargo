// EMC харилцагч: өөрийн и-мэйлийг тавих / солих / арилгах — мэдэгдэл и-мэйлээр ч очно. PUT { email }
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcCustomer } from '@/lib/emc'
import { checkEmcEmail } from '@/lib/emc-email'

export async function PUT(req: NextRequest) {
  const me = await emcCustomer(req)
  if (!me) return NextResponse.json({ error: 'Нэвтэрнэ үү' }, { status: 401 })
  const em = await checkEmcEmail((await req.json().catch(() => ({})))?.email, me.userId)
  if ('error' in em) return NextResponse.json({ error: em.error }, { status: 400 })
  await prisma.user.update({ where: { id: me.userId }, data: { email: em.email } })
  return NextResponse.json({ ok: true, email: em.email })
}
