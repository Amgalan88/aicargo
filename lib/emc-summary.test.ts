import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { isUbDate, summarizeBills } from './emc-summary'

const now = new Date('2026-12-20T12:00:00+08:00')
const bill = (id: number, cargo: number, date: string, amount: number, paid = false, due = '2026-12-21T12:00:00+08:00') =>
  ({ id, targetCargoId: cargo, date, amountMnt: amount, paidAt: paid ? '2026-12-19T10:00:00+08:00' : null, dueAt: due })

describe('summarizeBills', () => {
  const bills = [
    bill(1, 10, '2026-12-01', 50_000, true),
    bill(2, 10, '2026-12-10', 30_000, false, '2026-12-11T12:00:00+08:00'),
    bill(3, 10, '2026-12-25', 99_000),
    bill(4, 20, '2026-12-15', 20_000, true),
    bill(5, 30, '2026-12-15', 70_000),
    bill(6, 30, '2026-12-15', 5_000),
  ]

  it('counts only bills on or before the chosen day', () => {
    const { rows, totals } = summarizeBills(bills, '2026-12-15', now)
    assert.equal(totals.count, 5)
    assert.equal(totals.total, 175_000)
    assert.equal(rows.find(r => r.cargoId === 10)!.count, 2)
  })

  it('splits paid, unpaid and overdue per cargo', () => {
    const r = summarizeBills(bills, '2026-12-15', now).rows.find(x => x.cargoId === 10)!
    assert.deepEqual([r.total, r.paid, r.unpaid, r.unpaidCount, r.overdue], [80_000, 50_000, 30_000, 1, 30_000])
    assert.deepEqual([r.first, r.last], ['2026-12-01', '2026-12-10'])
  })

  it('puts the biggest debt first and newest bill first', () => {
    const { rows, totals } = summarizeBills(bills, '2026-12-31', now)
    assert.deepEqual(rows.map(r => r.cargoId), [10, 30, 20])
    assert.deepEqual(rows[0].bills.map(b => b.id), [3, 2, 1])
    assert.deepEqual([totals.cargos, totals.debtors, totals.unpaid], [3, 2, 204_000])
  })

  it('returns nothing before the first bill', () => {
    const { rows, totals } = summarizeBills(bills, '2026-11-30', now)
    assert.equal(rows.length, 0)
    assert.equal(totals.total, 0)
  })

  it('validates dates', () => {
    assert.equal(isUbDate('2026-12-15'), true)
    assert.equal(isUbDate('2026-13-45'), false)
    assert.equal(isUbDate('12/15'), false)
    assert.equal(isUbDate(undefined), false)
  })
})
