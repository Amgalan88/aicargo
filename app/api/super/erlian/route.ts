// Super admin: /erlian-ийн код, TT каргоны нэр/утас; TT санд хадгалсан ачаа
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { erlianConfig, erlianLog, erlianStats } from '@/lib/erlian'

async function guard(req: NextRequest) {
  const user = await getVerifiedUserFromRequest(req)
  if (!user) return unauthorized()
  if (user.role !== 'SUPER_ADMIN') return forbidden()
  return null
}

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g
  const [cfg, parcels, logs, stats] = await Promise.all([
    erlianConfig(),
    prisma.erlianParcel.findMany({ orderBy: { createdAt: 'desc' }, take: 300 }),
    prisma.erlianLog.findMany({ orderBy: { createdAt: 'desc' }, take: 300 }),
    erlianStats(),
  ])
  return NextResponse.json({ code: cfg.code, code2: cfg.code2, ttName: cfg.ttName, ttPhone: cfg.ttPhone, ubName: cfg.ubName, ubCode: cfg.ubCode, viewCode: cfg.viewCode, parcels, logs, stats })
}

export async function PUT(req: NextRequest) {
  const g = await guard(req); if (g) return g
  const b = await req.json().catch(() => ({}))
  const code = String(b.code ?? '').trim().slice(0, 40)
  const ttName = String(b.ttName ?? '').trim().slice(0, 80) || 'TT карго'
  const ttPhone = String(b.ttPhone ?? '').trim().slice(0, 40)
  const ubName = String(b.ubName ?? '').trim().slice(0, 60)
  const ubCode = String(b.ubCode ?? '').trim().slice(0, 40)
  if (ubCode && ubCode.length < 4) return NextResponse.json({ error: 'УБ-ын код дор хаяж 4 тэмдэгт' }, { status: 400 })
  const code2 = String(b.code2 ?? '').trim().slice(0, 40)
  const viewCode = String(b.viewCode ?? '').trim().slice(0, 40)
  if (code2 && code2.length < 4) return NextResponse.json({ error: 'Код дор хаяж 4 тэмдэгт' }, { status: 400 })
  const set = [code, code2, ubCode, viewCode].filter(Boolean)
  if (new Set(set).size !== set.length) return NextResponse.json({ error: 'Кодууд бүгд өөр байх ёстой' }, { status: 400 })
  if (code && code.length < 4) return NextResponse.json({ error: 'Код дор хаяж 4 тэмдэгт' }, { status: 400 })
  await prisma.erlianConfig.upsert({ where: { id: 1 }, create: { id: 1, code, code2, ttName, ttPhone, ubName, ubCode, viewCode }, update: { code, code2, ttName, ttPhone, ubName, ubCode, viewCode } })
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const g = await guard(req); if (g) return g
  const id = Number(req.nextUrl.searchParams.get('id'))
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'id' }, { status: 400 })
  const p = await prisma.erlianParcel.delete({ where: { id } }).catch(() => null)
  if (p) await erlianLog('Super admin', 'delete', p.trackCode)
  return NextResponse.json({ ok: true })
}
