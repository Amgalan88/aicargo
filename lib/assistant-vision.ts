// Админы туслах: ачааны үйлдлийн карт. Шошгоны зурагнаас (Эрээн / Ирсэн) эсвэл чатын AI-ийн олсон кодоор
// юу болохыг урьдчилан харуулна. AI, энэ файл DB-д юу ч бичихгүй — админ картан дээр дармагц клиент
// одоо байгаа API-аар (bulk-import, arrived, handover, registered, ereen/recent, history) хадгална.
import type Anthropic from '@anthropic-ai/sdk'
import { ADMIN_AI_MODEL } from './anthropic'
import { usageUsd } from './assistant-budget'
import { parseTrackCode, parseArrivedCode } from './track-code'
import { parsePhone } from './phone'
import { prisma } from './prisma'

// ereen → Эрээнд, arrived → Ирсэн, handover → Олгох, price → үнэ засах, delete → устгах (Бүртгүүлсэн/Эрээнд),
// revert → нэг алхам буцаах (Ирсэн → Эрээнд/Бүртгүүлсэн, Олгосон → Ирсэн)
export const ACTIONS = ['ereen', 'arrived', 'handover', 'price', 'delete', 'revert'] as const
export type LabelAction = (typeof ACTIONS)[number]
export const isAction = (v: unknown): v is LabelAction => ACTIONS.includes(v as LabelAction)
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type VisionImage = { mediaType: (typeof IMAGE_TYPES)[number]; data: string }
type Read = { image: number; trackCode: string; phone: string }

export type PlanRow = {
  id: number | null        // ачааны id (системд байвал)
  image: number            // аль зураг (1-ээс), чатаас бол 0
  trackCode: string        // цэвэрлэсэн код ('' = уншиж чадаагүй)
  read: string             // AI уншсан түүхий код
  phone: string            // илгээх утас. Бүртгэлтэй эзэнтэй ачаанд хоосон — эзнийг AI-ийн уншсанаар солихгүй
  owner: string | null     // одоогийн эзэн: «Бат · 99112233»
  status: string | null    // одоогийн төлөв, null = системд байхгүй
  price: number | null
  warn: string | null
  ok: boolean              // одоо хадгалж болох эсэх
  needPhone: boolean       // Ирсэн, эзэнгүй, утасгүй — админ утсыг бичвэл хадгалж болно
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['action', 'price', 'labels'],
  properties: {
    action: { type: 'string', enum: ['ereen', 'arrived', 'unknown'] },
    price: { type: 'integer' },
    labels: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['image', 'trackCode', 'phone'],
        properties: { image: { type: 'integer' }, trackCode: { type: 'string' }, phone: { type: 'string' } },
      },
    },
  },
}

const rules = (ignore: string[]) => `Чи карго компанийн админд туслах. Зураг бүр нь Хятадаас ирсэн илгээмжийн шошго, хайрцаг эсвэл дэлгэцийн зураг.

Зураг бүрээс уншина:
- trackCode: илгээмжийн трак код — бар кодын доор хэвлэсэн үсэг, тоо (жш JT5549864301923, YT0731007374692, SF5165649598602, 773452960367650). Захиалгын дугаар, утас, огноо, жин биш. Бүрэн, тод уншигдахгүй бол хоосон үлдээ — тэмдэгт таамаглаж бүү нөх.
- phone: эзний монгол гар утас — яг 8 оронтой, ихэвчлэн 6, 7, 8, 9-өөр эхэлдэг (+976 угтвартай байж болно). Эзэн нь ихэвчлэн хүлээн авагчийн (收) хаягийн мөрийн төгсгөлд латин нэр, утсаа бичдэг: жш "二连浩特市 ... 5栋12号 Bat 88114455" → 88114455. Шошгыг бүхэлд нь, ялангуяа хаягийн мөрүүдийг сайн уншиж 8 оронтой тоо хай. Утас биш: 11 оронтой хятад дугаар (1-ээр эхэлдэг, жш 17281474578, "转1044"), захиалгын дугаар (102-539-00-105), гараар бичсэн 3–4 оронтой тоо (утасны сүүлийн оронгууд), жин, огноо.${ignore.length ? ` Дараах дугаар каргоных — тэднийг бүү сонго: ${ignore.join(', ')}.` : ''} Олдохгүй бол хоосон.
Нэг зурагт хэд хэдэн шошго байвал тус бүрийг тусад нь бич (image дугаар нь ижил). Шошгогүй зураг бол trackCode хоосон нэг мөр бич.

Админы тушаалаас:
- action: Эрээнд оруулах, Эрээн төлөвт → "ereen"; Ирсэн болгох, ирсэнд оруулах → "arrived"; тодорхойгүй → "unknown". Латин үсгээр бичсэн монгол ч байж болно (жш "ereend oruul", "irsen bolgo").
- price: тушаалд дурдсан үнэ төгрөгөөр, бүхэл тоо (жш "үнэ 2500", "2.5 мянга" → 2500). Байхгүй бол 0.`

/** Haiku-ээр зурагнуудыг уншина. Алдаа гарвал throw. */
export async function readLabels(client: Anthropic, images: VisionImage[], command: string, ignorePhones: string[]) {
  const content: Anthropic.ContentBlockParam[] = []
  images.forEach((img, i) => {
    content.push({ type: 'text', text: `Зураг ${i + 1}:` })
    content.push({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } })
  })
  content.push({ type: 'text', text: `Админы тушаал: ${command || '(тушаалгүй)'}` })

  const res = await client.messages.create({
    model: ADMIN_AI_MODEL,
    max_tokens: 4000,
    system: rules(ignorePhones),
    messages: [{ role: 'user', content }],
    // Structured output: JSON-ийг схемийн дагуу баталгаатай буцаана (SDK 0.55-ын төрөлд байхгүй талбар)
    ...({ output_config: { format: { type: 'json_schema', schema: SCHEMA } } } as object),
  })
  const usd = usageUsd(res.usage)
  if ((res.stop_reason as string) === 'refusal') throw new Error('refusal')
  const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('')
  const out = JSON.parse(text) as { action: string; price: number; labels: Read[] }
  return {
    action: out.action === 'ereen' || out.action === 'arrived' ? (out.action as LabelAction) : null,
    price: Number.isFinite(out.price) && out.price > 0 ? Math.round(out.price) : null,
    labels: (Array.isArray(out.labels) ? out.labels : []).slice(0, 40),
    usd,
  }
}

const STATUS_MN: Record<string, string> = { REGISTERED: 'Бүртгүүлсэн', EREEN_ARRIVED: 'Эрээнд', ARRIVED: 'Ирсэн', PICKED_UP: 'Олгосон' }

/** Уншсан мөрүүдийг энэ каргоны DB-тэй тулгаж, юу болохыг урьдчилан харуулна. DB-д бичихгүй. */
export async function planLabels(cargoId: number, action: LabelAction, labels: Read[], price: number | null, ignorePhones: string[]): Promise<PlanRow[]> {
  const ignore = new Set(ignorePhones)
  // Эрээн — заавал жинхэнэ шуудангийн код; бусад нь системд байгаа кодыг (чөлөөт текст ч байж болно) олно
  const parse = action === 'ereen' ? parseTrackCode : parseArrivedCode
  const rows = labels.map(l => {
    const read = String(l.trackCode ?? '').trim().slice(0, 80)
    const p = parsePhone(l.phone)
    return { image: Number(l.image) || 0, read, code: read ? parse(read) ?? '' : '', phone: p && !ignore.has(p) ? p : '' }
  })
  const codes = [...new Set(rows.map(r => r.code).filter(Boolean))]
  const existing = codes.length
    ? await prisma.shipment.findMany({
        where: { cargoId, trackCode: { in: codes } },
        select: { id: true, trackCode: true, status: true, phone: true, userId: true, adminPrice: true, ereenArrivedAt: true, receiptId: true, user: { select: { name: true, phone: true } } },
      })
    : []
  const byCode = new Map(existing.map(s => [s.trackCode, s]))
  const seen = new Set<string>()
  const creates = action === 'ereen' || action === 'arrived'

  return rows.map((r): PlanRow => {
    const base = { id: null, image: r.image, trackCode: r.code, read: r.read, price: action === 'arrived' ? price : null, needPhone: false }
    if (!r.code) {
      return { ...base, phone: r.phone, owner: null, status: null, ok: false, warn: r.read ? `«${r.read}» трак код биш байна` : 'Трак код уншигдсангүй' }
    }
    if (seen.has(r.code)) return { ...base, phone: '', owner: null, status: null, ok: false, warn: 'Давхардсан — дээр байгаа' }
    seen.add(r.code)

    const ex = byCode.get(r.code)
    const ownerPhone = ex?.user?.phone || ex?.phone || null
    const owner = ex?.user ? `${ex.user.name} · ${ex.user.phone}` : ex?.phone || null
    const status = ex?.status ?? null
    const current = ex?.adminPrice != null ? Number(ex.adminPrice) : null
    const row = { ...base, id: ex?.id ?? null, owner, status, phone: creates && !ownerPhone ? r.phone : '' }
    if (!creates && !ex) return { ...row, ok: false, warn: 'Энэ каргод ийм ачаа олдсонгүй' }
    const st = status ? STATUS_MN[status] : ''

    switch (action) {
      case 'ereen':
      case 'arrived': {
        const ownerNote = ownerPhone && r.phone && r.phone !== ownerPhone ? `Шошгон дээр ${r.phone} — бүртгэлтэй эзэн хэвээр үлдэнэ` : null
        if (status === 'ARRIVED' || status === 'PICKED_UP') return { ...row, ok: false, warn: `Аль хэдийн ${st} — хөндөхгүй` }
        if (action === 'ereen') {
          if (status === 'EREEN_ARRIVED') return { ...row, ok: false, warn: 'Аль хэдийн Эрээнд байна' }
          return { ...row, ok: true, warn: ownerNote }
        }
        if (!ownerPhone && !r.phone) return { ...row, ok: false, needPhone: true, warn: 'Утас олдсонгүй — утсыг бичнэ үү' }
        return { ...row, ok: true, warn: ownerNote }
      }
      case 'handover':
        if (status !== 'ARRIVED') return { ...row, price: current, ok: false, warn: `${st} — зөвхөн Ирсэн ачааг олгоно` }
        return { ...row, price: current, ok: true, warn: current == null ? 'Үнэгүй байна' : null }
      case 'price':
        return { ...row, price: price ?? current, ok: true, warn: status === 'PICKED_UP' ? 'Олгосон ачаа — урамшууллын оноо зөрүүгээр засагдана' : null }
      case 'delete':
        if (status === 'REGISTERED') return { ...row, ok: true, warn: null }
        if (status === 'EREEN_ARRIVED') return { ...row, ok: true, warn: ex!.userId ? 'Хэрэглэгч бүртгүүлсэн тул «Бүртгүүлсэн» болж үлдэнэ' : null }
        return { ...row, ok: false, warn: status === 'ARRIVED' ? 'Ирсэн ачааг устгахгүй — «буцаа» гэж хэлнэ үү' : 'Олгосон ачааг устгахгүй' }
      case 'revert':
        if (status === 'ARRIVED') return { ...row, price: current, ok: true, warn: ex!.ereenArrivedAt ? '→ Эрээнд буцна (үнэ арилна)' : '→ Бүртгүүлсэн болно эсвэл устна (үнэ арилна)' }
        if (status === 'PICKED_UP') return { ...row, price: current, ok: true, warn: ex!.receiptId ? '→ Ирсэн болно, олголтын баримт цуцлагдана' : '→ Ирсэн болно' }
        return { ...row, ok: false, warn: `${st} — буцаах өмнөх төлөв алга` }
    }
  })
}
