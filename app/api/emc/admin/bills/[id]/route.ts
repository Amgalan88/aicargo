// EMC админ: тооцоо — гараар «Төлсөн» болгох/буцаах, бүх талбарыг засах, устгах (төлөгдөөгүй бол)
// PATCH { paid: bool } | { edit: true, targetCargoId, date, volumeM3, weightKg, rateM3, rateKg, amountMnt ('' = бодох), note,
//         keepLedger: string[], keepGoods: string[], ledgerImages, goodsImages }
import { NextRequest, NextResponse } from 'next/server'
import { v2 as cloudinary } from 'cloudinary'
import { prisma } from '@/lib/prisma'
import { emcAdmin } from '@/lib/emc'
import { validImage } from '@/lib/label-read'
import { notifyCargoAdmins } from '@/lib/emc-bill'

export const maxDuration = 60

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const num = (v: unknown) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null }
const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const id = Number((await params).id)
  const b = await req.json().catch(() => ({}))
  const bill = await prisma.emcBill.findFirst({ where: { id, cargoId: admin.cargoId } })
  if (!bill) return NextResponse.json({ error: 'Тооцоо олдсонгүй' }, { status: 404 })

  if ('paid' in b) {
    if (b.paid && bill.paidAt) return NextResponse.json({ ok: true })
    if (!b.paid && bill.paidBy === 'QPay') return NextResponse.json({ error: 'QPay-ээр төлөгдсөн тооцоог буцаахгүй' }, { status: 409 })
    const actor = await prisma.user.findUnique({ where: { id: admin.userId }, select: { name: true } })
    await prisma.emcBill.update({ where: { id }, data: b.paid ? { paidAt: new Date(), paidBy: `Гараар · ${actor?.name ?? 'админ'}` } : { paidAt: null, paidBy: null } })
    return NextResponse.json({ ok: true })
  }

  if (!b.edit) return NextResponse.json({ error: 'Юу өөрчлөхөө заана уу' }, { status: 400 })

  // Зураг: үлдээх хуучин URL (одоо байгаа дотроос) + шинээр нэмсэн
  const keep = (v: unknown, old: unknown) => { const o = Array.isArray(old) ? old as string[] : []; return (Array.isArray(v) ? v : o).filter((u: unknown): u is string => typeof u === 'string' && o.includes(u)) }
  const up = (imgs: unknown, kind: string) => Promise.all((Array.isArray(imgs) ? imgs : []).map(validImage).filter(Boolean).slice(0, 6).map(i =>
    cloudinary.uploader.upload(`data:${i!.mediaType};base64,${i!.data}`, { folder: `emc/${admin.cargoId}/bills/${kind}` }).then(r => r.secure_url)))
  const [newLedger, newGoods] = await Promise.all([up(b.ledgerImages, 'ledger'), up(b.goodsImages, 'goods')])
  const ledgerPhotos = [...keep(b.keepLedger, bill.ledgerPhotos), ...newLedger].slice(0, 6)
  const goodsPhotos = [...keep(b.keepGoods, bill.goodsPhotos), ...newGoods].slice(0, 6)
  const note = String(b.note ?? '').trim().slice(0, 500) || null

  // Төлөгдсөн тооцоонд зөвхөн тайлбар, зураг
  if (bill.paidAt) {
    await prisma.emcBill.update({ where: { id }, data: { note, ledgerPhotos, goodsPhotos } })
    return NextResponse.json({ ok: true, onlyNotes: true })
  }

  const target = Number(b.targetCargoId)
  const cargo = Number.isInteger(target) ? await prisma.cargo.findFirst({ where: { id: target, groupId: { not: null } }, select: { id: true } }) : null
  if (!cargo) return NextResponse.json({ error: 'Каргогоо сонгоно уу' }, { status: 400 })
  const date = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : bill.date
  const volumeM3 = num(b.volumeM3), weightKg = num(b.weightKg)
  const rateM3 = Math.max(0, Math.round(Number(b.rateM3) || 0)), rateKg = Math.max(0, Math.round(Number(b.rateKg) || 0))
  const calc = Math.round((volumeM3 ?? 0) * rateM3 + (weightKg ?? 0) * rateKg)
  const amountMnt = b.amountMnt != null && b.amountMnt !== '' ? Math.round(Number(b.amountMnt)) : calc
  if (!Number.isFinite(amountMnt) || amountMnt <= 0 || amountMnt > 2_000_000_000) return NextResponse.json({ error: 'Дүн буруу — м³ / кг, үнээ шалгана уу' }, { status: 400 })

  await prisma.emcBill.update({ where: { id }, data: { targetCargoId: cargo.id, date, volumeM3, weightKg, rateM3, rateKg, amountMnt, note, ledgerPhotos, goodsPhotos } })
  // Дүн эсвэл карго өөрчлөгдвөл тухайн каргод мэдэгдэнэ (QPay нэхэмжлэх дараагийн төлөлтөд шинээр үүснэ)
  if (cargo.id !== bill.targetCargoId || amountMnt !== bill.amountMnt) {
    await notifyCargoAdmins(cargo.id, `EMC тооцоо засагдлаа · ${mnt(amountMnt)}`, `${date} ачилтын тооцоо шинэчлэгдлээ`)
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const id = Number((await params).id)
  const r = await prisma.emcBill.deleteMany({ where: { id, cargoId: admin.cargoId, paidAt: null } })
  if (!r.count) return NextResponse.json({ error: 'Зөвхөн төлөгдөөгүй тооцоог устгана' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
