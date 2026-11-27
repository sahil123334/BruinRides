import test from 'node:test'
import assert from 'node:assert/strict'
import { validateRideRequestForm } from './rideRequestValidation.js'

function validForm(overrides = {}) {
  return {
    destination: ' LAX Terminal 4 ',
    earliest_departure: '2099-06-02T14:00',
    latest_departure: '2099-06-02T16:00',
    ...overrides,
  }
}

test('ride request form trims the destination and converts Los Angeles times to UTC', () => {
  const result = validateRideRequestForm(validForm())
  assert.deepEqual(result.errors, {})
  assert.deepEqual(result.payload, {
    destination: 'LAX Terminal 4',
    earliest_departure: '2099-06-02T21:00:00.000Z',
    latest_departure: '2099-06-02T23:00:00.000Z',
  })
})

test('ride request form uses the Los Angeles winter timezone offset', () => {
  const result = validateRideRequestForm(validForm({
    earliest_departure: '2099-01-15T14:00',
    latest_departure: '2099-01-15T16:00',
  }))
  assert.deepEqual(result.errors, {})
  assert.equal(result.payload.earliest_departure, '2099-01-15T22:00:00.000Z')
  assert.equal(result.payload.latest_departure, '2099-01-16T00:00:00.000Z')
})

test('ride request form reports every missing required field without a payload', () => {
  const result = validateRideRequestForm({
    destination: '', earliest_departure: '', latest_departure: '',
  })
  assert.deepEqual(Object.keys(result.errors).sort(), [
    'destination', 'earliest_departure', 'latest_departure',
  ])
  assert.equal(result.payload, undefined)
})

test('ride request form rejects blank or oversized destinations and accepts the limit', () => {
  for (const destination of ['   ', 'x'.repeat(121)]) {
    const result = validateRideRequestForm(validForm({ destination }))
    assert.ok(result.errors.destination)
    assert.equal(result.payload, undefined)
  }
  assert.deepEqual(validateRideRequestForm(validForm({ destination: 'x'.repeat(120) })).errors, {})
})

test('ride request form rejects malformed and impossible calendar dates', () => {
  for (const field of ['earliest_departure', 'latest_departure']) {
    for (const value of ['tomorrow', '2099-06-02', '2099-02-30T14:00', '2099-06-02T25:00']) {
      const result = validateRideRequestForm(validForm({ [field]: value }))
      assert.ok(result.errors[field], `${field}: ${value}`)
      assert.equal(result.payload, undefined)
    }
  }
})

test('ride request form rejects a start time in the past', () => {
  const result = validateRideRequestForm(validForm({ earliest_departure: '2020-01-01T14:00' }))
  assert.ok(result.errors.earliest_departure)
  assert.equal(result.payload, undefined)
})

test('ride request form rejects equal or reversed time windows', () => {
  for (const latest_departure of ['2099-06-02T14:00', '2099-06-02T13:00']) {
    const result = validateRideRequestForm(validForm({ latest_departure }))
    assert.ok(result.errors.latest_departure)
    assert.equal(result.payload, undefined)
  }
})

test('ride request form allows a window that crosses midnight', () => {
  const result = validateRideRequestForm(validForm({
    earliest_departure: '2099-06-02T23:00',
    latest_departure: '2099-06-03T01:00',
  }))
  assert.deepEqual(result.errors, {})
  assert.equal(result.payload.earliest_departure, '2099-06-03T06:00:00.000Z')
  assert.equal(result.payload.latest_departure, '2099-06-03T08:00:00.000Z')
})

test('ride request form rejects a time skipped by Los Angeles daylight saving', () => {
  const result = validateRideRequestForm(validForm({
    earliest_departure: '2030-03-10T02:30',
    latest_departure: '2030-03-10T04:00',
  }))
  assert.ok(result.errors.earliest_departure)
  assert.equal(result.payload, undefined)
})
