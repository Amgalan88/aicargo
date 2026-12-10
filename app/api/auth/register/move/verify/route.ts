import { EMC_SLUG } from '@/lib/emc-slug'
import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { prisma } from '@/lib/prisma'
import { signToken, setAuthCookie } from '@/lib/auth'
import { consumeVerification } from '@/lib/phone-verification'
import { joinPromo } from '@/lib/promo'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})
const ipRatelimit = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, '10 m'), prefix: 'register-move-verify-ip' })
const phoneRatelimit = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(8, '10 m'), prefix: 'register-move-verify-phone' })

export async function POST(req: NextRequest) {
  // Эзэн гэдгээ и-мэйлийн кодоор (code) эсвэл утсаа SMS-ээр (verificationId, зорилго "move") батална
  const { name, phone, password, cargoId, code, verificationId, promoCode } = await req.json()
  if (!name || !phone || !password || !cargoId || (!code && !verificationId)) {
    return NextResponse.json({ error: 'Мэдээлэл дутуу байна' }, { status: 400 })
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'anonymous'
  const [{ success: ipOk }, { success: phoneOk }] = await Promise.all([
    ipRatelimit.limit(ip),
    phoneRatelimit.limit(String(phone)),
  ])
  if (!ipOk || !phoneOk) {
    return NextResponse.json({ error: 'Хэт олон оролдлого. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 })
  }

  const cargo = await prisma.cargo.findUnique({ where: { id: Number(cargoId) } })
  if (!cargo) {
    return NextResponse.json({ error: 'Карго олдсонгүй' }, { status: 400 })
  }
  // emc.aicargo.mn — харилцагчийг зөвхөн админ бүртгэнэ, өөрөө бүртгүүлэх/шилжих боломжгүй
  if (cargo.slug === EMC_SLUG) {
    return NextResponse.json({ error: 'Энэ каргод зөвхөн админ харилцагч бүртгэнэ' }, { status: 403 })
  }

  const user = await prisma.user.findUnique({ where: { phone } })
  if (!user || user.role !== 'USER' || user.cargoId === cargo.id || (!verificationId && !user.email)) {
    return NextResponse.json({ error: 'Шилжүүлэх боломжгүй байна' }, { status: 400 })
  }
  if (String(password).length < 6) {
    return NextResponse.json({ error: 'Нууц үг хамгийн багадаа 6 тэмдэгт байна' }, { status: 400 })
  }

  let otp: { id: number } | null = null
  if (verificationId) {
    if (!(await consumeVerification(String(verificationId), String(phone), 'move'))) {
      return NextResponse.json({ error: 'Баталгаажуулалт хүчингүй эсвэл хугацаа дууссан. Дахин баталгаажуулна уу' }, { status: 400 })
    }
  } else {
    otp = await prisma.otp.findFirst({
      where: { email: user.email!, code, used: false, expiresAt: { gt: new Date() } },
      orderBy: { id: 'desc' },
    })
    if (!otp) {
      return NextResponse.json({ error: 'Код буруу эсвэл хугацаа дууссан байна' }, { status: 400 })
    }
  }

  const hashed = await bcrypt.hash(password, 10)

  const moved = await prisma.$transaction(async tx => {
    if (otp) await tx.otp.update({ where: { id: otp.id }, data: { used: true } })
    const updated = await tx.user.update({
      where: { id: user.id },
      data: { name, password: hashed, cargoId: cargo.id, tokenVersion: { increment: 1 }, ...(verificationId ? { phoneVerifiedAt: new Date() } : {}) },
    })
    // updatedAt-ыг хөдөлгөхгүй (raw SQL) — олгосон ачаанд энэ нь олгосон огноо
    await tx.$executeRaw`
      UPDATE "Shipment" SET "userId" = ${updated.id}
      WHERE "phone" = ${phone} AND "userId" IS NULL AND "cargoId" = ${cargo.id}`
    return updated
  })

  if (promoCode) await joinPromo(prisma, cargo.id, String(phone), promoCode).catch(e => console.error('promo join', e))

  const token = signToken({ userId: moved.id, role: moved.role, cargoId: moved.cargoId, tokenVersion: moved.tokenVersion })
  const res = NextResponse.json({ ok: true })
  setAuthCookie(res, token)
  return res
}
