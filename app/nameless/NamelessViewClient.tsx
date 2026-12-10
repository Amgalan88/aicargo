'use client'
// Бүртгэлгүй каргонууд: Эрээний TT сангийн эзэнгүй ачааг зөвхөн харна (код super admin-аас)
import { useEffect, useRef, useState } from 'react'
import LogoutButton from '@/app/erlian/LogoutButton'

type Parcel = { id: number; trackCode: string; imageUrl: string; priceMnt: number; source: string | null; createdAt: string }
type Data = { ttName: string; ttPhone: string; parcels: Parcel[] }
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function NamelessViewClient() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [data, setData] = useState<Data | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = (query: string) => fetch(`/api/nameless-view?q=${encodeURIComponent(query)}`)
    .then(async r => { if (r.status === 401) { setAuthed(false); return } const j = await r.json(); setData(j); setAuthed(true) })
    .catch(() => setAuthed(false))
  useEffect(() => { void load('') }, [])

  // Бичих зуур хайна
  function onQ(v: string) {
    setQ(v)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void load(v.trim()), 300)
  }

  async function login(e: React.FormEvent) {
    e.preventDefault(); setError('')
    const r = await fetch('/api/nameless-view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
    const j = await r.json().catch(() => ({}))
    if (r.ok) void load('')
    else setError(j.error || 'Алдаа')
  }

  if (authed === null) return <main className="container" style={{ padding: '2rem 1rem' }}>…</main>
  if (!authed) return (
    <main className="container" style={{ maxWidth: 420, padding: '3rem 1rem' }}>
      <h1 className="section-title">Эрээн нэр дугааргүй ачаа</h1>
      <form onSubmit={login} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <label style={{ fontSize: '0.9rem' }}>Нэвтрэх код</label>
        <input className="input" type="password" inputMode="numeric" autoFocus value={code} onChange={e => setCode(e.target.value)} />
        <button className="btn" disabled={!code}>Нэвтрэх</button>
        {error && <p className="msg-error">{error}</p>}
      </form>
    </main>
  )

  return (
    <main className="container" style={{ maxWidth: 1000, padding: '1.5rem 1rem 3rem' }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
        <h1 className="section-title" style={{ margin: 0 }}>Эрээн нэр дугааргүй ачаа</h1>
        <LogoutButton api="/api/nameless-view" label="Гарах" ask="Гарах уу?" />
      </div>
      <p style={{ color: 'var(--muted)', marginBottom: '1rem' }}>
        Эрээнд аль ч каргод олдоогүй тул <b>{data?.ttName || 'TT карго'}</b> руу илгээсэн ачаа{data?.ttPhone ? <> · утас <a href={`tel:${data.ttPhone}`} style={{ fontWeight: 700 }}>{data.ttPhone}</a></> : null}. Танай хэрэглэгчийн ачаа байвал TT каргоноос авна.
      </p>
      <input className="input" placeholder="Трак кодоор хайх (бичих зуур хайна)" value={q} onChange={e => onQ(e.target.value)} style={{ maxWidth: 420, marginBottom: '1rem' }} />
      {!data ? <p className="empty">Ачаалж байна…</p> : !data.parcels.length ? <p className="empty">Ачаа олдсонгүй</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
          {data.parcels.map(p => (
            <div key={p.id} className="card" style={{ padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <a href={p.imageUrl} target="_blank" rel="noreferrer"><img src={p.imageUrl} alt={p.trackCode} loading="lazy" style={{ width: '100%', height: 170, objectFit: 'cover', borderRadius: 6 }} /></a>
              <b style={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>{p.trackCode}</b>
              <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{when(p.createdAt)}{p.source ? ` · ${p.source}` : ''}</span>
              <span style={{ fontWeight: 700, color: 'var(--accent)' }}>₮{p.priceMnt.toLocaleString('en-US')}</span>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
