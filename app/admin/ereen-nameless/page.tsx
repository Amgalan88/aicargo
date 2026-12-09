'use client'
// Эрээн нэр дугааргүй: Эрээнд аль ч каргод олдоогүй тул TT санд хадгалсан ачаа (зураг, трак код, үнэ, огноо)
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Copy } from 'lucide-react'

type Parcel = { id: number; trackCode: string; phone: string | null; imageUrl: string; priceMnt: number; source: string | null; createdAt: string; handedAt: string | null; handedPhone: string | null }
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function EreenNameless() {
  const [q, setQ] = useState('')
  const [data, setData] = useState<{ ttName: string; ttPhone: string; parcels: Parcel[] } | null>(null)
  const [error, setError] = useState('')

  const load = (query: string) => fetch(`/api/admin/ereen-nameless?q=${encodeURIComponent(query)}`)
    .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setData(j) })
    .catch(e => setError(e.message || 'Алдаа'))
  useEffect(() => { void load('') }, [])

  return (
    <main className="container" style={{ maxWidth: 1000, padding: '1.5rem 1rem 3rem' }}>
      <h1 className="section-title">Эрээн нэр дугааргүй</h1>
      <p style={{ color: 'var(--muted)', marginBottom: '1rem' }}>
        Эрээнд аль ч каргод олдоогүй тул <b>{data?.ttName || 'TT карго'}</b> руу илгээсэн ачаа{data?.ttPhone ? <> · утас <b>{data.ttPhone}</b></> : null}.
        Танай хэрэглэгчийн ачаа байвал TT каргоноос авна.
      </p>
      <form onSubmit={e => { e.preventDefault(); void load(q.trim()) }} style={{ display: 'flex', gap: '0.5rem', maxWidth: 420, marginBottom: '1rem' }}>
        <input className="input" placeholder="Трак кодоор хайх" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn" style={{ flexShrink: 0 }}>Хайх</button>
      </form>
      {error && <p className="msg-error">{error}</p>}
      {data === null ? <p className="empty">Ачаалж байна…</p> : !data.parcels.length ? <p className="empty">Одоогоор алга.</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
          {data.parcels.map(p => (
            <div key={p.id} className="card" style={{ padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <a href={p.imageUrl} target="_blank" rel="noreferrer"><img src={p.imageUrl} alt={p.trackCode} loading="lazy" style={{ width: '100%', height: 170, objectFit: 'cover', borderRadius: 6 }} /></a>
              <button type="button" onClick={() => navigator.clipboard.writeText(p.trackCode).then(() => toast.success('Хуулагдлаа'))}
                style={{ all: 'unset', cursor: 'pointer', fontFamily: 'monospace', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                {p.trackCode} <Copy size={13} style={{ color: 'var(--muted)' }} />
              </button>
              <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{when(p.createdAt)}{p.source ? ` · ${p.source}` : ''}{p.phone ? ` · ${p.phone}` : ''}</span>
              <span style={{ fontWeight: 700, color: 'var(--accent)' }}>₮{p.priceMnt.toLocaleString('en-US')}</span>
              {p.handedAt && <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--green)' }}>✓ Олгосон {when(p.handedAt)} · {p.handedPhone}</span>}
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
