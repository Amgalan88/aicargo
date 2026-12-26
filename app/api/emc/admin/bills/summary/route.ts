// EMC админ: GET ?to=YYYY-MM-DD — тэр өдрийг хүртэлх (ачилтын өдрөөр) тооцоо каргоор нэгтгэж, задаргаатай
import { NextRequest, NextResponse } from 'next/server'
import { emcAdmin } from '@/lib/emc'
import { ubToday } from '@/lib/emc-bill'
import { isUbDate } from '@/lib/emc-summary'
import { loadSummary } from '@/lib/emc-summary-data'

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const q = req.nextUrl.searchParams.get('to')
  return NextResponse.json(await loadSummary(admin.cargoId, isUbDate(q) ? q : ubToday()))
}
