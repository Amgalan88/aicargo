// EMC админ: харилцагчийн footer — Facebook холбоос, WeChat QR зураг, төлбөрийн данс
import { NextRequest, NextResponse } from 'next/server'
import { v2 as cloudinary } from 'cloudinary'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'
import { validImage } from '@/lib/label-read'

export const maxDuration = 60

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const [s, c] = await Promise.all([
    prisma.emcSettings.findUnique({ where: { cargoId: admin.cargoId } }),
    prisma.cargo.findUnique({ where: { id: admin.cargoId }, select: { bankName: true, bankAccountHolder: true, bankAccountNumber: true, bankTransferNote: true } }),
  ])
  return NextResponse.json({ facebookUrl: s?.facebookUrl ?? '', wechatQrUrl: s?.wechatQrUrl ?? '', rateM3: s?.rateM3 ?? null, rateTon: s?.rateTon ?? null, ...c })
}

export async function PUT(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const facebookUrl = text(b.facebookUrl, 300)
  if (facebookUrl && !/^https:\/\/(www\.|m\.)?(facebook\.com|fb\.com|fb\.me)\//i.test(facebookUrl)) {
    return NextResponse.json({ error: 'Facebook холбоос https://facebook.com/… хэлбэртэй байна' }, { status: 400 })
  }
  const rate = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n : null }
  const rateM3 = rate(b.rateM3), rateTon = rate(b.rateTon)
  let wechatQrUrl: string | null | undefined
  if (b.wechatQr === null) wechatQrUrl = null
  else if (b.wechatQr) {
    const img = validImage(b.wechatQr)
    if (!img) return NextResponse.json({ error: 'QR зураг хэт том байна' }, { status: 400 })
    wechatQrUrl = (await cloudinary.uploader.upload(`data:${img.mediaType};base64,${img.data}`, { folder: `emc/${admin.cargoId}/settings` })).secure_url
  }
  await prisma.$transaction([
    prisma.emcSettings.upsert({
      where: { cargoId: admin.cargoId },
      create: { cargoId: admin.cargoId, facebookUrl, wechatQrUrl: wechatQrUrl ?? null, rateM3, rateTon },
      update: { facebookUrl, rateM3, rateTon, ...(wechatQrUrl !== undefined ? { wechatQrUrl } : {}) },
    }),
    prisma.cargo.update({
      where: { id: admin.cargoId },
      data: { bankName: text(b.bankName, 80), bankAccountHolder: text(b.bankAccountHolder, 120), bankAccountNumber: text(b.bankAccountNumber, 60), bankTransferNote: text(b.bankTransferNote, 300) },
    }),
  ])
  return NextResponse.json({ ok: true })
}
