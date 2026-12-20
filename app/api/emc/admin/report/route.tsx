// EMC админ: өдрийн ачилтын тооцооны тайлан — PNG зураг (Эрээний захиралд илгээхэд). GET ?date=YYYY-MM-DD&hide=1,2 (зурагт харуулахгүй каргонууд)
import { ImageResponse } from 'next/og'
import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { emcAdmin } from '@/lib/emc'
import { dayReport, type ReportRow } from '@/lib/emc-report'
import { ubToday } from '@/lib/emc-bill'

export const runtime = 'nodejs'

let fonts: Promise<[Buffer, Buffer]> | null = null
const loadFonts = () => (fonts ??= Promise.all([
  readFile(join(process.cwd(), 'assets/fonts/NotoSans-Regular.ttf')),
  readFile(join(process.cwd(), 'assets/fonts/NotoSans-Bold.ttf')),
]))

const C = { bg: '#ffffff', text: '#1b1b1b', muted: '#6b6b6b', line: '#e7e2da', accent: '#b5532a', soft: '#f6f2ec', missBg: '#fffaf6', missLine: '#d9b9a8' }
const mnt = (n: number) => `₮${Math.round(n).toLocaleString('en-US')}`
const m3f = (n: number) => (n ? String(Math.round(n * 1000) / 1000) : '—')
const kgf = (n: number) => (n ? `${Math.round(n * 100) / 100}` : '—')

// A4 босоо (150 dpi-ийн хэмжээгээр зохиож, K дахин томруулж зурна — хэвлэхэд ч, утсан дээр томруулахад ч тод)
const BW = 1240, BH = 1754, K = 2, PAD = 56, GAP = 36
const COLW = (BW - PAD * 2 - GAP) / 2

type T = { g: string; rows: ReportRow[] }
const sum = (rows: ReportRow[]) => rows.reduce((a, r) => ({ m3: a.m3 + r.m3, kg: a.kg + r.kg, amount: a.amount + r.amount }), { m3: 0, kg: 0, amount: 0 })

function Table({ t, row, fs, k }: { t: T; row: number; fs: number; k: (n: number) => number }) {
  const s = sum(t.rows), kgCol = s.kg > 0
  const num = (w: number) => ({ width: k(w), display: 'flex', justifyContent: 'flex-end' }) as const
  const W = { n: Math.round(fs * 1.7), m3: Math.round(fs * 4), kg: Math.round(fs * 3.4), amt: Math.round(fs * 6.1) }
  const line = (key: string | number, cells: [string, string, string, string, string], o: { bold?: boolean; top?: boolean; head?: boolean } = {}) => (
    <div key={key} style={{ display: 'flex', alignItems: 'center', minHeight: k(o.head ? row * 0.8 : row), padding: `${k(3)}px ${k(8)}px`, lineHeight: 1.15, fontSize: k(o.head ? fs * 0.8 : fs), color: o.head ? C.muted : C.text, fontWeight: o.bold ? 700 : 400, borderBottom: o.top ? 'none' : `${k(o.head ? 2 : 1)}px solid ${C.line}`, borderTop: o.top ? `${k(2)}px solid ${C.line}` : 'none' }}>
      <span style={{ display: 'flex', width: k(W.n), color: C.muted }}>{cells[0]}</span>
      <span style={{ display: 'flex', flex: 1, minWidth: 0, paddingRight: k(6) }}>{cells[1]}</span>
      <span style={num(W.m3)}>{cells[2]}</span>
      {kgCol ? <span style={num(W.kg)}>{cells[3]}</span> : null}
      <span style={{ ...num(W.amt), fontWeight: 700 }}>{cells[4]}</span>
    </div>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: k(COLW), marginBottom: k(22) }}>
      <div style={{ display: 'flex', alignItems: 'baseline', marginBottom: k(6) }}>
        <span style={{ fontSize: k(26), fontWeight: 700 }}>{t.g ? `${t.g} агуулах` : 'Бусад'}</span>
        <span style={{ fontSize: k(17), color: C.muted, marginLeft: k(10) }}>{t.rows.length} карго</span>
        <span style={{ fontSize: k(20), fontWeight: 700, color: C.accent, marginLeft: 'auto' }}>{mnt(s.amount)}</span>
      </div>
      {line('h', ['#', 'Карго', 'м³', 'кг', 'Дүн'], { head: true })}
      {t.rows.map((r, i) => line(i, [String(i + 1), r.bills > 1 ? `${r.cargo} (${r.bills})` : r.cargo, m3f(r.m3), kgf(r.kg), mnt(r.amount)]))}
      {line('s', ['', 'Дүн', m3f(s.m3), kgf(s.kg), mnt(s.amount)], { bold: true, top: true })}
    </div>
  )
}

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const d = req.nextUrl.searchParams.get('date')
  const date = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ubToday()
  const [rep, [regular, bold]] = await Promise.all([dayReport(admin.cargoId, date, new Set((req.nextUrl.searchParams.get('hide') ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))), loadFonts()])
  const groups = ['9-24', '5-24', ...new Set(rep.rows.map(r => r.group).filter(g => g !== '9-24' && g !== '5-24'))]
  const tables: T[] = groups.map(g => ({ g, rows: rep.rows.filter(r => r.group === g) })).filter(t => t.rows.length)
  const missGroups = groups.map(g => ({ g, xs: rep.missing.filter(m => m.group === g) })).filter(x => x.xs.length)
  const dot = date.replace(/-/g, '.')

  // Хоёр багана: 9-24 зүүн, 5-24 баруун, бусад нь богино талдаа
  const cols: T[][] = [[], []], len = (c: T[]) => c.reduce((a, t) => a + t.rows.length + 4, 0)
  for (const t of tables) (t.g === '9-24' ? cols[0] : t.g === '5-24' ? cols[1] : len(cols[0]) <= len(cols[1]) ? cols[0] : cols[1]).push(t)
  if (!cols[0].length && cols[1].length > 1) cols[0].push(cols[1].shift()!)
  // Нэг нүүрэнд багтаах: мөрийн өндөр, үсгийн хэмжээг хамгийн урт баганаас бодно
  const missChars = missGroups.reduce((a, x) => a + x.xs.map(m => m.name).join(' · ').length, 0)
  const missH = rep.missing.length ? 70 + missGroups.length * 30 + Math.ceil(missChars / 105) * 27 : 0
  const avail = BH - PAD - 40 - 250 - missH - 50
  const units = Math.max(len(cols[0]), len(cols[1]), 1)
  const row = Math.max(24, Math.min(56, Math.floor(avail / units)))
  const fs = Math.round(Math.min(22, Math.max(13, row * 0.42)))
  const H = Math.max(BH, Math.ceil(PAD + 40 + 250 + missH + 50 + units * row))
  const k = (n: number) => Math.round(n * K)

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: C.bg, color: C.text, fontFamily: 'Noto Sans', padding: `${k(48)}px ${k(PAD)}px ${k(40)}px` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: `${k(3)}px solid ${C.accent}`, paddingBottom: k(14), marginBottom: k(20) }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: k(40), fontWeight: 700 }}>Ачилтын тооцоо</span>
            <span style={{ fontSize: k(19), color: C.muted, marginTop: k(2) }}>Эрээн дэх Монгол карго · 9-24, 5-24 агуулахын каргонууд</span>
          </div>
          <span style={{ fontSize: k(34), fontWeight: 700, color: C.accent }}>{dot}</span>
        </div>
        <div style={{ display: 'flex', gap: k(14), marginBottom: k(24) }}>
          {[['Карго', String(rep.totals.cargos)], ['Нийт эзлэхүүн', rep.totals.m3 ? `${m3f(rep.totals.m3)} м³` : '—'], ['Жингээр', rep.totals.kg ? `${kgf(rep.totals.kg)} кг` : '—'], ['Нийт дүн', mnt(rep.totals.amount)]].map(([l, v], i) => (
            <div key={l} style={{ flex: 1, display: 'flex', flexDirection: 'column', background: C.soft, borderRadius: k(14), padding: `${k(12)}px ${k(18)}px` }}>
              <span style={{ fontSize: k(17), color: C.muted }}>{l}</span>
              <span style={{ fontSize: k(30), fontWeight: 700, color: i === 3 ? C.accent : C.text }}>{v}</span>
            </div>
          ))}
        </div>
        {rep.rows.length ? (
          <div style={{ display: 'flex', gap: k(GAP), alignItems: 'flex-start' }}>
            {cols.filter(c => c.length).map((c, i) => <div key={i} style={{ display: 'flex', flexDirection: 'column' }}>{c.map(t => <Table key={t.g} t={t} row={row} fs={fs} k={k} />)}</div>)}
          </div>
        ) : <div style={{ display: 'flex', fontSize: k(24), color: C.muted, marginBottom: k(26) }}>Энэ өдөр тооцоо оруулаагүй байна.</div>}
        {rep.missing.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', border: `${k(2)}px dashed ${C.missLine}`, borderRadius: k(14), padding: `${k(12)}px ${k(18)}px`, background: C.missBg, marginTop: k(4) }}>
            <span style={{ fontSize: k(21), fontWeight: 700, color: C.accent }}>Тооцоо гараагүй каргонууд · {rep.missing.length}</span>
            {missGroups.map(x => (
              <div key={x.g} style={{ display: 'flex', marginTop: k(6), fontSize: k(17), lineHeight: 1.5 }}>
                <span style={{ display: 'flex', fontWeight: 700, width: k(110), flexShrink: 0 }}>{x.g ? `${x.g} · ${x.xs.length}` : `Бусад · ${x.xs.length}`}</span>
                <span style={{ display: 'flex', flex: 1 }}>{x.xs.map(m => m.name).join(' · ')}</span>
              </div>
            ))}
          </div>
        )}
        <span style={{ display: 'flex', marginTop: 'auto', paddingTop: k(16), fontSize: k(15), color: C.muted }}>
          Тооцоо гарснаас хойш 24 цагийн дотор төлнө · Төлөгдсөн: {mnt(rep.totals.paid)} · AiCargo EMC{rep.closed ? ' · Өдрийн тооцоо дууссан' : ''}
        </span>
      </div>
    ),
    {
      width: k(BW), height: k(H),
      fonts: [{ name: 'Noto Sans', data: regular, weight: 400, style: 'normal' }, { name: 'Noto Sans', data: bold, weight: 700, style: 'normal' }],
      headers: { 'Cache-Control': 'no-store', 'Content-Disposition': `inline; filename="emc-tootsoo-${date}.png"` },
    },
  )
}
