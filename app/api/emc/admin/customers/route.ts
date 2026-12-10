// EMC админ: УБ-ын харилцагчид. Зөвхөн энд бүртгэсэн утас emc.aicargo.mn-д нэвтэрнэ
// (анх Verify.MN-ээр утсаа баталгаажуулж нууц үг үүсгэнэ).
import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'
import { parsePhone } from '@/lib/phone'

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const users = await prisma.user.findMany({
    where: { cargoId: admin.cargoId, role: 'USER' },
    select: { id: true, name: true, phone: true, phoneVerifiedAt: true, createdAt: true },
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
  const existing = await prisma.user.findUnique({ where: { phone }, select: { cargoId: true } })
  if (existing) {
    return NextResponse.json({ error: existing.cargoId === admin.cargoId ? 'Энэ дугаар аль хэдийн бүртгэлтэй' : 'Энэ дугаар өөр каргод хэрэглэгчээр бүртгэлтэй тул энд нэмэх боломжгүй' }, { status: 409 })
  }
  // Нууц үгийг харилцагч анх нэвтрэхдээ өөрөө үүсгэнэ — одоохондоо таамаглах аргагүй санамсаргүй
  const password = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10)
  const u = await prisma.user.create({ data: { name, phone, password, cargoId: admin.cargoId, role: 'USER' }, select: { id: true } })
  return NextResponse.json({ ok: true, id: u.id })
}
