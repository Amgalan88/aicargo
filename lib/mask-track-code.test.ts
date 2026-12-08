import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { maskTrackCode } from './mask-track-code'

describe('maskTrackCode', () => {
  it('shows prefix + 4 and last 4', () => {
    assert.equal(maskTrackCode('JT5542052855592'), 'JT5542•••••5592')
    assert.equal(maskTrackCode('SF5166717104474'), 'SF5166•••••4474')
    assert.equal(maskTrackCode('79050164070179'), '7905••••••0179')
  })
  it('shows less of short codes', () => {
    assert.equal(maskTrackCode('711662303'), '7•••••303')
    assert.equal(maskTrackCode('ABC123'), '••••23')
  })
  it('always hides at least 5 characters of real codes', () => {
    for (const c of ['HMS21261121007240', '79050164070179', 'SF5166717104474', 'YT7646540047714', 'JT5542052855592', '711662303']) {
      const m = maskTrackCode(c)
      assert.notEqual(m, c)
      assert.ok((m.match(/•/g) ?? []).length >= 5, m)
    }
  })
})
