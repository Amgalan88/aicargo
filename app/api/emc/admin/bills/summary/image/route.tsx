// EMC админ: нэгтгэл тайлан — PNG зураг. GET ?to=YYYY-MM-DD&debt=1 (зөвхөн үлдэгдэлтэй)&open=1,2|all (задаргаатай каргонууд)
// Дэлгэц дээр харагдаж буйтай ижил: шүүлтүүр, задалсан каргоны тооцоо бүр
import { ImageResponse } from 'next/og'
import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { emcAdmin } from '@/lib/emc'
import { ubToday } from '@/lib/emc-bill'
import { isUbDate } from '@/lib/emc-summary'
import { loadSummary, type SummaryBill, type SummaryRow } from '@/lib/emc-summary-data'

export const runtime = 'nodejs'

let fonts: Promise<[Buffer, Buffer]> | null = null
const loadFonts = () => (fonts ??= Promise.all([
  readFile(join(process.cwd(), 'assets/fonts/NotoSans-Regular.ttf')),
  readFile(join(process.cwd(), 'assets/fonts/NotoSans-Bold.ttf')),
]))

const C = { bg: '#ffffff', text: '#1b1b1b', muted: '#6b6b6b', line: '#e7e2da', accent: '#b5532a', soft: '#f6f2ec', green: '#2f7d4f', red: '#c0392b', amber: '#975a16' }
const mnt = (n: number) => `₮${Math.round(n).toLocaleString('en-US')}`
const dot = (d: string) => d.replace(/-/g, '.')
const md = (d: string) => d.slice(5).replace('-', '.')
const ubDay = (d: Date) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10)
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

// Хэмжээ (суурь нэгж, K дахин томруулж зурна)
const BW = 1240, PAD = 56, ROW = 46, FS = 20, BROW = 34, BFS = 17
const W = { n: 44, c: 84, v: 150, u: 160 }

function billLine(b: SummaryBill, k: (n: number) => number) {
  const qty = [b.volumeM3 && `${Number(b.volumeM3)} м³`, b.weightKg && `${Number(b.weightKg)} кг`].filter(Boolean).join(' · ')
  const what = cut([qty, b.note].filter(Boolean).join(' · ') || '—', 58)
  const st = b.paidAt ? `${b.paidBy === 'QPay' ? 'QPay' : 'Гараар'} ${md(ubDay(b.paidAt))}` : b.status === 'overdue' ? 'Хоцорсон' : 'Төлөөгүй'
  const color = b.paidAt ? C.green : b.status === 'overdue' ? C.red : C.amber
  return (
    <div key={b.id} style={{ display: 'flex', alignItems: 'center', height: k(BROW), paddingLeft: k(W.n + 8), paddingRight: k(8), fontSize: k(BFS), borderBottom: `${k(1)}px dashed ${C.line}` }}>
      <span style={{ display: 'flex', width: k(70), color: C.muted }}>{md(b.date)}</span>
      <span style={{ display: 'flex', flex: 1, color: C.muted }}>{what}</span>
      <span style={{ display: 'flex', width: k(W.v), justifyContent: 'flex-end', fontWeight: 700 }}>{mnt(b.amountMnt)}</span>
      <span style={{ display: 'flex', width: k(W.u), justifyContent: 'flex-end', fontWeight: 700, color }}>{st}</span>
    </div>
  )
}

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const sp = req.nextUrl.searchParams
  const q = sp.get('to'), to = isUbDate(q) ? q : ubToday()
  const debt = sp.get('debt') === '1'
  const openRaw = sp.get('open') ?? ''
  const open = new Set(openRaw.split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))
  const [{ totals: t, rows: all }, [regular, bold]] = await Promise.all([loadSummary(admin.cargoId, to), loadFonts()])
  const rows: SummaryRow[] = all.filter(r => !debt || r.unpaid > 0)
  const isOpen = (r: SummaryRow) => openRaw === 'all' || open.has(r.cargoId)
  const lines = rows.reduce((a, r) => a + (isOpen(r) ? r.bills.length : 0), 0)
  const opened = rows.filter(isOpen).length
  const foot = rows.reduce((a, r) => ({ count: a.count + r.count, total: a.total + r.total, paid: a.paid + r.paid, unpaid: a.unpaid + r.unpaid }), { count: 0, total: 0, paid: 0, unpaid: 0 })

  // Өндрийг агуулгаар нь бодно (урт задаргаа бол бага зэрэг жижгээр томруулна)
  const H = Math.ceil(48 + 96 + 22 + 118 + 26 + 38 + Math.max(rows.length, 1) * ROW + lines * BROW + opened * 10 + (rows.length > 1 ? ROW + 6 : 0) + 64 + 40)
  const K = H > 4200 ? 1.5 : 2
  const k = (n: number) => Math.round(n * K)
  const cell = (w: number, extra: object = {}) => ({ display: 'flex', width: k(w), justifyContent: 'flex-end', ...extra }) as const

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: C.bg, color: C.text, fontFamily: 'Noto Sans', padding: `${k(48)}px ${k(PAD)}px ${k(40)}px` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: `${k(3)}px solid ${C.accent}`, paddingBottom: k(14), marginBottom: k(22) }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: k(40), fontWeight: 700 }}>Тооцооны нэгтгэл</span>
            <span style={{ fontSize: k(19), color: C.muted, marginTop: k(2) }}>Эрээн дэх Монгол карго · {dot(to)}-ны өдрийг хүртэлх ачилт{debt ? ' · үлдэгдэлтэй каргонууд' : ''}</span>
          </div>
          <span style={{ fontSize: k(34), fontWeight: 700, color: C.accent }}>{md(to)} хүртэл</span>
        </div>
        <div style={{ display: 'flex', gap: k(14), marginBottom: k(26) }}>
          {([['Нийт тооцоо', mnt(t.total), `${t.count} тооцоо · ${t.cargos} карго`, C.text], ['Төлсөн', mnt(t.paid), `${t.count - t.unpaidCount} тооцоо`, C.green], ['Үлдэгдэл', mnt(t.unpaid), `${t.unpaidCount} тооцоо · ${t.debtors} карго${t.overdue ? ` · хоцорсон ${mnt(t.overdue)}` : ''}`, C.accent]] as const).map(([l, v, s, color]) => (
            <div key={l} style={{ flex: 1, display: 'flex', flexDirection: 'column', background: C.soft, borderRadius: k(14), padding: `${k(12)}px ${k(18)}px` }}>
              <span style={{ fontSize: k(17), color: C.muted }}>{l}</span>
              <span style={{ fontSize: k(32), fontWeight: 700, color }}>{v}</span>
              <span style={{ fontSize: k(15), color: C.muted }}>{s}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', height: k(38), padding: `0 ${k(8)}px`, fontSize: k(16), color: C.muted, borderBottom: `${k(2)}px solid ${C.line}` }}>
          <span style={{ display: 'flex', width: k(W.n) }}>#</span>
          <span style={{ display: 'flex', flex: 1 }}>Карго</span>
          <span style={cell(W.c)}>Тооцоо</span>
          <span style={cell(W.v)}>Нийт</span>
          <span style={cell(W.v)}>Төлсөн</span>
          <span style={cell(W.u)}>Үлдэгдэл</span>
        </div>
        {!rows.length && <div style={{ display: 'flex', height: k(ROW), alignItems: 'center', padding: `0 ${k(8)}px`, fontSize: k(FS), color: C.muted }}>{debt ? 'Үлдэгдэлтэй карго алга' : 'Энэ өдрийг хүртэл тооцоо алга'}</div>}
        {rows.map((r, i) => (
          <div key={r.cargoId} style={{ display: 'flex', flexDirection: 'column', background: isOpen(r) ? C.soft : C.bg, paddingBottom: isOpen(r) ? k(10) : 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', height: k(ROW), padding: `0 ${k(8)}px`, fontSize: k(FS), borderBottom: isOpen(r) ? 'none' : `${k(1)}px solid ${C.line}` }}>
              <span style={{ display: 'flex', width: k(W.n), color: C.muted }}>{i + 1}</span>
              <span style={{ display: 'flex', flex: 1, alignItems: 'center', fontWeight: 700 }}>
                {cut(r.cargo.name, 40)}
                {r.cargo.group ? <span style={{ display: 'flex', marginLeft: k(10), fontSize: k(14), color: C.muted, background: C.soft, borderRadius: k(6), padding: `${k(1)}px ${k(7)}px` }}>{r.cargo.group}</span> : null}
              </span>
              <span style={cell(W.c, { color: C.muted })}>{r.count}</span>
              <span style={cell(W.v)}>{mnt(r.total)}</span>
              <span style={cell(W.v, { color: C.green })}>{r.paid ? mnt(r.paid) : '—'}</span>
              <span style={cell(W.u, { fontWeight: 700, color: !r.unpaid ? C.green : r.overdue ? C.red : C.accent })}>{r.unpaid ? mnt(r.unpaid) : 'Төлсөн'}</span>
            </div>
            {isOpen(r) ? r.bills.map(b => billLine(b, k)) : null}
          </div>
        ))}
        {rows.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', height: k(ROW), marginTop: k(6), padding: `0 ${k(8)}px`, fontSize: k(FS), fontWeight: 700, borderTop: `${k(2)}px solid ${C.line}` }}>
            <span style={{ display: 'flex', width: k(W.n) }} />
            <span style={{ display: 'flex', flex: 1 }}>Нийт · {rows.length} карго</span>
            <span style={cell(W.c)}>{foot.count}</span>
            <span style={cell(W.v)}>{mnt(foot.total)}</span>
            <span style={cell(W.v, { color: C.green })}>{mnt(foot.paid)}</span>
            <span style={cell(W.u, { color: C.accent })}>{mnt(foot.unpaid)}</span>
          </div>
        )}
        <span style={{ display: 'flex', marginTop: 'auto', paddingTop: k(16), fontSize: k(15), color: C.muted }}>
          Төлсөн, үлдэгдэл нь {dot(ubToday())}-ны байдлаар · AiCargo EMC
        </span>
      </div>
    ),
    {
      width: k(BW), height: k(H),
      fonts: [{ name: 'Noto Sans', data: regular, weight: 400, style: 'normal' }, { name: 'Noto Sans', data: bold, weight: 700, style: 'normal' }],
      headers: { 'Cache-Control': 'no-store', 'Content-Disposition': `inline; filename="emc-negtgel-${to}.png"` },
    },
  )
}
