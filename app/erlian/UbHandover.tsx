'use client'
// УБ-ын ажилтан: TT сангийн ачааг хэрэглэгчийн утас оруулж олгоно
import { useEffect, useState } from 'react'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import LogoutButton from './LogoutButton'
import ErlianStatsCards from './ErlianStatsCards'
import type { ErlianStats } from '@/lib/erlian'

type Parcel = { id: number; trackCode: string; imageUrl: string; priceMnt: number; source: string | null; createdAt: string; handedAt: string | null; handedPhone: string | null; handedBy: string | null; foundAt: string | null; foundBy: string | null }
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function UbHandover({ ubName }: { ubName: string | null }) {
  const [tab, setTab] = useState<'open' | 'handed' | 'found'>('open')
  const [q, setQ] = useState('')
  const [list, setList] = useState<Parcel[] | null>(null)
  const [phones, setPhones] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [stats, setStats] = useState<ErlianStats | null>(null)
  const loadStats = () => fetch('/api/erlian/stats').then(r => (r.ok ? r.json() : null)).then(setStats).catch(() => {})
  useEffect(() => { void loadStats() }, [])

  const load = (state = tab, query = q) => {
    setList(null)
    return fetch(`/api/erlian/parcel?state=${state}&q=${encodeURIComponent(query.trim())}`)
      .then(r => (r.status === 401 ? (location.reload(), { parcels: [] }) : r.json()))
      .then(j => setList(j.parcels ?? [])).catch(() => setList([]))
  }
  useEffect(() => { void load(tab) }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handover(p: Parcel) {
    const phone = (phones[p.id] ?? '').replace(/\D/g, '')
    if (phone.length !== 8) { setMsg('Утасны дугаар 8 оронтой байна'); return }
    if (!await confirmAsync(`${p.trackCode} ачааг ${phone} дугаарт олгох уу?\nҮнэ: ₮${p.priceMnt.toLocaleString('en-US')}`)) return
    setBusy(true); setMsg('')
    try {
      const r = await fetch('/api/erlian/handover', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, phone }) })
      const j = await r.json().catch(() => ({}))
      if (r.ok) { setMsg(`✓ ${p.trackCode} → ${phone} олгогдлоо`); setList(l => l?.filter(x => x.id !== p.id) ?? null); void loadStats() }
      else setMsg(j.error || 'Алдаа')
    } catch { setMsg('Холболтын алдаа') } finally { setBusy(false) }
  }

  return (
    <main className="container" style={{ maxWidth: 640, padding: '1.5rem 1rem 4rem' }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
        <h1 className="section-title" style={{ margin: 0 }}>УБ · TT ачаа олгох</h1>
        <LogoutButton api="/api/erlian/login" label="Гарах" ask="Гарах уу?" />
      </div>
      {ubName && <p style={{ color: 'var(--muted)', marginTop: '-0.5rem' }}>Ажилтан: <b>{ubName}</b></p>}
      {stats && <div style={{ marginTop: '0.75rem' }}><ErlianStatsCards s={stats} /></div>}

      <div style={{ display: 'flex', gap: '0.5rem', margin: '0.75rem 0' }}>
        {(['open', 'handed', 'found'] as const).map(t => (
          <button key={t} type="button" className={tab === t ? 'btn' : 'btn-ghost'} onClick={() => setTab(t)} style={{ flex: 1 }}>
            {t === 'open' ? 'Олгох' : t === 'handed' ? 'Олгосон' : 'Эзэн олдсон'}
          </button>
        ))}
      </div>
      <form onSubmit={e => { e.preventDefault(); void load() }} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <input className="input" placeholder="Трак кодоор хайх" value={q} onChange={e => setQ(e.target.value)} style={{ minWidth: 0 }} />
        <button className="btn-ghost" style={{ flexShrink: 0 }}>Хайх</button>
      </form>
      {msg && <p style={{ fontWeight: 700, color: msg.startsWith('✓') ? 'var(--green)' : 'var(--danger)' }}>{msg}</p>}

      {list === null ? <p className="empty">Ачаалж байна…</p> : !list.length ? <p className="empty">Ачаа алга</p> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {list.map(p => (
            <div key={p.id} className="card" style={{ display: 'flex', gap: '0.75rem', padding: '0.6rem' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <a href={p.imageUrl} target="_blank" rel="noreferrer" style={{ flexShrink: 0 }}><img src={p.imageUrl} alt={p.trackCode} loading="lazy" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 6 }} /></a>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <b style={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>{p.trackCode}</b>
                <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{when(p.createdAt)}{p.source ? ` · ${p.source}` : ''} · <b style={{ color: 'var(--accent)' }}>₮{p.priceMnt.toLocaleString('en-US')}</b></span>
                {p.foundAt && !p.handedAt ? (
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--green)' }}>✓ Эрээнд эзэн олдсон · {when(p.foundAt)}{p.foundBy ? ` · ${p.foundBy}` : ''}</span>
                ) : p.handedAt ? (
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--green)' }}>✓ {p.handedPhone} · {when(p.handedAt)}{p.handedBy ? ` · ${p.handedBy}` : ''}</span>
                ) : (
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input className="input" inputMode="numeric" maxLength={8} placeholder="Утас" value={phones[p.id] ?? ''}
                      onChange={e => setPhones(s => ({ ...s, [p.id]: e.target.value.replace(/\D/g, '') }))} style={{ minWidth: 0 }} />
                    <button type="button" className="btn" disabled={busy || (phones[p.id] ?? '').length !== 8} onClick={() => void handover(p)} style={{ flexShrink: 0 }}>Олгох</button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
