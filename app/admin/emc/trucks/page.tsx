'use client'
// EMC: машинууд — замд яваа (ачигдсан) машиныг УБ-д буусан болгоно
import { useEmcLive } from '@/app/emc/useLive'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { confirmAsync } from '@/app/components/ConfirmDialog'
import { EMC_STAGES, EMC_STAGE_LABEL, type EmcStage } from '@/lib/emc-slug'

type Truck = { id: number; name: string; status: string; stage: string | null; loadedAt: string; arrivedAt: string | null; nos: string[] }
const day = (s: string) => new Date(s).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function EmcTrucks() {
  const [trucks, setTrucks] = useState<Truck[] | null>(null)
  const load = () => fetch('/api/emc/admin/trucks').then(r => r.json()).then(j => setTrucks(j.trucks ?? [])).catch(() => setTrucks([]))
  useEffect(() => { void load() }, [])
  // Нөгөө талын өөрчлөлт refresh-гүйгээр хэдэн секундэд харагдана
  useEmcLive('admin', () => { void load() })

  async function arrive(t: Truck) {
    if (!await confirmAsync(`«${t.name}» машин УБ-д буусан уу?\n${t.nos.join(', ')} ачааны харилцагчдад мэдэгдэл явна.`)) return
    const r = await fetch(`/api/emc/admin/trucks/${t.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'arrive' }) })
    if (r.ok) { toast.success('УБ-д буусан · харилцагчдад мэдэгдэл явлаа'); void load() }
    else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }

  async function stage(t: Truck, st: EmcStage) {
    if (!await confirmAsync(`«${t.name}» → ${EMC_STAGE_LABEL[st]}?\n${t.nos.join(', ')} ачааны харилцагчдад мэдэгдэл явна.`)) return
    const r = await fetch(`/api/emc/admin/trucks/${t.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'stage', stage: st }) })
    if (r.ok) { toast.success(`${EMC_STAGE_LABEL[st]} · мэдэгдэл явлаа`); void load() }
    else toast.error((await r.json().catch(() => ({}))).error || 'Алдаа')
  }

  const onRoad = (trucks ?? []).filter(t => t.status === 'LOADED'), arrived = (trucks ?? []).filter(t => t.status === 'ARRIVED')
  return (
    <main className="container" style={{ maxWidth: 800, padding: '1.5rem 1rem 4rem' }}>
      <h1 className="section-title">Машин</h1>
      {trucks === null ? <p className="empty">Ачаалж байна…</p> : (
        <>
          <h2 style={{ fontSize: '1.05rem' }}>Замд яваа ({onRoad.length})</h2>
          {!onRoad.length ? <p className="empty">Алга</p> : onRoad.map(t => (
            <div key={t.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.6rem', flexWrap: 'wrap' }}>
              <div>
                <b>🚚 {t.name}</b> <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>· ачигдсан {day(t.loadedAt)}</span>
                <div style={{ fontSize: '0.88rem' }}>{t.nos.length} ачаа: {t.nos.join(', ')}</div>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {EMC_STAGES.map(st => (
                  <button key={st} type="button" className={t.stage === st ? 'btn btn-sm' : 'btn-ghost btn-sm'} disabled={t.stage === st} onClick={() => void stage(t, st)}>{EMC_STAGE_LABEL[st]}</button>
                ))}
                <button type="button" className="btn btn-sm" onClick={() => void arrive(t)}>УБ-д буусан</button>
              </div>
            </div>
          ))}
          <h2 style={{ fontSize: '1.05rem', marginTop: '1.5rem' }}>УБ-д буусан ({arrived.length})</h2>
          {!arrived.length ? <p className="empty">Алга</p> : arrived.map(t => (
            <div key={t.id} className="card" style={{ marginBottom: '0.6rem' }}>
              <b>🚚 {t.name}</b> <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>· буусан {t.arrivedAt ? day(t.arrivedAt) : ''}</span>
              <div style={{ fontSize: '0.88rem' }}>{t.nos.length} ачаа: {t.nos.join(', ')}</div>
            </div>
          ))}
        </>
      )}
    </main>
  )
}
