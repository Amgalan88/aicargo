import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { toLatin } from './translit'

describe('toLatin', () => {
  it('transliterates Mongolian cargo names', () => {
    assert.equal(toLatin('Нисэх карго'), 'Nisekh kargo')
    assert.equal(toLatin('Ирээдүй карго'), 'Ireedui kargo')
    assert.equal(toLatin('Хүсэл хүү карго'), 'Khusel khuu kargo')
    assert.equal(toLatin('ЭРХЭС карго-яармаг'), 'ERKHES kargo-yaarmag')
  })
  it('keeps Latin names', () => {
    assert.equal(toLatin('Star Cargo'), 'Star Cargo')
  })
})
