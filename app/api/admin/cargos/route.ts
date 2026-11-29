// Нэг эзэмшигч — олон карго: GET өөрийн каргонууд + төлбөр хүлээж буй хүсэлтүүд,
// POST шинэ карго нээх хүсэлт (₮770,000 — QPay эсвэл данс), PATCH «Төлбөр төлсөн» / цуцлах. Зөвхөн эзэмшигч админ.
// Карго нь төлбөр орсны ДАРАА л үүснэ: QPay — автоматаар, данс — super admin баталгаажуулсны дараа (lib/cargo-purchase).
import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { logAdminAction } from '@/lib/audit'
import { validateSlug } from '@/lib/cargo-signup'
import { billingState, PRICE_PER_PERIOD, SIGNUP_PRICE, PERIOD_DAYS, BILLING_BANK } from '@/lib/billing'
import { bylConfigured } from '@/lib/byl'
import { MAX_OWNED_CARGOS, MULTI_CARGO_ENABLED, ownedCargos } from '@/lib/multi-cargo'
import { HOLD_BANK_MS, HOLD_QPAY_MS, attachQpayInvoice, newSecret, refreshPurchase, slugHeld } from '@/lib/cargo-purchase'

const url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN
const limiter = url && token
  ? new Ratelimit({ redis: new Redis({ url, token }), limiter: Ratelimit.slidingWindow(5, '1 d'), prefix: 'cargo-create' })
  : null

const OPEN = ['PENDING', 'AWAITING_APPROVAL']
const ref = (id: number) => `AIC-${id}`

async function ownerOnly(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return { error: unauthorized() }
  if (admin.role !== 'ADMIN' || !admin.cargoId) return { error: forbidden() }
  if (admin.isStaffAdmin) return { error: NextResponse.json({ error: 'Зөвхөн каргоны эзэмшигч' }, { status: 403 }) }
  if (!MULTI_CARGO_ENABLED) return { error: NextResponse.json({ error: 'Энэ боломж түр хаалттай' }, { status: 403 }) }
  const home = await prisma.user.findUnique({ where: { id: admin.userId }, select: { cargoId: true, password: true, phone: true } })
  if (!home) return { error: unauthorized() }
  return { admin, home }
}

function view(p: { id: number; method: string; status: string; slug: string; cargoName: string; url: string | null; expiresAt: Date; note: string | null; createdAt: Date }) {
  const expired = p.status === 'PENDING' && p.expiresAt < new Date()
  return {
    id: p.id, method: p.method, status: expired ? 'EXPIRED' : p.status, slug: p.slug, name: p.cargoName,
    url: p.method === 'QPAY' && p.status === 'PENDING' && !expired ? p.url : null,
    reference: ref(p.id), note: p.note, createdAt: p.createdAt,
  }
}

export async function GET(req: NextRequest) {
  const auth = await ownerOnly(req)
  if (auth.error) return auth.error
  // Төлбөр хүлээж буй QPay хүсэлтүүдийг Byl-ээс шалгана (webhook хоцорсон үед ч нээгдэнэ)
  const recent = await prisma.cargoPurchase.findMany({
    where: { kind: 'EXTRA', ownerUserId: auth.admin.userId, createdAt: { gt: new Date(Date.now() - 7 * 86_400_000) } },
    orderBy: { id: 'desc' }, take: 10,
  })
  for (const p of recent) if (p.method === 'QPAY' && p.status === 'PENDING') await refreshPurchase(p.id)
  const [cargos, purchases] = await Promise.all([
    ownedCargos(auth.admin.userId, auth.home.cargoId),
    prisma.cargoPurchase.findMany({
      where: { kind: 'EXTRA', ownerUserId: auth.admin.userId, status: { in: [...OPEN, 'CONFLICT', 'REJECTED', 'EXPIRED'] }, createdAt: { gt: new Date(Date.now() - 7 * 86_400_000) } },
      orderBy: { id: 'desc' }, take: 10,
    }),
  ])
  return NextResponse.json({
    cargos, currentId: auth.admin.cargoId, max: MAX_OWNED_CARGOS,
    pricePerMonth: PRICE_PER_PERIOD, openPrice: SIGNUP_PRICE, days: PERIOD_DAYS, bank: BILLING_BANK,
    qpay: bylConfigured(),
    purchases: purchases.map(view),
  })
}

export async function POST(req: NextRequest) {
  const auth = await ownerOnly(req)
  if (auth.error) return auth.error
  const { admin, home } = auth

  const body = await req.json().catch(() => ({}))
  const name = String(body.name ?? '').trim()
  const slug = String(body.slug ?? '').trim().toLowerCase()
  const method = body.method === 'BANK' ? 'BANK' : 'QPAY'
  if (name.length < 2 || name.length > 60) return NextResponse.json({ error: 'Каргоны нэр 2-60 тэмдэгт байна' }, { status: 400 })
  const slugErr = validateSlug(slug)
  if (slugErr) return NextResponse.json({ error: slugErr }, { status: 400 })
  if (body.agree !== true) return NextResponse.json({ error: 'Төлбөрийн нөхцөлийг зөвшөөрнө үү' }, { status: 400 })
  if (!body.password || !(await bcrypt.compare(String(body.password), home.password))) {
    return NextResponse.json({ error: 'Нууц үг буруу байна' }, { status: 401 })
  }
  if (method === 'QPAY' && !bylConfigured()) return NextResponse.json({ error: 'QPay түр ажиллахгүй байна. Дансаар шилжүүлнэ үү' }, { status: 503 })

  if (limiter) {
    const { success } = await limiter.limit(String(admin.userId))
    if (!success) return NextResponse.json({ error: 'Өнөөдөр хэт олон удаа оролдлоо. Маргааш дахин оролдоно уу.' }, { status: 429 })
  }

  const now = new Date()
  const [owned, open, current, slugTaken, held] = await Promise.all([
    ownedCargos(admin.userId, home.cargoId),
    prisma.cargoPurchase.count({ where: { kind: 'EXTRA', ownerUserId: admin.userId, OR: [{ status: 'AWAITING_APPROVAL' }, { status: 'PENDING', expiresAt: { gt: now } }] } }),
    prisma.cargo.findUnique({ where: { id: admin.cargoId! }, select: { paidUntil: true } }),
    prisma.cargo.findUnique({ where: { slug }, select: { id: true } }),
    slugHeld(slug),
  ])
  if (owned.length + open >= MAX_OWNED_CARGOS) return NextResponse.json({ error: `Нэг хүн ${MAX_OWNED_CARGOS} хүртэл карго эзэмшинэ (төлбөр хүлээж буй хүсэлтийг оролцуулан)` }, { status: 400 })
  if (!current) return forbidden()
  if (billingState(current.paidUntil)?.blocked) {
    return NextResponse.json({ error: 'Энэ каргоны вэбсайтын төлбөр хугацаа хэтэрсэн байна. Эхлээд төлбөрөө төлнө үү.' }, { status: 402 })
  }
  if (slugTaken || held) return NextResponse.json({ error: 'Энэ хаяг аль хэдийн эзэмшигдсэн эсвэл өөр хүн авч байна' }, { status: 409 })

  const p = await prisma.cargoPurchase.create({
    data: {
      kind: 'EXTRA', method, amount: SIGNUP_PRICE, slug, cargoName: name,
      ownerUserId: admin.userId, fromCargoId: admin.cargoId!, copySettings: body.copySettings === true,
      secret: newSecret(), expiresAt: new Date(now.getTime() + (method === 'BANK' ? HOLD_BANK_MS : HOLD_QPAY_MS)),
    },
  })
  if (method === 'QPAY') {
    try {
      await attachQpayInvoice({ id: p.id, amount: SIGNUP_PRICE, cargoName: name, slug, kind: 'EXTRA' })
    } catch (e) {
      console.error('extra cargo byl invoice', e)
      await prisma.cargoPurchase.update({ where: { id: p.id }, data: { status: 'EXPIRED', expiresAt: new Date() } })
      return NextResponse.json({ error: 'Нэхэмжлэх үүсгэж чадсангүй. Дахин оролдоно уу эсвэл дансаар шилжүүлнэ үү' }, { status: 502 })
    }
  }
  await logAdminAction(prisma, { cargoId: admin.cargoId!, userId: admin.userId, userName: admin.name, action: 'cargo:purchase', detail: `${name} (${slug}) · ${method === 'BANK' ? 'данс' : 'QPay'} ₮${SIGNUP_PRICE.toLocaleString('en-US')} · хүсэлт ${ref(p.id)}` })
  const fresh = await prisma.cargoPurchase.findUniqueOrThrow({ where: { id: p.id } })
  return NextResponse.json({ ok: true, purchase: view(fresh) }, { status: 201 })
}

// PATCH { id, action: 'paid' | 'cancel' } — дансаар шилжүүлсэн бол super admin-д баталгаажуулах хүсэлт илгээнэ
export async function PATCH(req: NextRequest) {
  const auth = await ownerOnly(req)
  if (auth.error) return auth.error
  const { admin } = auth
  const body = await req.json().catch(() => ({}))
  const id = Number(body.id)
  const p = Number.isInteger(id) ? await prisma.cargoPurchase.findFirst({ where: { id, kind: 'EXTRA', ownerUserId: admin.userId } }) : null
  if (!p) return NextResponse.json({ error: 'Хүсэлт олдсонгүй' }, { status: 404 })

  if (body.action === 'paid') {
    if (p.method !== 'BANK' || p.status !== 'PENDING') return NextResponse.json({ error: 'Энэ хүсэлтийн төлөв өөрчлөгдсөн байна' }, { status: 409 })
    if (await prisma.cargo.findUnique({ where: { slug: p.slug }, select: { id: true } })) return NextResponse.json({ error: 'Энэ хаяг өөр каргод очсон байна. Хүсэлтээ цуцлаад шинээр нээнэ үү' }, { status: 409 })
    if (await slugHeld(p.slug, p.id)) return NextResponse.json({ error: 'Энэ хаягийг өөр хүн авч байна. Хүсэлтээ цуцлаад шинээр нээнэ үү' }, { status: 409 })
    await prisma.cargoPurchase.update({ where: { id: p.id }, data: { status: 'AWAITING_APPROVAL' } })
    await logAdminAction(prisma, { cargoId: admin.cargoId!, userId: admin.userId, userName: admin.name, action: 'cargo:purchase-paid', detail: `${p.cargoName} (${p.slug}) · ${ref(p.id)} · дансаар шилжүүлсэн — баталгаажуулалт хүлээж байна` })
    return NextResponse.json({ ok: true })
  }
  if (body.action === 'cancel') {
    if (p.status !== 'PENDING') return NextResponse.json({ error: 'Зөвхөн төлбөр хүлээж буй хүсэлтийг цуцална' }, { status: 409 })
    await prisma.cargoPurchase.update({ where: { id: p.id }, data: { status: 'EXPIRED', expiresAt: new Date() } })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'Үйлдэл буруу' }, { status: 400 })
}
