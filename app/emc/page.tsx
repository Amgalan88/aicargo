import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { getAuthUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { emcCargoId } from '@/lib/emc'
import EmcClient from './EmcClient'

export const metadata: Metadata = { title: 'Миний ачаа', robots: { index: false, follow: false } }

export default async function EmcPage() {
  const user = await getAuthUser()
  const id = await emcCargoId()
  if (!user || user.role !== 'USER' || !id || user.cargoId !== id) redirect('/login')
  // Header: лого, нэр. Footer: Facebook, WeChat QR, данс — админы EMC «Тохиргоо»-ноос
  const [c, s] = await Promise.all([
    prisma.cargo.findUnique({ where: { id }, select: { name: true, logoUrl: true, bankName: true, bankAccountHolder: true, bankAccountNumber: true, bankTransferNote: true } }),
    prisma.emcSettings.findUnique({ where: { cargoId: id } }),
  ])
  return (
    <EmcClient cargo={{
      name: c?.name ?? '', logoUrl: c?.logoUrl ?? '',
      facebookUrl: s?.facebookUrl ?? null, wechatQrUrl: s?.wechatQrUrl ?? null,
      bankName: c?.bankName ?? null, bankAccountHolder: c?.bankAccountHolder ?? null, bankAccountNumber: c?.bankAccountNumber ?? null, bankTransferNote: c?.bankTransferNote ?? null,
    }} />
  )
}
