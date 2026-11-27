import { test, expect } from '@playwright/test'

test.use({ timezoneId: 'America/New_York' })

async function postRequest(request, destination, fields = {}) {
  const response = await request.post('/api/ride-requests', {
    data: {
      destination,
      earliest_departure: '2099-06-02T21:00:00Z',
      latest_departure: '2099-06-02T23:00:00Z',
      ...fields,
    },
  })
  expect(response.status()).toBe(201)
  return response.json()
}

async function expectPrefill(page, destination, departure = '2099-06-02T14:00') {
  await expect(page.getByLabel('Destination', { exact: false })).toHaveValue(destination)
  await expect(page.getByLabel('Departure date and time', { exact: false })).toHaveValue(departure)
}

test('Offer a Ride prefills the trip form and survives refresh and returning to search', async ({ page, request }) => {
  const destination = 'US10 Offer Prefill Airport'
  const created = await postRequest(request, destination)
  let tripsPosted = 0
  await page.route('**/api/trips', async (route) => {
    if (route.request().method() === 'POST') tripsPosted += 1
    await route.continue()
  })
  await page.goto(`/trips?view=requests&destination=${encodeURIComponent(destination)}&date=2099-06-02`)
  const searchUrl = page.url()
  const card = page.getByRole('list', { name: 'Ride requests', exact: true }).getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: destination, exact: true }) })
  const offer = card.getByRole('link', { name: 'Offer a Ride', exact: true })
  await expect(offer).toBeVisible()
  await offer.click()
  await expect(page).toHaveURL(new RegExp(`/trips/new\\?ride_request=${created.id}$`))
  await expectPrefill(page, destination)
  await expect(page.getByLabel('Starting point', { exact: false })).toHaveValue('')
  await expect(page.getByLabel('Price per seat ($)', { exact: false })).toHaveValue('')
  const window = page.getByRole('region', { name: 'Requested departure window', exact: true })
  await expect(window).toContainText('Los Angeles')
  await expect(window.locator('time')).toHaveCount(2)
  await expect(window.locator('time').first()).toHaveAttribute('datetime', created.earliest_departure)
  await expect(window.locator('time').first()).toContainText('2:00 PM')
  await expect(window.locator('time').last()).toHaveAttribute('datetime', created.latest_departure)
  await expect(window.locator('time').last()).toContainText('4:00 PM')

  await page.goBack()
  await expect(page).toHaveURL(searchUrl)
  await expect(page.getByRole('tab', { name: 'Looking for a Ride', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel('Destination', { exact: true })).toHaveValue(destination)
  await offer.click()
  await page.reload()
  await expectPrefill(page, destination)
  await expect(window.locator('time').last()).toHaveAttribute('datetime', created.latest_departure)
  expect(tripsPosted).toBe(0)
})

test('a direct offer link preserves a winter departure date and an overnight requested window', async ({ page, request }) => {
  const destination = 'US10 Winter Offer Airport'
  const created = await postRequest(request, destination, {
    earliest_departure: '2099-12-31T23:00:00-08:00',
    latest_departure: '2100-01-01T01:00:00-08:00',
  })
  await page.goto(`/trips/new?ride_request=${created.id}`)
  await expectPrefill(page, destination, '2099-12-31T23:00')
  const window = page.getByRole('region', { name: 'Requested departure window', exact: true })
  await expect(window.locator('time').first()).toContainText('Dec 31, 2099')
  await expect(window.locator('time').last()).toContainText('Jan 1, 2100')
  await expect(window.locator('time').last()).toContainText('1:00 AM')
})

test('the driver can edit and post a prefilled trip without removing the rider request', async ({ page, request }) => {
  const destination = 'US10 Editable Offer Airport'
  const created = await postRequest(request, destination)
  await page.goto(`/trips/new?ride_request=${created.id}`)
  await expectPrefill(page, destination)
  await page.getByLabel('Starting point', { exact: false }).fill('UCLA De Neve')
  await page.getByLabel('Destination', { exact: false }).fill(`${destination} Terminal 2`)
  await page.getByLabel('Departure date and time', { exact: false }).fill('2099-06-02T15:30')
  await page.getByLabel('Open seats', { exact: false }).fill('2')
  await page.getByLabel('Price per seat ($)', { exact: false }).fill('12.50')
  const responsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname === '/api/trips' && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Post trip', exact: true }).click()
  const response = await responsePromise
  expect(response.status()).toBe(201)
  const trip = await response.json()
  expect(trip.origin).toBe('UCLA De Neve')
  expect(trip.destination).toBe(`${destination} Terminal 2`)
  expect(trip.departure_time).toBe('2099-06-02T22:30:00.000Z')
  expect(trip.seats_total).toBe(2)
  expect(trip.price).toBe(12.5)
  await expect(page.getByRole('heading', { name: 'Trip posted', exact: true })).toBeVisible()
  const remaining = await request.get(`/api/ride-requests?destination=${encodeURIComponent(destination)}`)
  expect(remaining.status()).toBe(200)
  expect(await remaining.json()).toEqual([created])
})

test('an unknown offer request shows a not-found message and a way back to request browsing', async ({ page }) => {
  await page.goto('/trips/new?ride_request=999999999')
  await expect(page.getByRole('alert')).toContainText('Ride request not found')
  await expect(page.getByRole('button', { name: 'Post trip', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Browse ride requests', exact: true }).click()
  await expect(page).toHaveURL(/\/trips\?view=requests$/)
  await expect(page.getByRole('tab', { name: 'Looking for a Ride', exact: true })).toHaveAttribute('aria-selected', 'true')
})

test('invalid and repeated offer request IDs show an error instead of an empty posting form', async ({ page }) => {
  for (const query of ['ride_request=abc', 'ride_request=0', 'ride_request=', 'ride_request=1&ride_request=2']) {
    await page.goto(`/trips/new?${query}`)
    await expect(page.getByRole('alert')).toContainText('Invalid ride request')
    await expect(page.getByRole('button', { name: 'Post trip', exact: true })).toHaveCount(0)
  }
})

test('offer loading and server errors prevent posting and allow retrying the request lookup', async ({ page, request }) => {
  const destination = 'US10 Retry Offer Airport'
  const created = await postRequest(request, destination)
  const endpoint = `**/api/ride-requests/${created.id}`
  let release
  const pending = new Promise((resolve) => { release = resolve })
  await page.route(endpoint, async (route) => {
    await pending
    await route.fulfill({ status: 500, json: { error: 'Server error' } })
  })
  try {
    await page.goto(`/trips/new?ride_request=${created.id}`)
    await expect(page.getByRole('status')).toHaveText('Loading ride request...')
    await expect(page.getByRole('button', { name: 'Post trip', exact: true })).toHaveCount(0)
    release()
    await expect(page.getByRole('alert')).toContainText('Could not load ride request')
    await expect(page.getByRole('button', { name: 'Post trip', exact: true })).toHaveCount(0)
    await page.unroute(endpoint)
    await page.getByRole('button', { name: 'Try again', exact: true }).click()
    await expectPrefill(page, destination)
    await expect(page.getByRole('button', { name: 'Post trip', exact: true })).toBeEnabled()
  } finally {
    release()
  }
})
