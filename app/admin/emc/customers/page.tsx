'use client'
// EMC: УБ-ын харилцагч (байгууллага) — зөвхөн энд бүртгэсэн утас emc.aicargo.mn-д нэвтэрнэ
import { useEmcLive } from '@/app/emc/useLive'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

type Customer = { id: number; name: string; phone: string; email: string | null; active: boolean; createdAt: string }

export default function EmcCustomers() {
  const [list, setList] = useState<Customer[] | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => fetch('/api/emc/admin/customers').then(r => r.json()).then(j => setList(j.customers ?? [])).catch(() => setList([]))
  useEffect(() => { void load() }, [])
  // Нөгөө талын өөрчлөлт refresh-гүйгээр хэдэн секундэд харагдана
  useEmcLive('admin', () => { void load() })

  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true)
    const r = await fetch('/api/emc/admin/customers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, phone, email }) })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (r.ok) { toast.success('Харилцагч бүртгэгдлээ'); setName(''); setPhone(''); setEmail(''); void load() }
    else toast.error(j.error || 'Алдаа')
  }

  async function editEmail(c: Customer) {
    const v = window.prompt(`${c.name} — и-мэйл (хоосон бол арилгана):`, c.email ?? '')
    if (v == null) return
    const r = await fetch('/api/emc/admin/customers', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, email: v }) })
    if (r.ok) { toast.success('Хадгаллаа'); void load() } else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }

  return (
    <main className="container" style={{ maxWidth: 720, padding: '1.5rem 1rem 4rem' }}>
      <h1 className="section-title">Харилцагчид</h1>
      <p style={{ color: 'var(--muted)', marginTop: '-0.5rem' }}>
        Энд бүртгэсэн утсаар л <b>emc.aicargo.mn</b>-д нэвтэрнэ. Харилцагч анх «Анх удаа нэвтрэх» дарж утсаа баталгаажуулаад нууц үгээ үүсгэнэ. И-мэйлтэй бол мэдэгдэл апп мэдэгдэлтэй давхар и-мэйлээр очно.
      </p>
      <form onSubmit={add} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.5rem', alignItems: 'end', margin: '1rem 0' }}>
        <label>Нэр / байгууллага<input className="input" value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Утас<input className="input" inputMode="numeric" maxLength={8} value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, ''))} /></label>
        <label>И-мэйл (заавал биш)<input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.mn" /></label>
        <button className="btn" disabled={busy || !name.trim() || phone.length !== 8}>Нэмэх</button>
      </form>
      {list === null ? <p className="empty">Ачаалж байна…</p> : !list.length ? <p className="empty">Одоогоор харилцагч алга.</p> : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {list.map(c => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', padding: '0.7rem 1rem', borderBottom: '1px solid var(--border)' }}>
              <span><b>{c.name}</b> · {c.phone}<br /><button type="button" onClick={() => void editEmail(c)} style={{ all: 'unset', cursor: 'pointer', fontSize: '0.82rem', color: c.email ? 'var(--muted)' : 'var(--accent)' }}>{c.email ? `✉ ${c.email}` : '+ И-мэйл нэмэх'}</button></span>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: c.active ? 'var(--green)' : 'var(--muted)' }}>{c.active ? '✓ Нэвтэрсэн' : 'Хараахан нэвтрээгүй'}</span>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
