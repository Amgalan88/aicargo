import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { uploadLogo } from '@/lib/cloudinary'
import { validateSlug, PAID_SIGNUP } from '@/lib/cargo-signup'
import { consumeVerification } from '@/lib/phone-verification'
import { bylConfigured } from '@/lib/byl'
import { SIGNUP_PRICE } from '@/lib/billing'
import { HOLD_QPAY_MS, attachQpayInvoice, newSecret, phoneHeld, slugHeld } from '@/lib/cargo-purchase'

// POST /api/signup-cargo/start — шинэ карго нээх хүсэлт: QPay (Byl) нэхэмжлэх үүсгэнэ. Карго төлбөр орсны дараа үүснэ.
// Хаяг, утсыг HOLD_QPAY_MS хугацаанд түр захиална. Хариуд { id, secret, url } — хуудас secret-ээр төлөвөө шалгана.
export async function POST(req: NextRequest) {
  if (!PAID_SIGNUP) return NextResponse.json({ error: 'Хуудсаа шинэчилнэ үү' }, { status: 410 })
  if (!bylConfigured()) return NextResponse.json({ error: 'Онлайн төлбөр түр ажиллахгүй байна. Түр хүлээгээд дахин оролдоно уу' }, { status: 503 })

  let body: {
    cargoName?: string; slug?: string; adminName?: string; phone?: string; password?: string; verificationId?: string
    searchByPhone?: boolean; notificationsEnabled?: boolean; logoBase64?: string; agree?: boolean
  }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }

  const cargoName = body.cargoName?.trim() ?? ''
  const slug = body.slug?.trim().toLowerCase() ?? ''
  const adminName = body.adminName?.trim() ?? ''
  const phone = body.phone?.trim() ?? ''
  const password = body.password ?? ''
  const verificationId = String(body.verificationId ?? '')

  if (cargoName.length < 2 || cargoName.length > 60 || adminName.length < 2 || !/^\d{8}$/.test(phone) || password.length < 6 || !verificationId) {
    return NextResponse.json({ error: 'Мэдээлэл дутуу эсвэл буруу байна' }, { status: 400 })
  }
  if (!body.logoBase64) return NextResponse.json({ error: 'Лого оруулна уу' }, { status: 400 })
  if (body.agree !== true) return NextResponse.json({ error: 'Төлбөрийн нөхцөлийг зөвшөөрнө үү' }, { status: 400 })
  const slugErr = validateSlug(slug)
  if (slugErr) return NextResponse.json({ error: slugErr }, { status: 400 })

  const [slugTaken, phoneTaken, sHeld, pHeld] = await Promise.all([
    prisma.cargo.findUnique({ where: { slug }, select: { id: true } }),
    prisma.user.findUnique({ where: { phone }, select: { id: true } }),
    slugHeld(slug),
    phoneHeld(phone),
  ])
  if (slugTaken) return NextResponse.json({ error: 'Энэ subdomain аль хэдийн эзэмшигдсэн байна' }, { status: 409 })
  if (sHeld) return NextResponse.json({ error: 'Энэ subdomain-ийг өөр хүн яг одоо төлбөр төлж авч байна. Өөр нэр сонгоно уу' }, { status: 409 })
  if (phoneTaken) return NextResponse.json({ error: 'Энэ утасны дугаар бүртгэлтэй байна' }, { status: 409 })
  if (pHeld) return NextResponse.json({ error: 'Энэ утсаар төлбөр хүлээгдэж буй хүсэлт байна. Түр хүлээгээд дахин оролдоно уу' }, { status: 409 })
  if (!(await consumeVerification(verificationId, phone, 'cargo'))) {
    return NextResponse.json({ error: 'Утасны дугаараа баталгаажуулна уу' }, { status: 400 })
  }

  const purchase = await prisma.cargoPurchase.create({
    data: {
      kind: 'SIGNUP', method: 'QPAY', amount: SIGNUP_PRICE, slug, cargoName, adminName, phone,
      passwordHash: await bcrypt.hash(password, 10),
      searchByPhone: body.searchByPhone === true, notificationsEnabled: body.notificationsEnabled === true,
      secret: newSecret(), expiresAt: new Date(Date.now() + HOLD_QPAY_MS),
    },
  })
  // Лого — бүтэлгүйтвэл бүртгэлийг унагахгүй (дараа нь Тохиргооноос оруулна)
  try {
    const logoUrl = await uploadLogo(body.logoBase64, `signup-${purchase.id}`)
    await prisma.cargoPurchase.update({ where: { id: purchase.id }, data: { logoUrl } })
  } catch (err) { console.error('signup logo upload failed', err) }

  try {
    const inv = await attachQpayInvoice({ id: purchase.id, amount: SIGNUP_PRICE, cargoName, slug, kind: 'SIGNUP' })
    return NextResponse.json({ id: purchase.id, secret: purchase.secret, url: inv.url, amount: SIGNUP_PRICE })
  } catch (e) {
    console.error('signup byl invoice', e)
    // Нэхэмжлэх үүсээгүй — хаяг/утсыг шууд чөлөөлнө
    await prisma.cargoPurchase.update({ where: { id: purchase.id }, data: { status: 'EXPIRED', expiresAt: new Date() } })
    return NextResponse.json({ error: 'Нэхэмжлэх үүсгэж чадсангүй. Дахин оролдоно уу' }, { status: 502 })
  }
}
