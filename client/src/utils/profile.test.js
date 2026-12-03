import test from 'node:test'
import assert from 'node:assert/strict'
import { YEARS, majorAndYear, ratingSummary, starText } from './profile.js'
test('rating summary shows the average to one decimal and the count', () => {
  assert.equal(ratingSummary(4.5, 2), '4.5 ★ · 2 ratings')
  assert.equal(ratingSummary(5, 1), '5.0 ★ · 1 rating')
  assert.equal(ratingSummary(null, 0), 'No ratings yet')
})
test('star text fills one star per point out of five', () => {
  assert.equal(starText(5), '★★★★★')
  assert.equal(starText(3), '★★★☆☆')
  assert.equal(starText(1), '★☆☆☆☆')
})
test('major and year join whatever is filled in', () => {
  assert.equal(majorAndYear({ major: 'Biology', year: '2nd year' }), 'Biology · 2nd year')
  assert.equal(majorAndYear({ major: 'Biology', year: '' }), 'Biology')
  assert.equal(majorAndYear({ major: '', year: '' }), '')
})
test('year options match the server list', () => {
  assert.deepEqual(YEARS, ['1st year', '2nd year', '3rd year', '4th year', '5th year+', 'Graduate'])
})