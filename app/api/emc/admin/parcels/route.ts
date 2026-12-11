// EMC админ: ачаа. GET ?status= — жагсаалт; POST — Эрээний агуулахад хүлээн авсан ачааг зураг, мэдээлэлтэй бүртгэнэ
import { NextRequest, NextResponse } from 'next/server'
import { v2 as cloudinary } from 'cloudinary'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { emcAdmin, emcNo, notifyEmc } from '@/lib/emc'
import { validImage } from '@/lib/label-read'

export const maxDuration = 60

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const num = (v: unknown) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null }

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const status = req.nextUrl.searchParams.get('status')
  const parcels = await prisma.emcParcel.findMany({
    where: { cargoId: admin.cargoId, ...(status ? { status } : {}) },
    orderBy: { seq: 'desc' }, take: 300,
  })
  const [users, trucks] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: [...new Set(parcels.map(p => p.userId))] } }, select: { id: true, name: true, phone: true } }),
    prisma.emcTruck.findMany({ where: { id: { in: [...new Set(parcels.map(p => p.truckId).filter((x): x is number => !!x))] } }, select: { id: true, name: true, loadedAt: true, arrivedAt: true, stage: true, stageAt: true } }),
  ])
  const u = new Map(users.map(x => [x.id, x])), t = new Map(trucks.map(x => [x.id, { id: x.id, name: x.name, loadedAt: x.loadedAt, arrivedAt: x.arrivedAt, stage: x.stage, stageAt: x.stageAt }]))
  return NextResponse.json({ parcels: parcels.map(p => ({ ...p, no: emcNo(p.seq), customer: u.get(p.userId) ?? null, truck: p.truckId ? t.get(p.truckId) ?? null : null })) })
}

export async function POST(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const userId = Number(b?.userId)
  const customer = Number.isInteger(userId) ? await prisma.user.findFirst({ where: { id: userId, cargoId: admin.cargoId, role: 'USER' }, select: { id: true } }) : null
  if (!customer) return NextResponse.json({ error: 'Харилцагчаа сонгоно уу' }, { status: 400 })
  const priceMnt = Math.round(Number(b?.priceMnt) || 0)
  if (priceMnt < 0 || priceMnt > 1_000_000_000) return NextResponse.json({ error: 'Төлбөрийн дүн буруу' }, { status: 400 })
  const images = (Array.isArray(b?.images) ? b.images : []).map(validImage).filter(Boolean).slice(0, 8)
  if (!images.length) return NextResponse.json({ error: 'Барааны зураг дор хаяж 1 оруулна уу' }, { status: 400 })

  const photos = await Promise.all(images.map((img: { mediaType: string; data: string }) =>
    cloudinary.uploader.upload(`data:${img.mediaType};base64,${img.data}`, { folder: `emc/${admin.cargoId}` }).then(r => r.secure_url)))

  // Дугаар (#001 …) — зэрэг хадгалахад давхцвал дахин оролдоно
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await prisma.emcParcel.findFirst({ where: { cargoId: admin.cargoId }, orderBy: { seq: 'desc' }, select: { seq: true } })
    const seq = (last?.seq ?? 0) + 1
    try {
      const p = await prisma.emcParcel.create({
        data: {
          cargoId: admin.cargoId, seq, userId: customer.id, photos,
          description: String(b?.description ?? '').trim().slice(0, 500) || null,
          weightKg: num(b?.weightKg), volumeM3: num(b?.volumeM3), priceMnt,
        },
      })
      await notifyEmc([customer.id], `${emcNo(seq)} ачаа хүлээн авлаа`, 'Эрээний агуулахад хүлээн авлаа · УБ руу ачигдахаар хүлээж байна')
      return NextResponse.json({ ok: true, id: p.id, no: emcNo(seq) })
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue
      throw e
    }
  }
  return NextResponse.json({ error: 'Дахин оролдоно уу' }, { status: 409 })
}
