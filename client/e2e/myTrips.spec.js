import { test, expect } from '@playwright/test'

// us7 - my trips dashboard, editing and cancelling.
// the e2e backend runs w/ DEMO_AUTH=1 so we switch users through the dev-only
// demo switcher's localStorage key: no key = Demo Driver (999), "201"/"202" = riders

async function actAs(page, userId) {
  await page.goto('/trips')
  await page.evaluate((id) => {
    if (id) localStorage.setItem('demoUserId', id)
    else localStorage.removeItem('demoUserId')
  }, userId)
}

async function postTrip(page, destination) {
  await actAs(page, null)
  await page.goto('/trips/new')
  await page.getByLabel('Starting point').fill('UCLA')
  await page.getByLabel('Destination').fill(destination)
  await page.getByLabel('Departure date and time').fill('2099-07-01T10:00')
  await page.getByLabel('Open seats').fill('3')
  await page.getByLabel('Price per seat').fill('12')
  await page.getByRole('button', { name: 'Post trip', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Trip posted' })).toBeVisible()
  return page.url().match(/\/trips\/(\d+)/)[1]
}

async function requestSeat(page, userId, tripId) {
  await actAs(page, userId)
  await page.goto(`/trips/${tripId}`)
  await page.getByRole('button', { name: 'Request a Seat' }).click()
  await expect(page.getByRole('button', { name: 'Withdraw request' })).toBeVisible()
}

test('the dashboard shows driving trips with pending requests and riding trips with their status', async ({ page }) => {
  const tripId = await postTrip(page, 'Dashboard Airport')

  await page.getByRole('link', { name: 'My trips' }).click()
  const driving = page.getByRole('list', { name: "Trips you're driving" })
  const myTrip = driving.getByRole('listitem', { name: 'UCLA → Dashboard Airport' })
  await expect(myTrip).toContainText('Upcoming')
  await expect(myTrip).toContainText('3 of 3 seats open')
  await expect(myTrip).toContainText('No pending requests.')

  await requestSeat(page, '201', tripId)
  await page.goto('/dashboard')
  const riding = page.getByRole('list', { name: "Seats you've requested" })
  await expect(riding.getByRole('listitem', { name: 'UCLA → Dashboard Airport' })).toContainText('Request: Pending')

  await actAs(page, null)
  await page.goto('/dashboard')
  await expect(myTrip).toContainText('1 pending request:')
  await expect(myTrip).toContainText('Demo User 201')
})

test('the driver can edit a trip and sees the changes', async ({ page }) => {
  const tripId = await postTrip(page, 'Edit Station')

  await page.getByRole('link', { name: 'Edit', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${tripId}/edit$`))
  await expect(page.getByLabel('Destination')).toHaveValue('Edit Station')
  await expect(page.getByLabel('Departure date and time')).toHaveValue('2099-07-01T10:00')

  await page.getByLabel('Open seats').fill('9')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Enter a whole number of seats from 1 to 7.')).toBeVisible()

  await page.getByLabel('Open seats').fill('5')
  await page.getByLabel('Price per seat').fill('22')
  await page.getByLabel('Notes').fill('Room for skis')
  await page.getByRole('button', { name: 'Save changes' }).click()

  await expect(page.getByRole('heading', { name: 'Trip updated' })).toBeVisible()
  const facts = page.locator('.trip-facts')
  await expect(facts.getByText('5 of 5')).toBeVisible()
  await expect(facts.getByText('$22.00')).toBeVisible()
  await expect(facts.getByText('Room for skis')).toBeVisible()
})

test('a rider cannot open the edit page for another driver\'s trip', async ({ page }) => {
  const tripId = await postTrip(page, 'Not Yours Ave')
  await actAs(page, '202')
  await page.goto(`/trips/${tripId}/edit`)
  await expect(page.getByRole('alert')).toHaveText('Only the driver can edit this trip.')
})

test('cancelling asks to confirm, then marks the trip cancelled and notifies the rider', async ({ page }) => {
  const tripId = await postTrip(page, 'Cancel Beach')
  await requestSeat(page, '202', tripId)

  await actAs(page, null)
  await page.goto(`/trips/${tripId}`)
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByText('Cancel this trip?')).toBeVisible()
  await page.getByRole('button', { name: 'Keep trip' }).click()
  await expect(page.getByText('Cancel this trip?')).toHaveCount(0)

  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Yes, cancel trip' }).click()
  await expect(page.getByText('This trip was cancelled.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit', exact: true })).toHaveCount(0)

  await actAs(page, '202')
  await page.goto('/dashboard')
  const riding = page.getByRole('list', { name: "Seats you've requested" })
  await expect(riding.getByRole('listitem', { name: 'UCLA → Cancel Beach' })).toContainText('Trip cancelled')
  await page.goto('/notifications')
  const notification = page.getByRole('button', { name: /Your trip UCLA → Cancel Beach was cancelled by the driver/ })
  await expect(notification).toContainText('Unread')
  await notification.getByText('View trip', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'UCLA → Cancel Beach' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to notifications' }).click()
  await expect(page).toHaveURL(/\/notifications$/)
  await expect(notification).toBeVisible()
  await expect(notification).not.toContainText('Unread')
})

test('the driver can cancel straight from the dashboard', async ({ page }) => {
  await postTrip(page, 'Dashboard Cancel Rd')
  await page.goto('/dashboard')
  const myTrip = page.getByRole('list', { name: "Trips you're driving" })
    .getByRole('listitem', { name: 'UCLA → Dashboard Cancel Rd' })
  await myTrip.getByRole('button', { name: 'Cancel' }).click()
  await myTrip.getByRole('button', { name: 'Yes, cancel trip' }).click()
  await expect(myTrip).toContainText('Cancelled')
  await expect(myTrip.getByRole('link', { name: 'Edit', exact: true })).toHaveCount(0)
})

test('the dashboard asks signed-out users to sign in and can retry after a server error', async ({ page }) => {
  await page.route('**/api/me/trips', (route) => route.fulfill({ status: 401, json: { error: 'Not signed in.' } }))
  await page.goto('/dashboard')
  await expect(page.getByRole('alert')).toHaveText('Sign in to see your trips.')

  await page.unroute('**/api/me/trips')
  await page.route('**/api/me/trips', (route) => route.fulfill({ status: 500, json: { error: 'boom' } }))
  await page.reload()
  await expect(page.getByRole('alert')).toHaveText('Could not load your trips. Please try again.')
  await page.unroute('**/api/me/trips')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Driving' })).toBeVisible()
})
