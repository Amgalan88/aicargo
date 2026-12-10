import { prisma } from '@/lib/prisma'
import { getCargoFromSubdomain } from '@/lib/cargo-context'
import RegisterClient from './RegisterClient'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { EMC_SLUG } from '@/lib/emc-slug'

export const revalidate = 0

export default async function RegisterPage() {
  const subdomain = await getCargoFromSubdomain()

  // emc.aicargo.mn — өөрөө бүртгүүлэхгүй, админ бүртгэсэн утсаар нэвтэрнэ
  if ((await headers()).get('x-cargo-slug') === EMC_SLUG) redirect('/login')
  if (subdomain) {
    return <RegisterClient cargos={[subdomain]} lockedCargoId={subdomain.id} promo={!!subdomain.promoEnabled} />
  }

  const cargos = await (prisma.cargo.findMany as any)({
    where: { slug: { not: EMC_SLUG } },
    select: { id: true, name: true, logoUrl: true },
    orderBy: { name: 'asc' },
  })

  return <RegisterClient cargos={cargos} />
}
