import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryReminder, type TodoPayment } from './delivery-remind'

const now = new Date('2026-12-04T08:00:00Z') // УБ 16:00
const p = (id: number, departAt: string | null, status = 'TO_DELIVER'): TodoPayment => ({ id, userName: 'Бат', status, address: 'x', departAt })

test('хүргэх юм байхгүй бол дуугүй', () => {
  assert.equal(deliveryReminder([], [], now), null)
  assert.equal(deliveryReminder([p(1, null, 'REVIEW')], [], now), null)
})

test('өдөрт нэг удаа тоо хэлнэ, хоцорсныг дурдана', () => {
  const r = deliveryReminder([p(1, '2026-12-04T11:00:00Z'), p(2, '2026-12-04T03:00:00Z')], [], now)!
  assert.equal(r.text, 'Хүргэх 2 захиалга байна. 1 нь гарах цагаасаа хоцорсон.')
  assert.equal(deliveryReminder([p(1, '2026-12-04T11:00:00Z')], r.keys, now), null)
})

test('гарахаас 1 цагийн өмнө дахин нэг удаа', () => {
  const items = [p(1, '2026-12-04T09:00:00Z')]
  const r = deliveryReminder(items, ['day:2026-12-04'], now)!
  assert.equal(r.text, '17:00-д хүргэлт гарна. 1 захиалга бэлдээрэй.')
  assert.equal(deliveryReminder(items, r.keys, now), null)
})
