'use client'
// Super admin: aicargo.mn/erlian — нэвтрэх код, TT каргоны нэр/утас; TT санд хадгалсан эзэнгүй ачаа
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import ErlianStatsCards from '@/app/erlian/ErlianStatsCards'
import type { ErlianStats } from '@/lib/erlian'

type Parcel = { id: number; trackCode: string; phone: string | null; imageUrl: string; priceMnt: number; source: string | null; createdAt: string; handedAt: string | null; handedPhone: string | null; handedBy: string | null; foundAt: string | null; foundBy: string | null }
type Log = { id: number; actor: string; action: string; trackCode: string; detail: string | null; createdAt: string }
type Filter = 'all' | 'open' | 'handed' | 'found'
const FILTERS: [Filter, string][] = [['all', 'Бүгд'], ['open', 'Олгоогүй'], ['handed', 'УБ-д олгосон'], ['found', 'Эрээнд эзэн олдсон']]
const matches = (p: { handedAt: string | null; foundAt: string | null }, f: Filter) =>
  f === 'all' || (f === 'handed' ? !!p.handedAt : f === 'found' ? !p.handedAt && !!p.foundAt : !p.handedAt && !p.foundAt)
const ACTION: Record<string, string> ={ save: 'TT санд хадгалсан', found: 'Эзэн олдсон', handover: 'УБ-д олгосон', delete: 'Устгасан' }
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function ErlianAdmin() {
  const [code, setCode] = useState('')
  const [code2, setCode2] = useState('')
  const [ttName, setTtName] = useState('')
  const [ttPhone, setTtPhone] = useState('')
  const [ubName, setUbName] = useState('')
  const [ubCode, setUbCode] = useState('')
  const [viewCode, setViewCode] = useState('')
  const [logs, setLogs] = useState<Log[]>([])
  const [stats, setStats] = useState<ErlianStats | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [parcels, setParcels] = useState<Parcel[] | null>(null)
  const [saving, setSaving] = useState(false)

  const load = () => fetch('/api/super/erlian').then(r => r.json()).then(d => {
    setCode(d.code ?? ''); setCode2(d.code2 ?? ''); setTtName(d.ttName ?? ''); setTtPhone(d.ttPhone ?? ''); setUbName(d.ubName ?? ''); setUbCode(d.ubCode ?? ''); setViewCode(d.viewCode ?? ''); setLogs(d.logs ?? []); setStats(d.stats ?? null); setParcels(d.parcels ?? [])
  }).catch(() => {})
  useEffect(() => { void load() }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const r = await fetch('/api/super/erlian', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code2, ttName, ttPhone, ubName, ubCode, viewCode }) })
    const j = await r.json().catch(() => ({}))
    setSaving(false)
    if (r.ok) toast.success('Хадгаллаа'); else toast.error(j.error || 'Алдаа')
  }

  async function remove(p: Parcel) {
    if (!await confirmAsync(`${p.trackCode}-г TT сангаас устгах уу?`)) return
    await fetch(`/api/super/erlian?id=${p.id}`, { method: 'DELETE' })
    void load()
  }

  const shown = (parcels ?? []).filter(p => matches(p, filter))

  return (
    <div>
      <h1 className="section-title">Эрээн · TT карго</h1>
      {stats && <ErlianStatsCards s={stats} />}
      <p style={{ color: 'var(--muted)', marginBottom: '1rem' }}>
        Эрээний ажилтан <b>aicargo.mn/erlian</b> хаягаар Эрээний кодоор, УБ-ын ажилтан УБ-ын кодоор нэвтэрнэ. Код солибол өмнө нэвтэрсэн бүх төхөөрөмж гарна.
        Аль ч каргод олдоогүй ачаа TT санд хадгалагдаж, группт багтдаг каргоны хэрэглэгчид «Эзэнгүй ачаа»-аас бүтэн кодоор хайхад доорх нэр, утастай гарна.
      </p>
      <form onSubmit={save} className="card" style={{ display: 'grid', gap: '0.6rem', maxWidth: 480, marginBottom: '1.5rem' }}>
        <b>Эрээний ажилтнууд (хайх, TT санд хадгалах)</b>
        <label>Эрээн 9-24 агуулахын код (хоосон бол хаалттай)<input className="input" value={code} onChange={e => setCode(e.target.value)} /></label>
        <label>Эрээн 5-24 агуулахын код (хоосон бол хаалттай)<input className="input" value={code2} onChange={e => setCode2(e.target.value)} /></label>
        <hr style={{ border: 0, borderTop: "1px solid var(--border)", margin: "0.3rem 0" }} />
        <label>TT каргоны нэр<input className="input" value={ttName} onChange={e => setTtName(e.target.value)} placeholder="TT карго · Тайван төв" /></label>
        <label>TT каргоны утас<input className="input" value={ttPhone} onChange={e => setTtPhone(e.target.value)} placeholder="99112233" /></label>
        <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '0.3rem 0' }} />
        <b>УБ-ын ажилтан (TT ачаа олгоно)</b>
        <label>Ажилтны нэр<input className="input" value={ubName} onChange={e => setUbName(e.target.value)} placeholder="Бат" /></label>
        <label>УБ-ын нэвтрэх код (хоосон бол хаалттай)<input className="input" value={ubCode} onChange={e => setUbCode(e.target.value)} /></label>
        <hr style={{ border: 0, borderTop: "1px solid var(--border)", margin: "0.3rem 0" }} />
        <b>Бүртгэлгүй каргонууд (зөвхөн харна)</b>
        <label>aicargo.mn/nameless харах код (хоосон бол хаалттай)<input className="input" value={viewCode} onChange={e => setViewCode(e.target.value)} /></label>
        <button className="btn" disabled={saving}>{saving ? '…' : 'Хадгалах'}</button>
      </form>

      <h2 style={{ fontSize: '1.1rem', marginBottom: '0.6rem' }}>TT санд хадгалсан ачаа ({parcels?.length ?? 0})</h2>
      {/* Шүүлтүүр: бүгд / олгоогүй / УБ-д олгосон / Эрээнд эзэн олдсон */}
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" className={filter === k ? 'btn btn-sm' : 'btn-ghost btn-sm'} onClick={() => setFilter(k)}>
            {label} ({(parcels ?? []).filter(p => matches(p, k)).length})
          </button>
        ))}
      </div>
      {parcels === null ? <p className="empty">Ачаалж байна…</p> : !shown.length ? <p className="empty">Одоогоор алга.</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
          {shown.map(p => (
            <div key={p.id} className="card" style={{ padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <a href={p.imageUrl} target="_blank" rel="noreferrer"><img src={p.imageUrl} alt="" style={{ width: '100%', height: 160, objectFit: 'cover', borderRadius: 6 }} /></a>
              <b style={{ fontFamily: 'monospace' }}>{p.trackCode}</b>
              {p.source && <span style={{ fontSize: '0.8rem' }}>Эх сурвалж: <b>{p.source}</b></span>}
              <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{when(p.createdAt)}{p.phone ? ` · ${p.phone}` : ''}</span>
              <span style={{ fontWeight: 700, color: 'var(--accent)' }}>₮{p.priceMnt.toLocaleString('en-US')}</span>
              {p.foundAt && <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--green)' }}>✓ Эзэн олдсон {when(p.foundAt)}{p.foundBy ? ` · ${p.foundBy}` : ''}</span>}
              {p.handedAt && <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--green)' }}>✓ Олгосон {when(p.handedAt)} · {p.handedPhone}{p.handedBy ? ` · ${p.handedBy}` : ''}</span>}
              <button type="button" className="btn-ghost btn-sm" onClick={() => void remove(p)}>Устгах</button>
            </div>
          ))}
        </div>
      )}

      <h2 style={{ fontSize: '1.1rem', margin: '1.75rem 0 0.6rem' }}>Аудит лог ({logs.length})</h2>
      {!logs.length ? <p className="empty">Одоогоор алга.</p> : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {logs.map(l => (
            <div key={l.id} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'baseline', padding: '0.55rem 1rem', borderBottom: '1px solid var(--border)', fontSize: '0.86rem' }}>
              <span style={{ color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{when(l.createdAt)}</span>
              <b>{l.actor}</b>
              <span>{ACTION[l.action] ?? l.action}</span>
              <span style={{ fontFamily: 'monospace' }}>{l.trackCode}</span>
              {l.detail && <span style={{ color: 'var(--muted)' }}>{l.detail}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
