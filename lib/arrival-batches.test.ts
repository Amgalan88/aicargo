import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { groupArrivalBatches } from './arrival-batches'

const at = (hm: string, ms = 0) => new Date(`2026-12-18T${hm}:00.${String(ms).padStart(3, '0')}+08:00`).toISOString()
const rows = (n: number, t: string) => Array.from({ length: n }, (_, i) => ({ id: i, arrivedAt: t }))

describe('groupArrivalBatches', () => {
  it('splits two Excel imports and manual entries of one day', () => {
    const r = [...rows(107, at('21:12', 120)), ...rows(79, at('23:07', 450)), { id: 900, arrivedAt: at('10:02') }, { id: 901, arrivedAt: at('18:40') }]
    const b = groupArrivalBatches(r)
    assert.deepEqual(b.map(x => [x.kind, x.rows.length]), [['import', 107], ['import', 79], ['manual', 2]])
    assert.equal(b[0].stamps.length, 1)
    assert.equal(b[2].start, at('10:02')); assert.equal(b[2].end, at('18:40'))
  })
  it('keeps two files imported seconds apart separate', () => {
    const b = groupArrivalBatches([...rows(5, at('21:12', 100)), ...rows(4, at('21:12', 900))])
    assert.deepEqual(b.map(x => x.rows.length), [5, 4])
  })
  it('ignores rows without arrival time and handles empty input', () => {
    assert.deepEqual(groupArrivalBatches([]), [])
    assert.deepEqual(groupArrivalBatches([{ arrivedAt: null }]), [])
  })
})
