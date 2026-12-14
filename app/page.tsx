import { Manrope } from 'next/font/google'
import { getAuthUser } from '@/lib/auth'
import { getCargoFromSubdomain } from '@/lib/cargo-context'
import { redirect } from 'next/navigation'
import { unstable_cache } from 'next/cache'
import { prisma } from '@/lib/prisma'
import LandingClient from './LandingClient'
import MarketingLanding from './MarketingLanding'
import { EMC_SLUG, emcCargoId } from '@/lib/emc'
import { EMC_BILLS_PATH, warehouseOnly } from '@/lib/emc-access'

const landingFont = Manrope({
  subsets: ['cyrillic', 'latin'],
  display: 'swap',
})

export const revalidate = 0

// Нүүр хуудасны тоонууд — зочин бүрт бүх ачааг тоолохгүй, 10 минут тутам шинэчилнэ
const landingStats = unstable_cache(
  () => Promise.all([
    prisma.cargo.count(),
    prisma.user.count({ where: { role: 'USER' } }),
    prisma.shipment.count(),
  ]),
  ['landing-stats'],
  { revalidate: 600 },
)

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const user = await getAuthUser()
  // Super admin "/?preview=1"-ээр нэвтэрсэн хэвээр нүүр хуудсыг харна
  const superPreview = user?.role === 'SUPER_ADMIN' && (await searchParams).preview === '1'
  if (user && !superPreview) {
    if (user.role === 'SUPER_ADMIN') redirect('/super')
    if (user.role === 'ADMIN') {
      // Батч горимт каргогийн админ УБ руу ачигдсан хуудсаар эхэлнэ
      let batchMode = false
      if (user.cargoId) {
        const c = await (prisma.cargo as any).findUnique({ where: { id: user.cargoId }, select: { batchEnabled: true, slug: true, groupId: true, paidUntil: true } })
        batchMode = !!c?.batchEnabled
        // emc.aicargo.mn — том багц ачааны тусдаа хуудас
        if (c?.slug === EMC_SLUG) redirect('/admin/emc')
        // Вэбийн төлбөр дуусаж хаагдсан группийн карго — нээлттэй үлдсэн EMC тооцоо руу
        if (c && warehouseOnly({ hasGroup: !!c.groupId, slug: c.slug, paidUntil: c.paidUntil })) redirect(EMC_BILLS_PATH)
      }
      redirect(batchMode ? '/admin/batches' : '/admin/import')
    }
    if (user.role === 'EREEN') redirect('/batch')
    if (user.cargoId && user.cargoId === await emcCargoId()) redirect('/emc')
    redirect('/orders')
  }

  const cargo = await getCargoFromSubdomain()
  if (cargo) return <LandingClient cargo={cargo} />

  // Үндсэн домэйн — карго компанид зориулсан танилцуулга хуудас
  const [[cargos, users, shipments], partnerCargos, warehouses] = await Promise.all([
    landingStats(),
    // Итгэл төрүүлэх: төлбөр хэвийн (эсвэл дуусаад 20 хоног болоогүй) + логотой бүх каргонууд
    prisma.cargo.findMany({
      where: { logoUrl: { not: null }, paidUntil: { gte: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000) } },
      select: { id: true, name: true, logoUrl: true },
      orderBy: { id: 'asc' },
    }),
    prisma.partnerWarehouse.findMany({
      where: { active: true },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      select: { id: true, slug: true, name: true, imageUrl: true },
    }),
  ])
  const warehouseCards = warehouses

  return (
    <MarketingLanding
      stats={{ cargos, users, shipments }}
      partnerCargos={JSON.parse(JSON.stringify(partnerCargos))}
      warehouses={warehouseCards}
      superPreview={superPreview}
      fontClass={landingFont.className}
    />
  )
}
