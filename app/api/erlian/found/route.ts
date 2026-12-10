// Эрээний ажилтан: TT сангийн ачааны эзэн олдсон (找到人了) — эзэнгүйн жагсаалтаас хасна. POST { id }
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { erlianAuth, erlianActor, erlianLog } from '@/lib/erlian'

export async function POST(req: NextRequest) {
  const auth = await erlianAuth(req)
  if (auth?.role !== 'erlian') return NextResponse.json({ error: 'Код оруулна уу / 请输入密码' }, { status: 401 })
  const id = Number((await req.json().catch(() => ({})))?.id)
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'Ачаа олдсонгүй / 未找到' }, { status: 400 })
  const actor = await erlianActor(auth)
  const r = await prisma.erlianParcel.updateMany({ where: { id, foundAt: null, handedAt: null }, data: { foundAt: new Date(), foundBy: actor } })
  if (!r.count) return NextResponse.json({ error: 'Аль хэдийн олгосон эсвэл эзэн нь олдсон / 已处理' }, { status: 409 })
  const p = await prisma.erlianParcel.findUnique({ where: { id }, select: { trackCode: true } })
  if (p) await erlianLog(actor, 'found', p.trackCode)
  return NextResponse.json({ ok: true })
}
