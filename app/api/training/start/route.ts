import { NextRequest, NextResponse } from 'next/server'
import { bylConfigured } from '@/lib/byl'
import { consumeVerification, normalizePhone } from '@/lib/phone-verification'
import { startTrainingSignup } from '@/lib/training'
import { trainingRegistrationOpen } from '@/lib/training-info'

// POST { phone, verificationId } — утас баталгаажсан бол QPay нэхэмжлэх (эсвэл аль хэдийн төлсөн бол шууд)
export async function POST(req: NextRequest) {
  if (!trainingRegistrationOpen()) return NextResponse.json({ error: 'Бүртгэл хаагдсан' }, { status: 410 })
  if (!bylConfigured()) return NextResponse.json({ error: 'Онлайн төлбөр түр ажиллахгүй байна' }, { status: 503 })
  const body = await req.json().catch(() => ({}))
  const phone = normalizePhone(String(body.phone ?? ''))
  if (!/^\d{8}$/.test(phone)) return NextResponse.json({ error: 'Утасны дугаар 8 оронтой байна' }, { status: 400 })
  if (!(await consumeVerification(String(body.verificationId ?? ''), phone, 'training'))) {
    return NextResponse.json({ error: 'Утасны дугаараа баталгаажуулна уу' }, { status: 400 })
  }
  try {
    return NextResponse.json(await startTrainingSignup(phone))
  } catch (e) {
    console.error('training start', e)
    return NextResponse.json({ error: 'Төлбөрийн нэхэмжлэх үүсгэж чадсангүй. Дахин оролдоно уу' }, { status: 502 })
  }
}
