import { getCargoFromSubdomain } from '@/lib/cargo-context'
import ForgotPasswordClient from './ForgotPasswordClient'

export const revalidate = 0

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ first?: string }> }) {
  const cargo = await getCargoFromSubdomain()
  // emc.aicargo.mn-д анх нэвтрэх: утсаа баталгаажуулж шинэ нууц үг үүсгэнэ (урсгал нь сэргээхтэй ижил)
  const first = (await searchParams).first === '1'
  return <ForgotPasswordClient cargoName={cargo?.name} logoUrl={cargo?.logoUrl ?? undefined} first={first} />
}
