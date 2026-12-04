import assert from 'node:assert/strict'
import { it } from 'node:test'
import { cleanTimes, departParts, nextDeparture } from './delivery-time'

const ub = (s: string) => new Date(`${s}:00+08:00`)

it('дараагийн гарах цаг', () => {
  const t = '11:00,17:00'
  assert.deepEqual(nextDeparture(t, ub('2026-12-04T09:00')), ub('2026-12-04T11:00'))
  assert.deepEqual(nextDeparture(t, ub('2026-12-04T11:00')), ub('2026-12-04T17:00'))
  assert.deepEqual(nextDeparture(t, ub('2026-12-04T18:30')), ub('2026-12-05T11:00'))
  assert.deepEqual(nextDeparture(t, ub('2026-12-05T00:30')), ub('2026-12-05T11:00')) // UTC-ээр өмнөх өдөр
  assert.equal(nextDeparture('', ub('2026-12-04T09:00')), null)
})
it('харуулах', () => {
  assert.deepEqual(departParts(ub('2026-12-05T11:00'), ub('2026-12-04T23:00')), { day: 1, date: '12/5', time: '11:00' })
  assert.equal(departParts(ub('2026-12-04T17:00'), ub('2026-12-04T00:10')).day, 0)
})
it('админы оруулсан цаг', () => {
  assert.equal(cleanTimes(['17:00', '11:00', '', '17:00']), '11:00,17:00')
  assert.equal(cleanTimes([]), '')
  assert.equal(cleanTimes(['25:00']), null)
})
