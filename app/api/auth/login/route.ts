import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { prisma } from '@/lib/prisma'
import { signToken, setAuthCookie } from '@/lib/auth'
import { isLinkedOwner } from '@/lib/multi-cargo'
import { EMC_BILLS_PATH, warehouseOnly } from '@/lib/emc-access'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})

const ratelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '60 s'),
  prefix: 'login',
})

// Нэг дугаар руу олон IP-ээс дайрахаас хамгаална
const phoneRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '15 m'),
  prefix: 'login-phone',
})

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'anonymous'
  const { success } = await ratelimit.limit(ip)
  if (!success) {
    return NextResponse.json({ error: 'Хэт олон оролдлого. 1 минутын дараа дахин оролдоно уу.' }, { status: 429 })
  }

  const { phone, password } = await req.json()

  if (!phone || !password) {
    return NextResponse.json({ error: 'Утас болон нууц үгээ оруулна уу' }, { status: 400 })
  }

  const { success: phoneOk } = await phoneRatelimit.limit(String(phone))
  if (!phoneOk) {
    return NextResponse.json({ error: 'Энэ дугаарт хэт олон оролдлого хийгдлээ. 15 минутын дараа дахин оролдоно уу.' }, { status: 429 })
  }

  const user = await prisma.user.findUnique({ where: { phone } })
  if (!user) {
    return NextResponse.json({ error: 'Утас эсвэл нууц үг буруу' }, { status: 401 })
  }

  const valid = await bcrypt.compare(password, user.password)
  if (!valid) {
    return NextResponse.json({ error: 'Утас эсвэл нууц үг буруу' }, { status: 401 })
  }

  // Субдомэйн дээр зөвхөн тухайн каргогийн акаунтаар нэвтэрнэ
  const hostSlug = req.headers.get('x-cargo-slug')
  // Нэг эзэмшигч — олон карго: эзэмшигч өөрийн нээсэн каргоны хаягаар нэвтэрвэл тэр каргоны токен авна
  let linkedTo: number | null = null
  if (hostSlug && user.role !== 'SUPER_ADMIN') {
    const hostCargo = await prisma.cargo.findUnique({ where: { slug: hostSlug }, select: { id: true } })
    if (hostCargo && hostCargo.id !== user.cargoId && user.role === 'ADMIN' && !user.isStaffAdmin && await isLinkedOwner(user.id, hostCargo.id)) {
      linkedTo = hostCargo.id
    } else if (!hostCargo || hostCargo.id !== user.cargoId) {
      return NextResponse.json(
        { error: hostCargo ? 'Энэ дугаар энэ каргод бүртгэлгүй байна. "Бүртгүүлэх" хэсгээр энэ каргод бүртгүүлнэ үү.' : 'Энэ хаягаар карго олдсонгүй. Каргоныхоо зөв хаягаар орно уу.' },
        { status: 403 },
      )
    }
  }

  const cargoId = user.role === 'SUPER_ADMIN' ? null : linkedTo ?? user.cargoId
  const token = signToken({ userId: user.id, role: user.role, cargoId, tokenVersion: user.tokenVersion })

  // Батч горимт каргогийн админ өөр нүүр хуудастай
  let batchMode = false
  // Вэбийн төлбөр дуусаж хаагдсан группийн карго шууд EMC тооцоо руу орно (lib/emc-access)
  let home: string | undefined
  if (user.role === 'ADMIN' && cargoId) {
    const cargo = await (prisma.cargo as any).findUnique({ where: { id: cargoId }, select: { batchEnabled: true, groupId: true, slug: true, paidUntil: true } })
    batchMode = !!cargo?.batchEnabled
    if (cargo && warehouseOnly({ hasGroup: !!cargo.groupId, slug: cargo.slug, paidUntil: cargo.paidUntil })) home = EMC_BILLS_PATH
  }

  const res = NextResponse.json({ ok: true, role: user.role, batchMode, home })
  setAuthCookie(res, token)
  return res
}
