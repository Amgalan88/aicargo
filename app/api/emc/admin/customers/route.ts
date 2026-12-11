// EMC админ: УБ-ын харилцагчид. Зөвхөн энд бүртгэсэн утас emc.aicargo.mn-д нэвтэрнэ
// (анх Verify.MN-ээр утсаа баталгаажуулж нууц үг үүсгэнэ).
import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'
import { parsePhone } from '@/lib/phone'
import { checkEmcEmail } from '@/lib/emc-email'

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const users = await prisma.user.findMany({
    where: { cargoId: admin.cargoId, role: 'USER' },
    select: { id: true, name: true, phone: true, email: true, phoneVerifiedAt: true, createdAt: true },
    orderBy: { name: 'asc' },
  })
  return NextResponse.json({ customers: users.map(u => ({ ...u, active: !!u.phoneVerifiedAt })) })
}

export async function POST(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const phone = parsePhone(b?.phone)
  const name = String(b?.name ?? '').trim().slice(0, 80)
  if (!phone) return NextResponse.json({ error: 'Утасны дугаар 8 оронтой байна' }, { status: 400 })
  if (!name) return NextResponse.json({ error: 'Харилцагчийн нэр (байгууллага) оруулна уу' }, { status: 400 })
  const em = await checkEmcEmail(b?.email)
  if ('error' in em) return NextResponse.json({ error: em.error }, { status: 400 })
  const existing = await prisma.user.findUnique({ where: { phone }, select: { cargoId: true } })
  if (existing) {
    return NextResponse.json({ error: existing.cargoId === admin.cargoId ? 'Энэ дугаар аль хэдийн бүртгэлтэй' : 'Энэ дугаар өөр каргод хэрэглэгчээр бүртгэлтэй тул энд нэмэх боломжгүй' }, { status: 409 })
  }
  // Нууц үгийг харилцагч анх нэвтрэхдээ өөрөө үүсгэнэ — одоохондоо таамаглах аргагүй санамсаргүй
  const password = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10)
  const u = await prisma.user.create({ data: { name, phone, password, email: em.email, cargoId: admin.cargoId, role: 'USER' }, select: { id: true } })
  return NextResponse.json({ ok: true, id: u.id })
}

// Нэр, и-мэйл засах. PATCH { id, name?, email? } ('' и-мэйл → арилгана)
export async function PATCH(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const id = Number(b?.id)
  const u = Number.isInteger(id) ? await prisma.user.findFirst({ where: { id, cargoId: admin.cargoId, role: 'USER' }, select: { id: true } }) : null
  if (!u) return NextResponse.json({ error: 'Харилцагч олдсонгүй' }, { status: 404 })
  const data: { name?: string; email?: string | null } = {}
  if ('name' in b) { const n = String(b.name ?? '').trim().slice(0, 80); if (!n) return NextResponse.json({ error: 'Нэр хоосон байна' }, { status: 400 }); data.name = n }
  if ('email' in b) { const em = await checkEmcEmail(b.email, u.id); if ('error' in em) return NextResponse.json({ error: em.error }, { status: 400 }); data.email = em.email }
  await prisma.user.update({ where: { id: u.id }, data })
  return NextResponse.json({ ok: true })
}
