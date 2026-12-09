// aicargo.mn/erlian — Эрээний агуулахын хайлт. Нэвтрэх кодыг super admin тохируулна; код солигдвол
// хуучин cookie хүчингүй болно (cookie = HMAC(JWT_SECRET, код)).
import crypto from 'crypto'
import type { NextRequest } from 'next/server'
import { prisma } from './prisma'

export const ERLIAN_COOKIE = 'erlian'

export async function erlianConfig() {
  return (await prisma.erlianConfig.findUnique({ where: { id: 1 } })) ?? { id: 1, code: '', ttName: 'TT карго', ttPhone: '', updatedAt: new Date() }
}

export function erlianToken(code: string): string {
  return crypto.createHmac('sha256', process.env.JWT_SECRET!).update(`erlian:${code}`).digest('hex')
}

export async function erlianAuthed(req: NextRequest): Promise<boolean> {
  const cfg = await erlianConfig()
  const got = req.cookies.get(ERLIAN_COOKIE)?.value
  if (!cfg.code || !got) return false
  const a = Buffer.from(erlianToken(cfg.code)), b = Buffer.from(got)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}
