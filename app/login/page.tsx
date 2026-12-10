import { getCargoFromSubdomain } from '@/lib/cargo-context'
import LoginClient from './LoginClient'
import { headers } from 'next/headers'
import { EMC_SLUG } from '@/lib/emc-slug'

export const revalidate = 0

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const cargo = await getCargoFromSubdomain()
  const next = (await searchParams).next
  // Зөвхөн админы дотоод хуудас руу буцаана — гадны хаяг руу чиглүүлэхгүй
  const adminNext = next && /^\/admin\/[A-Za-z0-9/_\-?=&]*$/.test(next) ? next : undefined
  // emc.aicargo.mn: өөрөө бүртгүүлэхгүй — админ бүртгэсэн харилцагч анх утсаа баталгаажуулж нууц үг үүсгэнэ
  const emc = (await headers()).get('x-cargo-slug') === EMC_SLUG
  return <LoginClient cargoName={cargo?.name} logoUrl={cargo?.logoUrl ?? undefined} adminNext={adminNext} emc={emc} />
}
