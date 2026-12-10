// УБ-ын ажилтан: TT сангийн ачааг хэрэглэгчийн утсаар олгоно. POST { id, phone }
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { erlianRole, erlianConfig, erlianLog } from '@/lib/erlian'
import { parsePhone } from '@/lib/phone'

export async function POST(req: NextRequest) {
  if ((await erlianRole(req)) !== 'ub') return NextResponse.json({ error: 'Код оруулна уу' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const id = Number(body?.id)
  const phone = parsePhone(body?.phone)
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'Ачаа олдсонгүй' }, { status: 400 })
  if (!phone) return NextResponse.json({ error: 'Утасны дугаар 8 оронтой байна' }, { status: 400 })
  const cfg = await erlianConfig()
  // Зөвхөн олгоогүй ачааг — хоёр ажилтан зэрэг дарахад давхар олгохгүй
  const r = await prisma.erlianParcel.updateMany({
    where: { id, handedAt: null, foundAt: null },
    data: { handedAt: new Date(), handedPhone: phone, handedBy: cfg.ubName || 'УБ' },
  })
  if (!r.count) return NextResponse.json({ error: 'Энэ ачаа аль хэдийн олгогдсон байна' }, { status: 409 })
  const p = await prisma.erlianParcel.findUnique({ where: { id }, select: { trackCode: true, priceMnt: true } })
  if (p) await erlianLog(cfg.ubName ? `УБ · ${cfg.ubName}` : 'УБ', 'handover', p.trackCode, `${phone} · ₮${p.priceMnt.toLocaleString('en-US')}`)
  return NextResponse.json({ ok: true })
}
