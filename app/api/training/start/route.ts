import { NextRequest, NextResponse } from 'next/server'
import { bylConfigured } from '@/lib/byl'
import { consumeVerification, normalizePhone } from '@/lib/phone-verification'
import { startTrainingSignup } from '@/lib/training'
import { sessionOpen, trainingSession } from '@/lib/training-info'

// POST { phone, verificationId, session } — утас баталгаажсан бол QPay нэхэмжлэх (эсвэл аль хэдийн төлсөн бол шууд)
export async function POST(req: NextRequest) {
  if (!bylConfigured()) return NextResponse.json({ error: 'Онлайн төлбөр түр ажиллахгүй байна' }, { status: 503 })
  const body = await req.json().catch(() => ({}))
  const session = trainingSession(String(body.session ?? ''))
  if (!session) return NextResponse.json({ error: 'Сургалтын цагаа сонгоно уу' }, { status: 400 })
  if (!sessionOpen(session)) return NextResponse.json({ error: `${session.timeLabel} цагийн бүртгэл хаагдсан` }, { status: 410 })
  const phone = normalizePhone(String(body.phone ?? ''))
  if (!/^\d{8}$/.test(phone)) return NextResponse.json({ error: 'Утасны дугаар 8 оронтой байна' }, { status: 400 })
  if (!(await consumeVerification(String(body.verificationId ?? ''), phone, 'training'))) {
    return NextResponse.json({ error: 'Утасны дугаараа баталгаажуулна уу' }, { status: 400 })
  }
  try {
    const r = await startTrainingSignup(phone, session.key)
    if ('full' in r) return NextResponse.json({ error: `${session.timeLabel} цагийн суудал дүүрсэн` }, { status: 409 })
    return NextResponse.json(r)
  } catch (e) {
    console.error('training start', e)
    return NextResponse.json({ error: 'Төлбөрийн нэхэмжлэх үүсгэж чадсангүй. Дахин оролдоно уу' }, { status: 502 })
  }
}
