'use client'
// Зургаас уншсан ачааны жагсаалт: админ шалгаж, утас / үнийг засаад «Эрээнд оруулах» / «Ирсэн болгох» дарна.
import { X } from 'lucide-react'
import type { PlanRow, LabelAction } from '@/lib/assistant-vision'

export type EditRow = PlanRow & { phoneEdit: string; priceEdit: string; removed?: boolean }
export type Plan = { action: LabelAction; rows: EditRow[] }

const STATUS: Record<string, string> = { REGISTERED: 'Бүртгүүлсэн', EREEN_ARRIVED: 'Эрээнд', ARRIVED: 'Ирсэн', PICKED_UP: 'Олгосон' }
const PHONE = /^\d{8}$/
const PRICE = /^\d{1,9}$/

export function toPlan(action: LabelAction, rows: PlanRow[]): Plan {
  return { action, rows: rows.map(r => ({ ...r, phoneEdit: r.phone, priceEdit: r.price != null ? String(r.price) : '' })) }
}

export function rowReady(r: EditRow, action: LabelAction): boolean {
  if (r.removed || !r.trackCode) return false
  if (!r.ok && !r.needPhone) return false
  const p = r.phoneEdit.trim()
  if (p && !PHONE.test(p)) return false
  if (action === 'arrived' && !r.owner && !p) return false
  const price = r.priceEdit.replace(/[\s,₮]/g, '')
  if (action === 'arrived' && price && !PRICE.test(price)) return false
  return true
}

export const rowPrice = (r: EditRow) => {
  const p = r.priceEdit.replace(/[\s,₮]/g, '')
  return p && PRICE.test(p) ? Number(p) : undefined
}

export default function PlanCard({ plan, busy, onChange, onConfirm, onCancel }: {
  plan: Plan; busy: boolean
  onChange: (rows: EditRow[]) => void
  onConfirm: () => void
  onCancel: () => void
}) {
  const ready = plan.rows.filter(r => rowReady(r, plan.action)).length
  const set = (i: number, patch: Partial<EditRow>) => onChange(plan.rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  const label = plan.action === 'ereen' ? 'Эрээнд оруулах' : 'Ирсэн болгох'

  return (
    <>
      <ul className="asst-plan">
        {plan.rows.map((r, i) => {
          if (r.removed) return null
          const ok = rowReady(r, plan.action)
          const editable = !!r.trackCode && (r.ok || r.needPhone)
          return (
            <li key={i} data-ok={ok ? 'true' : undefined}>
              <div className="asst-plan-top">
                <b>{r.trackCode || r.read || '—'}</b>
                <small>#{r.image}{r.status ? ` · ${STATUS[r.status] ?? r.status}` : r.trackCode ? ' · шинэ' : ''}</small>
                <button type="button" className="asst-x" onClick={() => set(i, { removed: true })} aria-label="Хасах" disabled={busy}><X size={14} /></button>
              </div>
              {editable && (
                <div className="asst-plan-edit">
                  {r.owner
                    ? <span className="asst-owner">Эзэн: {r.owner}</span>
                    : <input inputMode="numeric" placeholder={plan.action === 'arrived' ? 'Утас (заавал)' : 'Утас (байвал)'} value={r.phoneEdit} maxLength={8}
                        onChange={e => set(i, { phoneEdit: e.target.value.replace(/\D/g, '').slice(0, 8) })} aria-label="Утас" disabled={busy} />}
                  {plan.action === 'arrived' && (
                    <input inputMode="numeric" placeholder="Үнэ ₮" value={r.priceEdit}
                      onChange={e => set(i, { priceEdit: e.target.value.replace(/[^\d]/g, '').slice(0, 9) })} aria-label="Үнэ" disabled={busy} />
                  )}
                </div>
              )}
              {r.warn && <small className="asst-plan-warn">{r.warn}</small>}
            </li>
          )
        })}
      </ul>
      <div className="asst-acts">
        <button type="button" className="btn btn-sm" onClick={onConfirm} disabled={busy || ready === 0}>
          {busy ? 'Хадгалж байна…' : `${label} (${ready})`}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={onCancel} disabled={busy}>Болих</button>
      </div>
    </>
  )
}
