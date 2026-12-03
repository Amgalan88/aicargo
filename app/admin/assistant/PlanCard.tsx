'use client'
// Туслахын бэлдсэн ачааны үйлдлийн карт: админ шалгаж (утас, үнийг засаж, мөр хасаж) товч дарсны дараа л хадгална.
import { X } from 'lucide-react'
import type { PlanRow, LabelAction } from '@/lib/assistant-vision'

export type EditRow = PlanRow & { phoneEdit: string; priceEdit: string; removed?: boolean }
export type Plan = { action: LabelAction; rows: EditRow[] }

const STATUS: Record<string, string> = { REGISTERED: 'Бүртгүүлсэн', EREEN_ARRIVED: 'Эрээнд', ARRIVED: 'Ирсэн', PICKED_UP: 'Олгосон' }
export const ACTION_LABEL: Record<LabelAction, string> = {
  ereen: 'Эрээнд оруулах', arrived: 'Ирсэн болгох', handover: 'Олгох', price: 'Үнэ хадгалах', delete: 'Устгах', revert: 'Буцаах',
}
const PHONE = /^\d{8}$/
const PRICE = /^\d{1,9}$/
const tg = (n: number) => '₮' + n.toLocaleString('en-US')
const creates = (a: LabelAction) => a === 'ereen' || a === 'arrived'
const editsPrice = (a: LabelAction) => a === 'arrived' || a === 'price'

export function toPlan(action: LabelAction, rows: PlanRow[]): Plan {
  return { action, rows: rows.map(r => ({ ...r, phoneEdit: r.phone, priceEdit: r.price != null ? String(r.price) : '' })) }
}

export function rowReady(r: EditRow, action: LabelAction): boolean {
  if (r.removed || !r.trackCode) return false
  if (!r.ok && !r.needPhone) return false
  if (creates(action)) {
    const p = r.phoneEdit.trim()
    if (p && !PHONE.test(p)) return false
    if (action === 'arrived' && !r.owner && !p) return false
  }
  const price = r.priceEdit.replace(/[\s,₮]/g, '')
  if (editsPrice(action) && price && !PRICE.test(price)) return false
  if (action === 'price' && !price) return false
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
  const { action } = plan
  const ready = plan.rows.filter(r => rowReady(r, action))
  const set = (i: number, patch: Partial<EditRow>) => onChange(plan.rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  const total = action === 'handover' ? ready.reduce((s, r) => s + (r.price ?? 0), 0) : 0

  return (
    <>
      <ul className="asst-plan">
        {plan.rows.map((r, i) => {
          if (r.removed) return null
          const ok = rowReady(r, action)
          const usable = !!r.trackCode && (r.ok || r.needPhone)
          return (
            <li key={i} data-ok={ok ? 'true' : undefined}>
              <div className="asst-plan-top">
                <b>{r.trackCode || r.read || '—'}</b>
                <small>{r.image > 0 ? `#${r.image} · ` : ''}{r.status ? STATUS[r.status] ?? r.status : r.trackCode ? 'шинэ' : ''}</small>
                <button type="button" className="asst-x" onClick={() => set(i, { removed: true })} aria-label="Хасах" disabled={busy}><X size={14} /></button>
              </div>
              {usable && (
                <div className="asst-plan-edit">
                  {r.owner
                    ? <span className="asst-owner">Эзэн: {r.owner}</span>
                    : creates(action) && <input inputMode="numeric" placeholder={action === 'arrived' ? 'Утас (заавал)' : 'Утас (байвал)'} value={r.phoneEdit} maxLength={8}
                        onChange={e => set(i, { phoneEdit: e.target.value.replace(/\D/g, '').slice(0, 8) })} aria-label="Утас" disabled={busy} />}
                  {editsPrice(action) && (
                    <input inputMode="numeric" placeholder={action === 'price' ? 'Шинэ үнэ ₮ (заавал)' : 'Үнэ ₮'} value={r.priceEdit}
                      onChange={e => set(i, { priceEdit: e.target.value.replace(/[^\d]/g, '').slice(0, 9) })} aria-label="Үнэ" disabled={busy} />
                  )}
                  {(action === 'handover' || action === 'revert') && r.price != null && <b className="asst-plan-price">{tg(r.price)}</b>}
                </div>
              )}
              {r.warn && <small className="asst-plan-warn">{r.warn}</small>}
            </li>
          )
        })}
      </ul>
      <div className="asst-acts">
        <button type="button" className={`btn btn-sm${action === 'delete' ? ' btn-danger' : ''}`} onClick={onConfirm} disabled={busy || ready.length === 0}>
          {busy ? 'Хадгалж байна…' : `${ACTION_LABEL[action]} (${ready.length})${total > 0 ? ` · ${tg(total)}` : ''}`}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={onCancel} disabled={busy}>Болих</button>
      </div>
    </>
  )
}
