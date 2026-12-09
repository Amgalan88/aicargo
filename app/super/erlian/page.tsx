'use client'
// Super admin: aicargo.mn/erlian — нэвтрэх код, TT каргоны нэр/утас; TT санд хадгалсан эзэнгүй ачаа
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { confirmAsync } from '@/app/components/ConfirmDialog'

type Parcel = { id: number; trackCode: string; phone: string | null; imageUrl: string; priceMnt: number; source: string | null; createdAt: string; handedAt: string | null; handedPhone: string | null; handedBy: string | null }
const when = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function ErlianAdmin() {
  const [code, setCode] = useState('')
  const [code2, setCode2] = useState('')
  const [ttName, setTtName] = useState('')
  const [ttPhone, setTtPhone] = useState('')
  const [ubName, setUbName] = useState('')
  const [ubCode, setUbCode] = useState('')
  const [parcels, setParcels] = useState<Parcel[] | null>(null)
  const [saving, setSaving] = useState(false)

  const load = () => fetch('/api/super/erlian').then(r => r.json()).then(d => {
    setCode(d.code ?? ''); setCode2(d.code2 ?? ''); setTtName(d.ttName ?? ''); setTtPhone(d.ttPhone ?? ''); setUbName(d.ubName ?? ''); setUbCode(d.ubCode ?? ''); setParcels(d.parcels ?? [])
  }).catch(() => {})
  useEffect(() => { void load() }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const r = await fetch('/api/super/erlian', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code2, ttName, ttPhone, ubName, ubCode }) })
    const j = await r.json().catch(() => ({}))
    setSaving(false)
    if (r.ok) toast.success('Хадгаллаа'); else toast.error(j.error || 'Алдаа')
  }

  async function remove(p: Parcel) {
    if (!await confirmAsync(`${p.trackCode}-г TT сангаас устгах уу?`)) return
    await fetch(`/api/super/erlian?id=${p.id}`, { method: 'DELETE' })
    void load()
  }

  return (
    <div>
      <h1 className="section-title">Эрээн · TT карго</h1>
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
        <button className="btn" disabled={saving}>{saving ? '…' : 'Хадгалах'}</button>
      </form>

      <h2 style={{ fontSize: '1.1rem', marginBottom: '0.6rem' }}>TT санд хадгалсан ачаа ({parcels?.length ?? 0})</h2>
      {parcels === null ? <p className="empty">Ачаалж байна…</p> : !parcels.length ? <p className="empty">Одоогоор алга.</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
          {parcels.map(p => (
            <div key={p.id} className="card" style={{ padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <a href={p.imageUrl} target="_blank" rel="noreferrer"><img src={p.imageUrl} alt="" style={{ width: '100%', height: 160, objectFit: 'cover', borderRadius: 6 }} /></a>
              <b style={{ fontFamily: 'monospace' }}>{p.trackCode}</b>
              {p.source && <span style={{ fontSize: '0.8rem' }}>Эх сурвалж: <b>{p.source}</b></span>}
              <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{when(p.createdAt)}{p.phone ? ` · ${p.phone}` : ''}</span>
              <span style={{ fontWeight: 700, color: 'var(--accent)' }}>₮{p.priceMnt.toLocaleString('en-US')}</span>
              {p.handedAt && <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--green)' }}>✓ Олгосон {when(p.handedAt)} · {p.handedPhone}{p.handedBy ? ` · ${p.handedBy}` : ''}</span>}
              <button type="button" className="btn-ghost btn-sm" onClick={() => void remove(p)}>Устгах</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
