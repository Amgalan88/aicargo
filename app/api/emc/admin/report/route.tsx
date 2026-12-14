// EMC админ: өдрийн ачилтын тооцооны тайлан — PNG зураг (Эрээний захиралд илгээхэд). GET ?date=YYYY-MM-DD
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
const W = 1080, ROW = 50

function Table({ g, rows }: { g: string; rows: ReportRow[] }) {
  const s = rows.reduce((a, r) => ({ m3: a.m3 + r.m3, kg: a.kg + r.kg, amount: a.amount + r.amount }), { m3: 0, kg: 0, amount: 0 })
  const cell = { display: 'flex', fontSize: 19 } as const
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginBottom: 26 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', marginBottom: 8 }}>
        <span style={{ fontSize: 25, fontWeight: 700 }}>{g} агуулах</span>
        <span style={{ fontSize: 18, color: C.muted, marginLeft: 10 }}>{rows.length} карго</span>
      </div>
      <div style={{ display: 'flex', color: C.muted, fontSize: 16, padding: '6px 10px', borderBottom: `2px solid ${C.line}` }}>
        <span style={{ width: 40 }}>#</span><span style={{ flex: 1 }}>Карго</span>
        <span style={{ width: 120, justifyContent: 'flex-end', display: 'flex' }}>м³</span>
        <span style={{ width: 100, justifyContent: 'flex-end', display: 'flex' }}>кг</span>
        <span style={{ width: 180, justifyContent: 'flex-end', display: 'flex' }}>Дүн</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', height: ROW, padding: '0 10px', borderBottom: `1px solid ${C.line}` }}>
          <span style={{ ...cell, width: 40, color: C.muted }}>{i + 1}</span>
          <span style={{ ...cell, flex: 1, alignItems: 'center' }}>
            {r.cargo}
            {r.bills > 1 ? <span style={{ fontSize: 14, color: C.muted, background: C.soft, borderRadius: 6, padding: '1px 7px', marginLeft: 8 }}>{r.bills} тооцоо</span> : null}
          </span>
          <span style={{ ...cell, width: 120, justifyContent: 'flex-end' }}>{m3f(r.m3)}</span>
          <span style={{ ...cell, width: 100, justifyContent: 'flex-end' }}>{kgf(r.kg)}</span>
          <span style={{ ...cell, width: 180, justifyContent: 'flex-end', fontWeight: 700 }}>{mnt(r.amount)}</span>
        </div>
      ))}
      <div style={{ display: 'flex', alignItems: 'center', height: ROW, padding: '0 10px', borderTop: `2px solid ${C.line}`, fontWeight: 700 }}>
        <span style={{ ...cell, width: 40 }} /><span style={{ ...cell, flex: 1 }}>Дүн</span>
        <span style={{ ...cell, width: 120, justifyContent: 'flex-end' }}>{m3f(s.m3)}</span>
        <span style={{ ...cell, width: 100, justifyContent: 'flex-end' }}>{kgf(s.kg)}</span>
        <span style={{ ...cell, width: 180, justifyContent: 'flex-end' }}>{mnt(s.amount)}</span>
      </div>
    </div>
  )
}

export async function GET(req: NextRequest) {
  const admin = await emcAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Эрхгүй' }, { status: 403 })
  const d = req.nextUrl.searchParams.get('date')
  const date = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ubToday()
  const [rep, [regular, bold]] = await Promise.all([dayReport(admin.cargoId, date), loadFonts()])
  const groups = ['9-24', '5-24', ...new Set(rep.rows.map(r => r.group).filter(g => g !== '9-24' && g !== '5-24'))]
  const tables = groups.map(g => ({ g, rows: rep.rows.filter(r => r.group === g) })).filter(t => t.rows.length)
  const missGroups = groups.map(g => ({ g, xs: rep.missing.filter(m => m.group === g) })).filter(x => x.xs.length)
  const dot = date.replace(/-/g, '.')
  // Өндрийг агуулгаас бодно (satori автоматаар сунгадаггүй)
  const missLines = missGroups.reduce((a, x) => a + 1 + Math.ceil(x.xs.map(m => m.name).join(' · ').length / 75), 0)
  const H = 330 + tables.reduce((a, t) => a + 150 + t.rows.length * ROW, 0) + (rep.missing.length ? 110 + missLines * 30 : 0) + (rep.rows.length ? 0 : 120) + 80

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: C.bg, color: C.text, fontFamily: 'Noto Sans', padding: '50px 60px 40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: `3px solid ${C.accent}`, paddingBottom: 16, marginBottom: 24 }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 38, fontWeight: 700 }}>Ачилтын тооцоо</span>
            <span style={{ fontSize: 20, color: C.muted, marginTop: 4 }}>Эрээн дэх Монгол карго · 9-24, 5-24 агуулахын каргонууд</span>
          </div>
          <span style={{ fontSize: 30, fontWeight: 700, color: C.accent }}>{dot}</span>
        </div>
        <div style={{ display: 'flex', gap: 14, marginBottom: 28 }}>
          {[['Карго', String(rep.totals.cargos)], ['Нийт эзлэхүүн', `${m3f(rep.totals.m3)} м³`], ['Жингээр', rep.totals.kg ? `${kgf(rep.totals.kg)} кг` : '—'], ['Нийт дүн', mnt(rep.totals.amount)]].map(([l, v], i) => (
            <div key={l} style={{ flex: 1, display: 'flex', flexDirection: 'column', background: C.soft, borderRadius: 14, padding: '14px 18px' }}>
              <span style={{ fontSize: 17, color: C.muted }}>{l}</span>
              <span style={{ fontSize: 29, fontWeight: 700, color: i === 3 ? C.accent : C.text }}>{v}</span>
            </div>
          ))}
        </div>
        {tables.map(t => <Table key={t.g} g={t.g} rows={t.rows} />)}
        {!rep.rows.length && <div style={{ display: 'flex', fontSize: 22, color: C.muted, marginBottom: 26 }}>Энэ өдөр тооцоо оруулаагүй байна.</div>}
        {rep.missing.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', border: `2px dashed ${C.missLine}`, borderRadius: 14, padding: '16px 20px', background: C.missBg }}>
            <span style={{ fontSize: 24, fontWeight: 700, color: C.accent, marginBottom: 4 }}>Тооцоо гараагүй каргонууд · {rep.missing.length}</span>
            {missGroups.map(x => (
              <div key={x.g} style={{ display: 'flex', flexDirection: 'column', marginTop: 8 }}>
                <span style={{ fontSize: 18, fontWeight: 700 }}>{x.g ? `${x.g} агуулах · ${x.xs.length}` : `Бусад · ${x.xs.length}`}</span>
                <span style={{ fontSize: 18, lineHeight: 1.6 }}>{x.xs.map(m => m.name).join(' · ')}</span>
              </div>
            ))}
          </div>
        )}
        <span style={{ display: 'flex', marginTop: 20, fontSize: 15, color: C.muted }}>
          Тооцоо гарснаас хойш 24 цагийн дотор төлнө · Төлөгдсөн: {mnt(rep.totals.paid)} · AiCargo EMC{rep.closed ? ' · Өдрийн тооцоо дууссан' : ''}
        </span>
      </div>
    ),
    {
      width: W, height: H,
      fonts: [{ name: 'Noto Sans', data: regular, weight: 400, style: 'normal' }, { name: 'Noto Sans', data: bold, weight: 700, style: 'normal' }],
      headers: { 'Cache-Control': 'no-store', 'Content-Disposition': `inline; filename="emc-tootsoo-${date}.png"` },
    },
  )
}
