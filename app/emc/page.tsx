import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { getAuthUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { emcCargoId } from '@/lib/emc'
import { parseExtraAddresses } from '@/lib/ereen-address'
import EmcClient from './EmcClient'

export const metadata: Metadata = { title: 'Миний ачаа', robots: { index: false, follow: false } }

export default async function EmcPage() {
  const user = await getAuthUser()
  const id = await emcCargoId()
  if (!user || user.role !== 'USER' || !id || user.cargoId !== id) redirect('/login')
  // Админы «Тохиргоо»-нд оруулсан мэдээлэл (лого, холбоо барих, Эрээний хаяг, данс) — header, footer-т
  const c = await prisma.cargo.findUnique({
    where: { id },
    select: { name: true, logoUrl: true, ereemReceiver: true, ereemPhone: true, ereemRegion: true, ereemAddress: true, ereemTitle: true, ereemAddresses: true, tariff: true, announcement: true, contactInfo: true, bankName: true, bankAccountHolder: true, bankAccountNumber: true, bankTransferNote: true },
  })
  return (
    <EmcClient cargo={{
      name: c?.name ?? '', logoUrl: c?.logoUrl ?? '',
      ereemReceiver: c?.ereemReceiver ?? '', ereemPhone: c?.ereemPhone ?? '', ereemRegion: c?.ereemRegion ?? '', ereemAddress: c?.ereemAddress ?? '',
      addresses: parseExtraAddresses(c?.ereemAddresses).length
        ? [{ name: c?.ereemTitle || 'Хаяг 1', receiver: c?.ereemReceiver ?? '', phone: c?.ereemPhone ?? '', region: c?.ereemRegion ?? '', address: c?.ereemAddress ?? '' }, ...parseExtraAddresses(c?.ereemAddresses)]
        : undefined,
      tariff: c?.tariff ?? null, announcement: c?.announcement ?? null, contactInfo: c?.contactInfo ?? null,
      bankName: c?.bankName ?? null, bankAccountHolder: c?.bankAccountHolder ?? null, bankAccountNumber: c?.bankAccountNumber ?? null, bankTransferNote: c?.bankTransferNote ?? null,
    }} />
  )
}
