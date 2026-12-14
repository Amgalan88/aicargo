// EMC админ: группийн каргонуудад мэдэгдэл илгээх (вэбийн төлбөр дууссан каргод ч).
// POST { cargoIds: number[], text, withDebt } — push + и-мэйл, мөн каргоны админд апп дотор нь хадгалагдана
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'
import { notifyCargoAdmins } from '@/lib/emc-bill'

export const maxDuration = 60

const TITLE = 'EMC · Эрээний агуулах'

export async function POST(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const ids = [...new Set((Array.isArray(b?.cargoIds) ? b.cargoIds : []).map(Number).filter((n: number) => Number.isInteger(n) && n > 0))].slice(0, 200) as number[]
  const text = String(b?.text ?? '').trim().slice(0, 500)
  const cargos = ids.length ? await prisma.cargo.findMany({ where: { id: { in: ids }, groupId: { not: null } }, select: { id: true, name: true } }) : []
  if (!cargos.length) return NextResponse.json({ error: 'Каргогоо сонгоно уу' }, { status: 400 })

  const debt = new Map<number, { count: number; sum: number }>()
  if (b?.withDebt) {
    const rows = await prisma.emcBill.groupBy({ by: ['targetCargoId'], where: { cargoId: admin.cargoId, paidAt: null, targetCargoId: { in: cargos.map(c => c.id) } }, _count: { _all: true }, _sum: { amountMnt: true } })
    for (const r of rows) debt.set(r.targetCargoId, { count: r._count._all, sum: r._sum.amountMnt ?? 0 })
  }
  // Карго бүрт өөрийнх нь төлөөгүй дүн; бичвэр ч, төлөөгүй тооцоо ч байхгүй каргод хоосон мэдэгдэл явуулахгүй
  const messages = cargos.map(c => {
    const d = debt.get(c.id)
    return { c, body: [text, d ? `Төлөөгүй: ${d.count} тооцоо · ₮${d.sum.toLocaleString('en-US')}` : ''].filter(Boolean).join('\n') }
  }).filter(m => m.body)
  if (!messages.length) return NextResponse.json({ error: 'Мэдэгдлээ бичнэ үү' }, { status: 400 })

  await prisma.notification.createMany({ data: messages.map(m => ({ cargoId: m.c.id, type: 'EMC' as const, title: TITLE, body: m.body })) })
  const reached: number[] = []
  for (let i = 0; i < messages.length; i += 4) {
    await Promise.all(messages.slice(i, i + 4).map(async m => {
      const r = await notifyCargoAdmins(m.c.id, TITLE, m.body, 'emc-notice').catch(e => { console.error('[emc-notify]', e); return null })
      if (r?.push || r?.email) reached.push(m.c.id)
    }))
  }
  return NextResponse.json({ ok: true, sent: messages.length, reached: reached.length, unreached: messages.filter(m => !reached.includes(m.c.id)).map(m => m.c.name) })
}
