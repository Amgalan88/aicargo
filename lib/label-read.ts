// Шошгоны нэг зурагнаас трак код, монгол утсыг AI-аар уншина (aicargo.mn, /erlian).
import { getAnthropic } from './anthropic'
import { readLabels, IMAGE_TYPES, type VisionImage } from './assistant-vision'
import { parseTrackCode } from './track-code'
import { parsePhone } from './phone'

const MAX_B64 = 1_500_000

export function validImage(img: unknown): VisionImage | null {
  const x = img as { mediaType?: unknown; data?: unknown } | null
  if (!x || !IMAGE_TYPES.includes(x.mediaType as VisionImage['mediaType']) || typeof x.data !== 'string' || x.data.length < 100 || x.data.length > MAX_B64) return null
  return { mediaType: x.mediaType as VisionImage['mediaType'], data: x.data }
}

export async function readLabelImage(img: VisionImage, tag: string): Promise<{ codes: string[]; phones: string[] } | { error: string; status: number }> {
  const client = getAnthropic()
  if (!client) return { error: 'Зураг унших боломж одоохондоо алга', status: 503 }
  try {
    const r = await readLabels(client, [img], '', [])
    console.log(JSON.stringify({ labelRead: tag, labels: r.labels.length, usd: Number(r.usd.toFixed(5)) }))
    return {
      codes: [...new Set(r.labels.map(l => parseTrackCode(l.trackCode)).filter((c): c is string => !!c))].slice(0, 6),
      phones: [...new Set(r.labels.map(l => parsePhone(l.phone)).filter((p): p is string => !!p))].slice(0, 4),
    }
  } catch (e) {
    console.error('[label-read]', tag, e)
    return { error: 'Зураг уншихад алдаа гарлаа. Дахин оролдоно уу.', status: 502 }
  }
}
