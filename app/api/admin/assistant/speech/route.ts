// Админы туслахын дуу.
// POST multipart { audio } → { text }  — яриаг текст болгоно (том микрофон товч)
// POST json { text }        → audio/mpeg — хариуг уншина («Сонсох» товч)
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getVerifiedUserFromRequest, unauthorized, forbidden } from '@/lib/auth'
import { monthlyBudgetOk, recordSpend } from '@/lib/assistant-budget'
import { assistantLabsFor } from '@/lib/assistant-labs'
import { speakableText } from '@/lib/speech-text'
import { speechConfigured, transcribe, synthesize, STT_USD_PER_MIN, TTS_USD_PER_1K_CHARS } from '@/lib/speech'

export const maxDuration = 60

const MAX_AUDIO = 4_000_000 // ~60 сек
const MAX_TEXT = 800

export async function POST(req: NextRequest) {
  const admin = await getVerifiedUserFromRequest(req)
  if (!admin) return unauthorized()
  if (admin.role !== 'ADMIN' || !admin.cargoId) return forbidden()
  const cargoId = admin.cargoId

  const cargo = await prisma.cargo.findUnique({ where: { id: cargoId }, select: { assistantEnabled: true, slug: true } })
  if (!cargo?.assistantEnabled) return NextResponse.json({ error: 'Туслах унтраалттай байна' }, { status: 403 })
  if (!assistantLabsFor(cargo.slug)) return NextResponse.json({ error: 'Энэ боломж танай каргод хараахан нээгдээгүй байна' }, { status: 403 })
  if (!speechConfigured()) return NextResponse.json({ error: 'Дуу одоохондоо холбогдоогүй байна' }, { status: 503 })
  if (!(await monthlyBudgetOk(cargoId))) return NextResponse.json({ error: 'Энэ сарын AI-ийн эрх дууслаа' }, { status: 429 })

  const type = req.headers.get('content-type') ?? ''
  try {
    if (type.startsWith('multipart/form-data')) {
      const form = await req.formData()
      const audio = form.get('audio')
      const seconds = Math.min(120, Math.max(1, Number(form.get('seconds')) || 10))
      if (!(audio instanceof File) || audio.size < 500) return NextResponse.json({ error: 'Дуу бичигдсэнгүй' }, { status: 400 })
      if (audio.size > MAX_AUDIO) return NextResponse.json({ error: 'Хэт урт байна — 1 минутаас богино ярина уу' }, { status: 400 })
      const text = await transcribe(audio)
      await recordSpend(cargoId, (seconds / 60) * STT_USD_PER_MIN)
      // «Сонсогдсонгүй» гарвал шалтгааныг Vercel логоос харна (төхөөрөмжийн бичлэгийн төрөл, хэмжээ)
      console.log(JSON.stringify({ assistant: 'stt', cargoId, type: audio.type, bytes: audio.size, seconds, chars: text.length }))
      return NextResponse.json({ text })
    }

    const body = await req.json().catch(() => ({}))
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, MAX_TEXT) : ''
    if (!text) return NextResponse.json({ error: 'Унших текст алга' }, { status: 400 })
    // Утас, мөнгө, трак кодыг монгол үгээр (дуу гаргагч тоог буруу уншдаг)
    const mp3 = await synthesize(speakableText(text))
    await recordSpend(cargoId, (text.length / 1000) * TTS_USD_PER_1K_CHARS)
    return new NextResponse(mp3, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[assistant-speech]', e)
    return NextResponse.json({ error: 'Дуу боловсруулахад алдаа гарлаа' }, { status: 502 })
  }
}
