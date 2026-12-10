import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { getAuthUser } from '@/lib/auth'
import { emcCargoId } from '@/lib/emc'
import EmcClient from './EmcClient'

export const metadata: Metadata = { title: 'Миний ачаа · EMC', robots: { index: false, follow: false } }

export default async function EmcPage() {
  const user = await getAuthUser()
  const id = await emcCargoId()
  if (!user || user.role !== 'USER' || !id || user.cargoId !== id) redirect('/login')
  return <EmcClient />
}
