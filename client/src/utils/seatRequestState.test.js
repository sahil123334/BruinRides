import test from 'node:test'
import assert from 'node:assert/strict'
import { seatRequestState } from './seatRequestState.js'

const trip = { departure_time: '2099-01-01T10:00:00-08:00', seats_available: 2 }
const viewer = { id: 201 }

test('an open trip lets a signed-in rider request', () => {
  assert.equal(seatRequestState({ trip, viewer, myRequest: null }).action, 'request')
})

test('a pending request shows withdraw', () => {
  const state = seatRequestState({ trip, viewer, myRequest: { status: 'pending' } })
  assert.equal(state.action, 'withdraw')
  assert.equal(state.label, 'Withdraw request')
})

test('a pending request can still be withdrawn when the trip fills up', () => {
  const full = { ...trip, seats_available: 0 }
  assert.equal(seatRequestState({ trip: full, viewer, myRequest: { status: 'pending' } }).action, 'withdraw')
})

test('accepted and declined requests are shown but not actionable', () => {
  for (const status of ['accepted', 'declined']) {
    const state = seatRequestState({ trip, viewer, myRequest: { status } })
    assert.equal(state.action, null)
    assert.equal(state.disabled, true)
  }
})

test('full, cancelled, departed, and signed-out cases are blocked', () => {
  const cases = [
    { trip: { ...trip, seats_available: 0 }, viewer },
    { trip: { ...trip, status: 'cancelled' }, viewer },
    { trip: { ...trip, departure_time: '2000-01-01T10:00:00-08:00' }, viewer },
    { trip, viewer: null },
  ]
  for (const input of cases) {
    const state = seatRequestState({ ...input, myRequest: null })
    assert.equal(state.disabled, true)
    assert.equal(state.action, null)
  }
})
