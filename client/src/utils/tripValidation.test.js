import test from 'node:test'
import assert from 'node:assert/strict'
import { validateTripForm } from './tripValidation.js'

function validForm() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
  const localDate = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60 * 1000)
  return {
    origin: ' UCLA ',
    destination: ' LAX ',
    departure_time: localDate.toISOString().slice(0, 16),
    seats_total: '2',
    price: '15.50',
    notes: ' One suitcase ',
  }
}

test('creates an API-ready payload', () => {
  const result = validateTripForm(validForm())
  assert.deepEqual(result.errors, {})
  assert.equal(result.payload.origin, 'UCLA')
  assert.equal(result.payload.destination, 'LAX')
  assert.equal(result.payload.seats_total, 2)
  assert.equal(result.payload.price, 15.5)
  assert.equal(result.payload.notes, 'One suitcase')
  assert.ok(result.payload.departure_time.endsWith('Z'))
})

test('shows errors for missing required fields', () => {
  const result = validateTripForm({
    origin: '', destination: '', departure_time: '', seats_total: '', price: '', notes: '',
  })
  assert.deepEqual(Object.keys(result.errors).sort(), [
    'departure_time', 'destination', 'origin', 'price', 'seats_total',
  ])
  assert.equal(result.payload, undefined)
})

test('rejects invalid seat counts and prices', () => {
  assert.ok(validateTripForm({ ...validForm(), seats_total: '8' }).errors.seats_total)
  assert.ok(validateTripForm({ ...validForm(), seats_total: '1.5' }).errors.seats_total)
  assert.ok(validateTripForm({ ...validForm(), price: '100.01' }).errors.price)
  assert.ok(validateTripForm({ ...validForm(), price: '10.123' }).errors.price)
})

test('allows free trips and up to seven seats', () => {
  const result = validateTripForm({ ...validForm(), seats_total: '7', price: '0' })
  assert.deepEqual(result.errors, {})
  assert.equal(result.payload.price, 0)
})

test('rejects departure times in the past', () => {
  const result = validateTripForm({ ...validForm(), departure_time: '2020-01-01T10:00' })
  assert.ok(result.errors.departure_time)
})
