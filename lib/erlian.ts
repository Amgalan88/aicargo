// aicargo.mn/erlian — Эрээний агуулахын хайлт (code) ба УБ-ын олголт (ubCode). Кодуудыг super admin тохируулна;
// код солигдвол хуучин cookie хүчингүй болно (cookie = HMAC(JWT_SECRET, эрх:код)).
import crypto from 'crypto'
import type { NextRequest } from 'next/server'
import { prisma } from './prisma'

export const ERLIAN_COOKIE = 'erlian'
export type ErlianRole = 'erlian' | 'ub'

export async function erlianConfig() {
  return (await prisma.erlianConfig.findUnique({ where: { id: 1 } }))
    ?? { id: 1, code: '', ttName: 'TT карго', ttPhone: '', ubName: '', ubCode: '', updatedAt: new Date() }
}

export function erlianToken(role: ErlianRole, code: string): string {
  // 'erlian:' угтвар хэвээр — өмнө нэвтэрсэн Эрээний төхөөрөмжүүд гарахгүй
  return crypto.createHmac('sha256', process.env.JWT_SECRET!).update(`${role}:${code}`).digest('hex')
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

/** Оруулсан код аль эрхийнх болох */
export function roleForCode(cfg: { code: string; ubCode: string }, code: string): ErlianRole | null {
  if (cfg.code && same(code, cfg.code)) return 'erlian'
  if (cfg.ubCode && same(code, cfg.ubCode)) return 'ub'
  return null
}

export async function erlianRole(req: NextRequest): Promise<ErlianRole | null> {
  const got = req.cookies.get(ERLIAN_COOKIE)?.value
  if (!got) return null
  const cfg = await erlianConfig()
  if (cfg.code && same(got, erlianToken('erlian', cfg.code))) return 'erlian'
  if (cfg.ubCode && same(got, erlianToken('ub', cfg.ubCode))) return 'ub'
  return null
}

export async function erlianAuthed(req: NextRequest): Promise<boolean> {
  return (await erlianRole(req)) === 'erlian'
}
