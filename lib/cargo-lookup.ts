// Трак код / монгол утсаар аль каргоных болохыг бүх каргоноос хайна (aicargo.mn зураг хайлт, /erlian).
import { prisma } from './prisma'
import { parsePhone } from './phone'
import { cargoAddresses } from './ereen-address'
import { toLatin } from './translit'

export type TrackHit = { cargo: string; latin: string; status: string; phone: string | null; name: string | null; price: number | null; updatedAt: Date }
export type PhoneHit = { cargo: string; latin: string; name: string | null; ereen: boolean }
export type PhotoItem =
  | { kind: 'track'; code: string; matches: TrackHit[] }
  | { kind: 'phone'; phone: string; cargos: PhoneHit[] }

export async function lookupCodes(codes: string[]): Promise<PhotoItem[]> {
  if (!codes.length) return []
  const rows = await prisma.shipment.findMany({
    where: { trackCode: { in: codes } },
    select: { trackCode: true, status: true, phone: true, adminPrice: true, updatedAt: true, cargo: { select: { name: true } }, user: { select: { name: true, phone: true } } },
    orderBy: { updatedAt: 'desc' },
  })
  return codes.map(code => ({
    kind: 'track' as const, code,
    matches: rows.filter(r => r.trackCode === code).map(r => ({
      cargo: r.cargo.name, latin: toLatin(r.cargo.name), status: r.status,
      phone: r.user?.phone || r.phone || null, name: r.user?.name || null,
      price: r.adminPrice != null ? Number(r.adminPrice) : null, updatedAt: r.updatedAt,
    })),
  }))
}

export async function lookupPhones(phones: string[]): Promise<PhotoItem[]> {
  if (!phones.length) return []
  const [users, loose, cargos] = await Promise.all([
    prisma.user.findMany({ where: { phone: { in: phones }, role: 'USER' }, select: { phone: true, name: true, cargo: { select: { name: true } } } }),
    prisma.shipment.findMany({ where: { phone: { in: phones }, userId: null }, distinct: ['cargoId', 'phone'], select: { phone: true, cargo: { select: { name: true } } } }),
    prisma.cargo.findMany({ select: { name: true, ereemTitle: true, ereemReceiver: true, ereemPhone: true, ereemRegion: true, ereemAddress: true, ereemAddresses: true } }),
  ])
  return phones.map(phone => {
    const list: PhoneHit[] = []
    const seen = new Set<string>()
    const add = (cargo: string | undefined, name: string | null, ereen: boolean) => {
      const k = `${cargo}|${ereen}`
      if (!cargo || seen.has(k)) return
      seen.add(k); list.push({ cargo, latin: toLatin(cargo), name, ereen })
    }
    // Шошгон дээрх утас каргоны Эрээний хаягийнх байвал тэр карго руу илгээсэн ачаа
    for (const c of cargos) if (cargoAddresses(c).some(x => parsePhone(x.phone) === phone)) add(c.name, null, true)
    for (const u of users) if (u.phone === phone) add(u.cargo?.name, u.name || null, false)
    for (const s of loose) if (s.phone === phone) add(s.cargo.name, null, false)
    return { kind: 'phone' as const, phone, cargos: list }
  })
}

export const hasHit = (items: PhotoItem[]) => items.some(i => (i.kind === 'track' ? i.matches.length : i.cargos.length) > 0)
