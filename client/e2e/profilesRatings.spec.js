import { test, expect } from '@playwright/test'
// us11 - profiles and ratings in the browser.
// the e2e backend runs w/ DEMO_AUTH=1, so the demo switcher's localStorage key picks the user:
// no key = Demo Driver (999), "201"/"202" = riders.
// trips can only be posted in the future, so a browser test can't make a trip that already
// departed. the rating form tests fake the two rating endpoints instead; the real rules
// behind them are covered by server/test/ratings.test.js.
async function actAs(page, userId) {
  await page.goto('/trips')
  await page.evaluate((id) => {
    if (id) localStorage.setItem('demoUserId', id)
    else localStorage.removeItem('demoUserId')
  }, userId)
  // reload so the app signs in again as the new demo user before any in-app navigation
  await page.reload()
}
async function postTrip(page, destination) {
  await actAs(page, null)
  await page.goto('/trips/new')
  await page.getByLabel('Starting point').fill('UCLA')
  await page.getByLabel('Destination').fill(destination)
  await page.getByLabel('Departure date and time').fill('2099-08-01T10:00')
  await page.getByLabel('Open seats').fill('3')
  await page.getByLabel('Price per seat').fill('12')
  await page.getByRole('button', { name: 'Post trip', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Trip posted' })).toBeVisible()
  return page.url().match(/\/trips\/(\d+)/)[1]
}
test('you can add your major and year from your own profile', async ({ page }) => {
  await actAs(page, '201')
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Profile' }).click()
  await expect(page).toHaveURL(/\/users\/me$/)
  await expect(page.getByRole('heading', { name: 'Demo User 201 (you)' })).toBeVisible()
  await expect(page.getByText('No ratings yet')).toBeVisible()
  await expect(page.getByText('No reviews yet.')).toBeVisible()

  await page.getByLabel('Major').fill('Neuroscience')
  await page.getByLabel('Year').selectOption('2nd year')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('status')).toHaveText('Profile saved.')
  await expect(page.getByText('Neuroscience · 2nd year')).toBeVisible()

  await page.reload()
  await expect(page.getByText('Neuroscience · 2nd year')).toBeVisible()
  await expect(page.getByLabel('Major')).toHaveValue('Neuroscience')
})

test('a too-long major shows the server error next to the field', async ({ page }) => {
  await actAs(page, '202')
  await page.goto('/users/me')
  await page.getByLabel('Major').evaluate((input) => input.removeAttribute('maxlength'))
  await page.getByLabel('Major').fill('m'.repeat(81))
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByText('Keep your major under 80 characters.')).toBeVisible()
})

test('a rider can open the driver\'s profile from the trip page', async ({ page }) => {
  const destination = `Profile Link ${Date.now()}`
  await actAs(page, null)
  await page.goto('/users/me')
  await page.getByLabel('Major').fill('Computer Science')
  await page.getByLabel('Year').selectOption('3rd year')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('status')).toHaveText('Profile saved.')
  const tripId = await postTrip(page, destination)

  await actAs(page, '201')
  await page.goto(`/trips/${tripId}`)
  await page.locator('.trip-facts').getByRole('link', { name: 'Demo Driver' }).click()
  await expect(page.getByRole('heading', { name: 'Demo Driver', exact: true })).toBeVisible()
  await expect(page.getByText('Computer Science · 3rd year')).toBeVisible()
  // someone else's profile has no edit form
  await expect(page.getByRole('button', { name: 'Save profile' })).toHaveCount(0)
})

test('a driver can check a rider\'s profile from a pending request', async ({ page }) => {
  const destination = `Rider Check ${Date.now()}`
  const tripId = await postTrip(page, destination)
  await actAs(page, '202')
  await page.goto(`/trips/${tripId}`)
  await page.getByRole('button', { name: 'Request a Seat' }).click()
  await expect(page.getByRole('button', { name: 'Withdraw request' })).toBeVisible()

  await actAs(page, null)
  await page.goto('/dashboard')
  const card = page.getByRole('list', { name: "Trips you're driving" })
    .getByRole('listitem', { name: `UCLA → ${destination}` })
  await card.getByRole('link', { name: 'Demo User 202' }).click()
  await expect(page.getByRole('heading', { name: 'Demo User 202', exact: true })).toBeVisible()
})

test('upcoming trips don\'t show the rating form', async ({ page }) => {
  const tripId = await postTrip(page, `No Rating Yet ${Date.now()}`)
  await actAs(page, '201')
  await page.goto(`/trips/${tripId}`)
  await expect(page.getByRole('button', { name: 'Request a Seat' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Rate your trip' })).toHaveCount(0)
})

test('after a completed trip you can rate each person once', async ({ page }) => {
  const tripId = await postTrip(page, `Rated Trip ${Date.now()}`)
  await actAs(page, '201')

  // fake a completed trip where the driver and one other rider can be rated
  await page.route('**/api/trips/*/ratings/mine', (route) => route.fulfill({ json: {
    can_rate: true,
    people: [
      { id: 999, name: 'Demo Driver', role: 'driver', rated: false },
      { id: 202, name: 'Demo User 202', role: 'rider', rated: true },
    ],
  } }))
  let sent = null
  await page.route('**/api/trips/*/ratings', async (route) => {
    sent = route.request().postDataJSON()
    await route.fulfill({ status: 201, json: { id: 1, ...sent, rater_id: 201, rater_name: 'Demo User 201' } })
  })

  await page.goto(`/trips/${tripId}`)
  const section = page.getByRole('region', { name: 'Rate your trip' })
  await expect(section).toBeVisible()
  await expect(section.getByRole('listitem', { name: 'Demo User 202' })).toContainText('Rated ✓')

  const driverForm = section.getByRole('form', { name: 'Rate Demo Driver' })
  await driverForm.getByRole('button', { name: 'Submit rating' }).click()
  await expect(driverForm.getByRole('alert')).toHaveText('Choose 1 to 5 stars.')
  expect(sent).toBeNull()

  await driverForm.getByLabel('Stars').selectOption('4')
  await driverForm.getByLabel('Comment').fill('Friendly and on time')
  await driverForm.getByRole('button', { name: 'Submit rating' }).click()
  await expect(section.getByRole('listitem', { name: 'Demo Driver' })).toContainText('Rated ✓')
  expect(sent).toEqual({ ratee_id: 999, stars: 4, comment: 'Friendly and on time' })
})

test('a rejected rating shows the server\'s reason', async ({ page }) => {
  const tripId = await postTrip(page, `Rejected Rating ${Date.now()}`)
  await page.route('**/api/trips/*/ratings/mine', (route) => route.fulfill({ json: {
    can_rate: true, people: [{ id: 201, name: 'Demo User 201', role: 'rider', rated: false }],
  } }))
  await page.route('**/api/trips/*/ratings', (route) => route.fulfill({
    status: 409, json: { error: 'You already rated this person for this trip.' },
  }))

  await page.goto(`/trips/${tripId}`)
  const form = page.getByRole('form', { name: 'Rate Demo User 201' })
  await form.getByLabel('Stars').selectOption('5')
  await form.getByRole('button', { name: 'Submit rating' }).click()
  await expect(form.getByRole('alert')).toHaveText('You already rated this person for this trip.')
})

test('a profile lists reviews with stars, comments, who left them and which trip', async ({ page }) => {
  await page.route('**/api/users/555/profile', (route) => route.fulfill({ json: {
    id: 555, name: 'Jordan Lee', major: 'Biology', year: '4th year', average_rating: 4.5, rating_count: 2,
    reviews: [
      { id: 2, stars: 4, comment: '', rater_id: 202, rater_name: 'Sam Park', created_at: '2026-11-20T18:00:00Z',
        trip: { id: 7, origin: 'UCLA', destination: 'LAX', departure_time: '2026-11-19T18:00:00Z' } },
      { id: 1, stars: 5, comment: 'Smooth ride', rater_id: 201, rater_name: 'Alex Kim', created_at: '2026-11-18T18:00:00Z',
        trip: null },
    ],
  } }))
  await page.goto('/users/555')
  await expect(page.getByRole('heading', { name: 'Jordan Lee', exact: true })).toBeVisible()
  await expect(page.getByText('Biology · 4th year')).toBeVisible()
  await expect(page.getByText('4.5 ★ · 2 ratings')).toBeVisible()

  const reviews = page.getByRole('list', { name: 'Reviews' }).getByRole('listitem')
  await expect(reviews).toHaveCount(2)
  await expect(reviews.nth(0).getByLabel('4 out of 5 stars')).toBeVisible()
  await expect(reviews.nth(0).getByRole('link', { name: 'UCLA → LAX' })).toHaveAttribute('href', '/trips/7')
  await expect(reviews.nth(1)).toContainText('“Smooth ride”')
  await expect(reviews.nth(1).getByRole('link', { name: 'Alex Kim' })).toHaveAttribute('href', '/users/201')
})
test('an unknown profile shows a not-found message', async ({ page }) => {
  await page.goto('/users/424242')
  await expect(page.getByRole('alert')).toHaveText('We couldn\'t find that profile.')
})