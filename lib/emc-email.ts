// EMC харилцагчийн и-мэйл: шалгах, давхардал (User.email системд ганц)
import { prisma } from './prisma'
import { normEmail } from './email'

const RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** '' → null (арилгах). Буруу эсвэл өөр хэрэглэгчийнх бол error */
export async function checkEmcEmail(raw: unknown, selfId?: number): Promise<{ email: string | null } | { error: string }> {
  const email = normEmail(raw)
  if (!email) return { email: null }
  if (email.length > 120 || !RE.test(email)) return { error: 'И-мэйл хаяг буруу байна' }
  const other = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, ...(selfId ? { id: { not: selfId } } : {}) }, select: { id: true } })
  if (other) return { error: 'Энэ и-мэйл өөр акаунтад бүртгэлтэй байна' }
  return { email }
}
