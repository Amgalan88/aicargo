// aicargo.mn/erlian — Эрээний 2 агуулахын хайлт (code: 9-24, code2: 5-24) ба УБ-ын олголт (ubCode).
// Кодуудыг super admin тохируулна; код солигдвол хуучин cookie хүчингүй (cookie = HMAC(JWT_SECRET, эрх:код)).
import crypto from 'crypto'
import type { NextRequest } from 'next/server'
import { prisma } from './prisma'

export const ERLIAN_COOKIE = 'erlian'
export type ErlianRole = 'erlian' | 'ub'
type Slot = 'erlian' | 'erlian2' | 'ub' | 'view'
// Эрээний код бүр аль агуулахынх (TT санд хадгалсан ачааны эх сурвалж)
export const ERLIAN_SOURCE: Record<'erlian' | 'erlian2', string> = { erlian: '9-24', erlian2: '5-24' }

export type ErlianAuth = { role: ErlianRole; source: string | null }

export async function erlianConfig() {
  return (await prisma.erlianConfig.findUnique({ where: { id: 1 } }))
    ?? { id: 1, code: '', code2: '', ttName: 'TT карго', ttPhone: '', ubName: '', ubCode: '', viewCode: '', updatedAt: new Date() }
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

const toAuth = (slot: Slot): ErlianAuth => slot === 'erlian' || slot === 'erlian2' ? { role: 'erlian', source: ERLIAN_SOURCE[slot] } : { role: 'ub', source: null }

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

// Үйлдэл хийсэн хүний нэр аудит логт
export async function erlianActor(auth: ErlianAuth): Promise<string> {
  if (auth.role === 'erlian') return `Эрээн ${auth.source ?? ''}`.trim()
  const cfg = await erlianConfig()
  return cfg.ubName ? `УБ · ${cfg.ubName}` : 'УБ'
}

export async function erlianLog(actor: string, action: 'save' | 'found' | 'handover' | 'delete', trackCode: string, detail?: string) {
  await prisma.erlianLog.create({ data: { actor, action, trackCode, detail: detail ?? null } }).catch(e => console.error('[erlian-log]', e))
}

// aicargo.mn/nameless — бүртгэлгүй каргонууд TT сангийн ачааг зөвхөн харна (viewCode). Тусдаа cookie:
// Эрээний ажилтан энд нэвтэрсэн ч ажлын эрх нь солигдохгүй.
export const NAMELESS_COOKIE = 'nameless'
export const viewToken = (code: string) => erlianToken('view', code)

export async function viewAuthed(req: NextRequest): Promise<boolean> {
  const got = req.cookies.get(NAMELESS_COOKIE)?.value
  const cfg = await erlianConfig()
  return !!(got && cfg.viewCode && same(got, viewToken(cfg.viewCode)))
}

export function viewCodeMatches(cfg: { viewCode: string }, code: string): boolean {
  return !!cfg.viewCode && same(code, cfg.viewCode)
}

export type ErlianBucket = { count: number; sum: number }
export type ErlianStats = { total: ErlianBucket; handed: ErlianBucket; open: ErlianBucket; found: ErlianBucket; bySource: Record<string, ErlianBucket> }

/** TT сангийн нийт дүн: нийт / УБ-д олгосон / олгоогүй (хүлээгдэж буй) / Эрээнд эзэн олдсон, эх сурвалжаар */
export async function erlianStats(): Promise<ErlianStats> {
  const rows = await prisma.erlianParcel.findMany({ select: { priceMnt: true, source: true, handedAt: true, foundAt: true } })
  const b = (): ErlianBucket => ({ count: 0, sum: 0 })
  const s: ErlianStats = { total: b(), handed: b(), open: b(), found: b(), bySource: {} }
  const add = (x: ErlianBucket, v: number) => { x.count++; x.sum += v }
  for (const r of rows) {
    add(s.total, r.priceMnt)
    add(r.handedAt ? s.handed : r.foundAt ? s.found : s.open, r.priceMnt)
    add(s.bySource[r.source ?? '—'] ??= b(), r.priceMnt)
  }
  return s
}
