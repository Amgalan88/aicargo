'use client'
// EMC: харилцагчийн хуудасны footer — Facebook, WeChat QR, төлбөрийн данс
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { compressImage } from '@/app/admin/assistant/media'

type Form = { facebookUrl: string; bankName: string; bankAccountHolder: string; bankAccountNumber: string; bankTransferNote: string; rateM3: string; rateTon: string }

export default function EmcSettings() {
  const [f, setF] = useState<Form | null>(null)
  const [qr, setQr] = useState<string>('')
  const [newQr, setNewQr] = useState<{ mediaType: string; data: string; url: string } | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/emc/admin/settings').then(r => r.json()).then(d => {
      setF({ facebookUrl: d.facebookUrl ?? '', bankName: d.bankName ?? '', bankAccountHolder: d.bankAccountHolder ?? '', bankAccountNumber: d.bankAccountNumber ?? '', bankTransferNote: d.bankTransferNote ?? '', rateM3: d.rateM3 ? String(d.rateM3) : '', rateTon: d.rateTon ? String(d.rateTon) : '' })
      setQr(d.wechatQrUrl ?? '')
    }).catch(() => {})
  }, [])

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(s => s && { ...s, [k]: e.target.value })

  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!f) return
    setBusy(true)
    const r = await fetch('/api/emc/admin/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...f, ...(newQr === null ? { wechatQr: null } : newQr ? { wechatQr: { mediaType: newQr.mediaType, data: newQr.data } } : {}) }),
    })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (r.ok) { toast.success('Хадгаллаа'); if (newQr) setQr(newQr.url); if (newQr === null) setQr(''); setNewQr(undefined) }
    else toast.error(j.error || 'Алдаа')
  }

  const shownQr = newQr === null ? '' : newQr?.url ?? qr
  return (
    <main className="container" style={{ maxWidth: 560, padding: '1.5rem 1rem 4rem' }}>
      <h1 className="section-title">Тохиргоо</h1>
      <p style={{ color: 'var(--muted)', marginTop: '-0.5rem' }}>Харилцагчийн хуудасны доод хэсэгт (footer) харагдана.</p>
      {!f ? <p className="empty">Ачаалж байна…</p> : (
        <form onSubmit={save} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          <label>Facebook хуудасны холбоос<input className="input" placeholder="https://facebook.com/…" value={f.facebookUrl} onChange={set('facebookUrl')} /></label>
          <div>
            <div style={{ marginBottom: '0.35rem' }}>WeChat QR код</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {shownQr ? <img src={shownQr} alt="WeChat QR" style={{ width: 110, height: 110, objectFit: 'contain', borderRadius: 8, background: '#fff', border: '1px solid var(--border)' }} />
                : <span style={{ width: 110, height: 110, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, border: '1px dashed var(--border)', color: 'var(--muted)', fontSize: '0.8rem' }}>QR алга</span>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <button type="button" className="btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>{shownQr ? 'Солих' : 'Зураг оруулах'}</button>
                {shownQr && <button type="button" className="btn-ghost btn-sm" onClick={() => setNewQr(null)}>Хасах</button>}
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={async e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) { const a = await compressImage(file); setNewQr(a) } }} />
          </div>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '0.2rem 0' }} />
          <b>Төлбөрийн данс</b>
          <label>Банк<input className="input" value={f.bankName} onChange={set('bankName')} placeholder="Хаан банк" /></label>
          <label>Данс эзэмшигч<input className="input" value={f.bankAccountHolder} onChange={set('bankAccountHolder')} /></label>
          <label>Дансны дугаар<input className="input" value={f.bankAccountNumber} onChange={set('bankAccountNumber')} /></label>
          <label>Гүйлгээний утга / тайлбар<textarea className="input" rows={2} value={f.bankTransferNote} onChange={set('bankTransferNote')} placeholder="Ачааны дугаар (#001) бичнэ үү" /></label>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '0.2rem 0' }} />
          <b>Каргонуудад ачилтын тооцоо — тариф</b>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <label>1 м³ (₮)<input className="input" inputMode="numeric" value={f.rateM3} onChange={set('rateM3')} placeholder="жш 30000" /></label>
            <label>1 тонн (₮)<input className="input" inputMode="numeric" value={f.rateTon} onChange={set('rateTon')} placeholder="жш 50000" /></label>
          </div>
          <button className="btn" disabled={busy}>{busy ? '…' : 'Хадгалах'}</button>
        </form>
      )}
    </main>
  )
}
