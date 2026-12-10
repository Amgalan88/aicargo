// УБ (TT карго): TT сангийн нийт дүн
import { NextRequest, NextResponse } from 'next/server'
import { erlianRole, erlianStats } from '@/lib/erlian'

export async function GET(req: NextRequest) {
  if ((await erlianRole(req)) !== 'ub') return NextResponse.json({ error: 'Код оруулна уу' }, { status: 401 })
  return NextResponse.json(await erlianStats())
}
