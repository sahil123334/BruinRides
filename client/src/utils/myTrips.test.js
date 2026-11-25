import test from 'node:test'
import assert from 'node:assert/strict'
import { canManage, countByStatus, drivingStatus, ridingStatus } from './myTrips.js'

const NOW = Date.parse('2026-12-01T12:00:00Z')
const trip = { departure_time: '2026-12-05T09:00:00Z', seats_available: 2 }

test('driving status covers upcoming, full, departed and cancelled', () => {
  assert.equal(drivingStatus(trip, NOW), 'Upcoming')
  assert.equal(drivingStatus({ ...trip, seats_available: 0 }, NOW), 'Full')
  assert.equal(drivingStatus({ ...trip, departure_time: '2026-12-01T12:00:00Z' }, NOW), 'Departed')
  assert.equal(drivingStatus({ ...trip, status: 'cancelled', seats_available: 0 }, NOW), 'Cancelled')
})

test('only upcoming trips that are not cancelled can be managed', () => {
  assert.equal(canManage(trip, NOW), true)
  assert.equal(canManage({ ...trip, seats_available: 0 }, NOW), true)
  assert.equal(canManage({ ...trip, status: 'cancelled' }, NOW), false)
  assert.equal(canManage({ ...trip, departure_time: '2026-11-30T09:00:00Z' }, NOW), false)
})

test('riding status shows the request status unless the trip was cancelled', () => {
  assert.equal(ridingStatus({ status: 'pending' }, trip), 'Pending')
  assert.equal(ridingStatus({ status: 'accepted' }, trip), 'Accepted')
  assert.equal(ridingStatus({ status: 'declined' }, trip), 'Declined')
  assert.equal(ridingStatus({ status: 'accepted' }, { ...trip, status: 'cancelled' }), 'Trip cancelled')
})

test('counts requests by status', () => {
  const requests = [{ status: 'pending' }, { status: 'accepted' }, { status: 'pending' }]
  assert.equal(countByStatus(requests, 'pending'), 2)
  assert.equal(countByStatus(requests, 'accepted'), 1)
  assert.equal(countByStatus([], 'declined'), 0)
})