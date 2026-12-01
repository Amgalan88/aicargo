import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { validateSlug } from '@/lib/cargo-signup'
import { fulfillPurchase, slugHeld, refreshPurchase } from '@/lib/cargo-purchase'

// Super admin: карго нээх хүсэлтүүд. Данс → «Баталгаажуулах» (карго үүснэ) / «Татгалзах».
// Төлсөн ч хаяг давхацсан (CONFLICT) → шинэ хаягаар нээнэ.
async function superOnly(req: NextRequest) {
  const user = await getVerifiedUserFromRequest(req)
  if (!user) return { error: unauthorized() }
  if (user.role !== 'SUPER_ADMIN') return { error: forbidden() }
  return { user }
}

export async function GET(req: NextRequest) {
  const auth = await superOnly(req)
  if (auth.error) return auth.error
  const rows = await prisma.cargoPurchase.findMany({
    where: {
      OR: [
        { status: { in: ['AWAITING_APPROVAL', 'CONFLICT'] } },
        { method: 'BANK', status: 'PENDING' },
        { createdAt: { gt: new Date(Date.now() - 14 * 86_400_000) } },
      ],
    },
    orderBy: { id: 'desc' }, take: 60,
  })
  const ownerIds = [...new Set(rows.map(r => r.ownerUserId).filter((x): x is number => !!x))]
  const cargoIds = [...new Set(rows.flatMap(r => [r.fromCargoId, r.cargoId]).filter((x): x is number => !!x))]
  const [owners, cargos] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ownerIds } }, select: { id: true, name: true, phone: true } }),
    prisma.cargo.findMany({ where: { id: { in: cargoIds } }, select: { id: true, name: true, slug: true } }),
  ])
  const o = new Map(owners.map(x => [x.id, x])), c = new Map(cargos.map(x => [x.id, x]))
  const now = new Date()
  return NextResponse.json({
    items: rows.map(r => ({
      id: r.id, reference: `AIC-${r.id}`, kind: r.kind, method: r.method,
      status: r.status === 'PENDING' && r.expiresAt < now ? 'EXPIRED' : r.status,
      amount: Number(r.amount), slug: r.slug, cargoName: r.cargoName,
      person: r.kind === 'SIGNUP' ? { name: r.adminName, phone: r.phone } : o.get(r.ownerUserId ?? 0) ?? null,
      fromCargo: r.fromCargoId ? c.get(r.fromCargoId) ?? null : null,
      cargo: r.cargoId ? c.get(r.cargoId) ?? null : null,
      note: r.note, decidedByName: r.decidedByName, paidAt: r.paidAt, createdAt: r.createdAt,
    })),
  })
}

// POST { id, action: 'approve' | 'reject', slug?, note? }
export async function POST(req: NextRequest) {
  const auth = await superOnly(req)
  if (auth.error) return auth.error
  const actor = { id: auth.user.userId, name: auth.user.name || 'Super admin' }
  const body = await req.json().catch(() => ({}))
  const id = Number(body.id)
  const p = Number.isInteger(id) ? await prisma.cargoPurchase.findUnique({ where: { id } }) : null
  if (!p) return NextResponse.json({ error: 'Хүсэлт олдсонгүй' }, { status: 404 })

  if (body.action === 'reject') {
    if (!['PENDING', 'AWAITING_APPROVAL'].includes(p.status)) return NextResponse.json({ error: 'Энэ хүсэлтийн төлөв өөрчлөгдсөн' }, { status: 409 })
    await prisma.cargoPurchase.update({ where: { id }, data: { status: 'REJECTED', note: String(body.note ?? '').slice(0, 200) || p.note, decidedById: actor.id, decidedByName: actor.name } })
    return NextResponse.json({ ok: true })
  }

  if (body.action === 'approve') {
    // Данс: шилжүүлсэн мөнгийг шалгаад баталгаажуулна. CONFLICT: шинэ хаягаар дахин оролдоно.
    // QPay хүлээгдэж буй: super admin «төлбөр орсон» гэж гараар баталгаажуулж болно (эхлээд Byl-ээс шалгана)
    const okStatus = p.status === 'AWAITING_APPROVAL' || p.status === 'CONFLICT' || p.status === 'PENDING'
    if (!okStatus) return NextResponse.json({ error: 'Энэ хүсэлтийг баталгаажуулах боломжгүй' }, { status: 409 })
    if (p.method === 'QPAY' && p.status === 'PENDING') {
      const fresh = await refreshPurchase(id)
      if (fresh && fresh.status !== 'PENDING') {
        if (fresh.status === 'DONE') return NextResponse.json({ ok: true, result: 'already' })
        if (fresh.status === 'CONFLICT') return NextResponse.json({ error: `QPay-ээр төлөгдсөн ч нээж чадсангүй: ${fresh.note ?? ''}` }, { status: 409 })
      }
    }
    const newSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim().toLowerCase() : null
    if (newSlug && newSlug !== p.slug) {
      const err = validateSlug(newSlug)
      if (err) return NextResponse.json({ error: err }, { status: 400 })
      if (await prisma.cargo.findUnique({ where: { slug: newSlug }, select: { id: true } }) || await slugHeld(newSlug, id)) {
        return NextResponse.json({ error: 'Энэ хаяг эзэмшигдсэн байна' }, { status: 409 })
      }
    }
    // CONFLICT-ыг дахин оролдохын тулд төлбөр хүлээж буй төлөвт буцаана (төлсөн огноо хадгалагдана)
    if (p.status === 'CONFLICT' || newSlug) {
      await prisma.cargoPurchase.update({ where: { id }, data: { ...(newSlug ? { slug: newSlug } : {}), ...(p.status === 'CONFLICT' ? { status: 'AWAITING_APPROVAL' } : {}) } })
    }
    const r = await fulfillPurchase(id, p.paidAt ?? new Date(), actor)
    if (r.result === 'conflict') return NextResponse.json({ error: `Нээж чадсангүй: ${r.reason}` }, { status: 409 })
    return NextResponse.json({ ok: true, ...r })
  }
  return NextResponse.json({ error: 'Үйлдэл буруу' }, { status: 400 })
}
