import assert from 'node:assert/strict'
import { it } from 'node:test'
import { deliveryFeeFor, parseDeliveryFee } from './delivery-fee'

const rate = { deliveryFee: 4000, deliveryPct: 10 }
const p = (price: number, deliveryFee: number | null = null) => ({ price, deliveryFee })

it('хувиар, доод үнээс багагүй', () => {
  assert.equal(deliveryFeeFor([p(9000)], rate), 4000)
  assert.equal(deliveryFeeFor([p(100_000), p(8000)], rate), 10_800)
})
it('гараар тавьсан үнэ давуу, бусад ачаа нь хувиар нэмэгдэнэ', () => {
  assert.equal(deliveryFeeFor([p(200_000, 35_000)], rate), 35_000)
  assert.equal(deliveryFeeFor([p(200_000, 2000)], rate), 2000) // доод үнээс бага ч гараар тавьсан нь хүчинтэй
  assert.equal(deliveryFeeFor([p(200_000, 35_000), p(10_000)], rate), 36_000)
})
it('админы бичсэн үнэ', () => {
  assert.equal(parseDeliveryFee(''), null)
  assert.equal(parseDeliveryFee('35,000₮'), 35_000)
  assert.equal(parseDeliveryFee('-5'), undefined)
})
