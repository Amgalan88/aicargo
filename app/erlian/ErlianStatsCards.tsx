'use client'
// TT сангийн нийт дүн — карт хэлбэрээр (super admin, УБ)
import type { ErlianStats } from '@/lib/erlian'

const mnt = (n: number) => `₮${n.toLocaleString('en-US')}`

export default function ErlianStatsCards({ s }: { s: ErlianStats }) {
  const cards: [string, { count: number; sum: number }, string?][] = [
    ['Нийт', s.total],
    ['УБ-д олгосон', s.handed, 'var(--green)'],
    ['Олгоогүй (хүлээгдэж буй)', s.open, 'var(--accent)'],
    ['Эрээнд эзэн олдсон', s.found],
  ]
  const src = Object.entries(s.bySource).sort()
  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.6rem' }}>
        {cards.map(([label, v, color]) => (
          <div key={label} className="card" style={{ padding: '0.8rem 1rem' }}>
            <small style={{ color: 'var(--muted)' }}>{label}</small>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: color ?? 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{mnt(v.sum)}</div>
            <small style={{ color: 'var(--muted)' }}>{v.count} ачаа</small>
          </div>
        ))}
      </div>
      {src.length > 0 && (
        <p style={{ fontSize: '0.85rem', color: 'var(--muted)', marginTop: '0.5rem' }}>
          Эх сурвалжаар: {src.map(([k, v]) => <span key={k} style={{ marginRight: '0.9rem' }}><b style={{ color: 'var(--text)' }}>{k}</b> {v.count} ачаа · {mnt(v.sum)}</span>)}
        </p>
      )}
    </div>
  )
}
