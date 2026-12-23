import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { ereenPlace, genitive } from './ereen-place'

describe('ereenPlace', () => {
  it('only a place name replaces Ereen', () => {
    assert.equal(ereenPlace('Алтан эмээл'), 'Алтан эмээл')
    for (const l of ['Ачигдсан', 'Тяньжинь-д ирсэн', 'EREENEES ACHIGDSAN', 'Улаанбаатраас ачигдсан', 'Эрээнд ирсэн', 'Эрээнээс ачигдсан ', 'Эрээнд Хүлээж Авсан', '', null, undefined])
      assert.equal(ereenPlace(l), null, String(l))
  })
  it('genitive', () => {
    assert.equal(genitive('Алтан эмээл'), 'Алтан эмээлийн')
    assert.equal(genitive('Хаан'), 'Хааны')
    assert.equal(genitive('Тэнгэр'), 'Тэнгэрийн')
    assert.equal(genitive('Дархан'), 'Дарханы')
  })
})
