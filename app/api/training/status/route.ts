import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { refreshTraining } from '@/lib/training'

// GET ?id=&secret= — төлбөр хүлээж буй хуудас шалгана (webhook хоцорсон ч Byl-ээс шалгана)
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get('id'))
  const secret = req.nextUrl.searchParams.get('secret') ?? ''
  if (!Number.isInteger(id) || id <= 0 || secret.length < 20) return NextResponse.json({ error: 'Буруу хүсэлт' }, { status: 400 })
  const own = await prisma.trainingSignup.findFirst({ where: { id, secret }, select: { id: true } })
  if (!own) return NextResponse.json({ error: 'Олдсонгүй' }, { status: 404 })
  const t = (await refreshTraining(id))!
  return NextResponse.json({ status: t.status, phone: t.phone, session: t.event, url: t.status === 'PENDING' ? t.url : null })
}
