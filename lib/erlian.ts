// aicargo.mn/erlian — Эрээний 2 агуулахын хайлт (code: 9-24, code2: 5-24) ба УБ-ын олголт (ubCode).
// Кодуудыг super admin тохируулна; код солигдвол хуучин cookie хүчингүй (cookie = HMAC(JWT_SECRET, эрх:код)).
import crypto from 'crypto'
import type { NextRequest } from 'next/server'
import { prisma } from './prisma'

export const ERLIAN_COOKIE = 'erlian'
export type ErlianRole = 'erlian' | 'ub'
type Slot = 'erlian' | 'erlian2' | 'ub'
// Эрээний код бүр аль агуулахынх (TT санд хадгалсан ачааны эх сурвалж)
export const ERLIAN_SOURCE: Record<'erlian' | 'erlian2', string> = { erlian: '9-24', erlian2: '5-24' }

export type ErlianAuth = { role: ErlianRole; source: string | null }

export async function erlianConfig() {
  return (await prisma.erlianConfig.findUnique({ where: { id: 1 } }))
    ?? { id: 1, code: '', code2: '', ttName: 'TT карго', ttPhone: '', ubName: '', ubCode: '', updatedAt: new Date() }
}

type Cfg = { code: string; code2: string; ubCode: string }
const slots = (cfg: Cfg): [Slot, string][] => [['erlian', cfg.code], ['erlian2', cfg.code2], ['ub', cfg.ubCode]]

export function erlianToken(slot: Slot, code: string): string {
  // 'erlian:' угтвар хэвээр — өмнө нэвтэрсэн 9-24-ийн төхөөрөмжүүд гарахгүй
  return crypto.createHmac('sha256', process.env.JWT_SECRET!).update(`${slot}:${code}`).digest('hex')
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

const toAuth = (slot: Slot): ErlianAuth => slot === 'ub' ? { role: 'ub', source: null } : { role: 'erlian', source: ERLIAN_SOURCE[slot] }

/** Оруулсан код аль эрхийнх болох — cookie-д хадгалах token-той хамт */
export function matchCode(cfg: Cfg, code: string): (ErlianAuth & { token: string }) | null {
  for (const [slot, c] of slots(cfg)) if (c && same(code, c)) return { ...toAuth(slot), token: erlianToken(slot, c) }
  return null
}

export async function erlianAuth(req: NextRequest): Promise<ErlianAuth | null> {
  const got = req.cookies.get(ERLIAN_COOKIE)?.value
  if (!got) return null
  const cfg = await erlianConfig()
  for (const [slot, c] of slots(cfg)) if (c && same(got, erlianToken(slot, c))) return toAuth(slot)
  return null
}

export async function erlianRole(req: NextRequest): Promise<ErlianRole | null> {
  return (await erlianAuth(req))?.role ?? null
}

export async function erlianAuthed(req: NextRequest): Promise<boolean> {
  return (await erlianRole(req)) === 'erlian'
}
