// Админы туслахын дуу: яриаг текст болгох (STT), хариуг уншиж өгөх (TTS) — ElevenLabs (туршилтын үе).
// STT: Scribe v3 (монгол «mon»). TTS: Eleven v4 (монгол дэмждэг; Flash, Multilingual v2 монгол хэлгүй).
// Хоолой: ELEVENLABS_VOICE_ID (анхдагч — clone хийсэн эрэгтэй «test»). Нийлүүлэгч солих бол зөвхөн энэ файл.

const API = 'https://api.elevenlabs.io/v1'
const STT_MODEL = 'scribe_v3'
// eleven_v4: туршилтаар v3-аас 3 дахин хурдан (2.3с vs 6.9с), монгол дуудлага нь тод
const TTS_MODEL = process.env.ELEVENLABS_TTS_MODEL?.trim() || 'eleven_v4'
const VOICE_ID = process.env.ELEVENLABS_VOICE_ID?.trim() || 'PxLO9b4y0SB2JeiAQ0IJ' // «test» (эр, монгол) — дүр эрэгтэй

// Зардлын хязгаарт тооцох ойролцоо үнэ: Scribe $0.20/цаг, Eleven v3 ~$0.10 / 1000 тэмдэгт
export const STT_USD_PER_MIN = 0.2 / 60
export const TTS_USD_PER_1K_CHARS = 0.1

const key = () => process.env.ELEVENLABS_API_KEY?.trim() ?? ''
export function speechConfigured(): boolean {
  return !!key()
}

async function fail(res: Response, what: string): Promise<never> {
  const body = await res.text().catch(() => '')
  throw new Error(`ElevenLabs ${what} ${res.status}: ${body.slice(0, 200)}`)
}

export async function transcribe(file: File): Promise<string> {
  const form = new FormData()
  form.append('model_id', STT_MODEL)
  form.append('language_code', 'mon')
  form.append('tag_audio_events', 'false')
  form.append('file', file)
  const res = await fetch(`${API}/speech-to-text`, {
    method: 'POST', headers: { 'xi-api-key': key() }, body: form,
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) await fail(res, 'stt')
  const data = (await res.json()) as { text?: string }
  return (data.text ?? '').trim()
}

export async function synthesize(text: string): Promise<ArrayBuffer> {
  const res = await fetch(`${API}/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    // language_code: 'mn'-ийг eleven_v3 хүлээж авдаггүй (400) — хэлийг текстээс өөрөө танина
    body: JSON.stringify({ text, model_id: TTS_MODEL }),
    signal: AbortSignal.timeout(45_000),
  })
  if (!res.ok) await fail(res, 'tts')
  return res.arrayBuffer()
}
