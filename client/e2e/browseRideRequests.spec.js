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

async function openRequests(page, query = '') {
  await page.goto(`/trips?view=requests${query ? `&${query}` : ''}`)
  await expect(page.getByRole('tab', { name: 'Looking for a Ride', exact: true }))
    .toHaveAttribute('aria-selected', 'true')
}

function results(page) {
  return page.getByRole('list', { name: 'Ride requests', exact: true })
}

test('the requests tab lists real requests without offers in departure order and Los Angeles time', async ({ page, request }) => {
  const destination = 'US10 Browse Airport'
  const later = await postRequest(request, `${destination} later`)
  const earlier = await postRequest(request, `${destination} earlier`, {
    earliest_departure: '2099-06-02T20:00:00Z', latest_departure: '2099-06-02T22:00:00Z',
  })
  await page.goto(`/trips?destination=${encodeURIComponent(destination)}&date=2099-06-02&max_price=0&min_seats=7&sort=price_desc`)
  await expect(page.getByRole('tab', { name: 'Available Trips', exact: true })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('tab', { name: 'Looking for a Ride', exact: true }).click()
  await expect(results(page).getByRole('heading')).toHaveText([earlier.destination, later.destination])
  await expect(page.getByRole('list', { name: 'Available trips', exact: true })).toHaveCount(0)
  const first = results(page).getByRole('listitem').first()
  await expect(first.locator('time')).toHaveCount(2)
  await expect(first.locator('time').first()).toHaveAttribute('datetime', earlier.earliest_departure)
  await expect(first.locator('time').first()).toContainText('1:00 PM')
  await expect(first.locator('time').last()).toHaveAttribute('datetime', earlier.latest_departure)
  await expect(first.locator('time').last()).toContainText('3:00 PM')
  await expect(page.getByLabel('Maximum price per seat ($)', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Minimum available seats', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Sort by', { exact: true })).toHaveCount(0)
  const params = new URL(page.url()).searchParams
  expect(params.get('view')).toBe('requests')
  expect(params.get('destination')).toBe(destination)
  expect(params.get('date')).toBe('2099-06-02')
  for (const field of ['max_price', 'min_seats', 'sort']) expect(params.has(field)).toBe(false)
  await page.getByRole('link', { name: 'Post a ride request', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Post a ride request', exact: true })).toBeVisible()
})

test('a rider can post a request and find it in the selected requests tab after refresh', async ({ page }) => {
  const destination = 'US10 Posted Tab Airport'
  await page.goto('/ride-requests/new')
  await page.getByLabel('Destination', { exact: false }).fill(destination)
  await page.getByLabel('Earliest departure', { exact: false }).fill('2099-06-02T14:00')
  await page.getByLabel('Latest departure', { exact: false }).fill('2099-06-02T16:00')
  await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'Looking for a Ride', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Ride request posted.', { exact: true })).toBeVisible()
  await expect(results(page).getByRole('heading', { name: destination, exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Looking for a Ride', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(results(page).getByRole('heading', { name: destination, exact: true })).toBeVisible()
})

test('request searches preserve the selected tab and filters through history, refresh, and clearing', async ({ page, request }) => {
  const destination = 'US10 History Airport'
  await postRequest(request, `${destination} today`)
  await postRequest(request, `${destination} tomorrow`, {
    earliest_departure: '2099-06-03T21:00:00Z', latest_departure: '2099-06-03T23:00:00Z',
  })
  await openRequests(page, `destination=${encodeURIComponent(destination)}&date=2099-06-02`)
  await expect(results(page).getByRole('listitem')).toHaveCount(1)
  const firstSearch = page.url()
  await page.getByLabel('Departure date', { exact: true }).fill('2099-06-03')
  await page.getByRole('button', { name: 'Search requests', exact: true }).click()
  await expect(results(page).getByRole('heading')).toHaveText([`${destination} tomorrow`])
  const secondSearch = page.url()
  expect(new URL(secondSearch).searchParams.get('view')).toBe('requests')
  expect(new URL(secondSearch).searchParams.get('destination')).toBe(destination)
  await page.reload()
  await expect(page.getByLabel('Departure date', { exact: true })).toHaveValue('2099-06-03')
  await expect(page.getByLabel('Destination', { exact: true })).toHaveValue(destination)
  await page.goBack()
  await expect(page).toHaveURL(firstSearch)
  await expect(results(page).getByRole('heading')).toHaveText([`${destination} today`])
  await page.goForward()
  await expect(page).toHaveURL(secondSearch)
  await expect(results(page).getByRole('heading')).toHaveText([`${destination} tomorrow`])
  await page.getByRole('tab', { name: 'Available Trips', exact: true }).click()
  await expect(page.getByRole('tab', { name: 'Available Trips', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel('Destination', { exact: true })).toHaveValue(destination)
  await expect(page.getByLabel('Departure date', { exact: true })).toHaveValue('2099-06-03')
  await page.getByText('Advanced filters', { exact: true }).click()
  await expect(page.getByLabel('Maximum price per seat ($)', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Looking for a Ride', exact: true }).click()
  await expect(results(page).getByRole('heading')).toHaveText([`${destination} tomorrow`])
  await page.getByRole('link', { name: 'Clear filters', exact: true }).click()
  await expect(page).toHaveURL(/\/trips\?view=requests$/)
  await expect(page.getByLabel('Destination', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Departure date', { exact: true })).toHaveValue('')
  await expect(page.getByRole('tab', { name: 'Looking for a Ride', exact: true })).toHaveAttribute('aria-selected', 'true')
})

test('a valid request search with no matches shows an empty state', async ({ page }) => {
  await openRequests(page, 'destination=US10NoMatchingRequestAnywhere')
  await expect(page.getByRole('status')).toContainText('No ride requests found')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(results(page)).toHaveCount(0)
})

for (const [query, message] of [
  ['date=2099-02-30', 'Enter a valid date'],
  ['destination=LAX&destination=UCLA', 'Enter a destination'],
]) {
  test(`invalid request filters ${query} show an error and can be corrected`, async ({ page }) => {
    await openRequests(page, query)
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(page.getByText('No ride requests found', { exact: false })).toHaveCount(0)
    await page.getByLabel('Destination', { exact: true }).fill('US10NoMatchingCorrectedRequest')
    await page.getByLabel('Departure date', { exact: true }).fill('2099-06-02')
    await page.getByRole('button', { name: 'Search requests', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('status')).toContainText('No ride requests found')
    expect(new URL(page.url()).searchParams.get('view')).toBe('requests')
  })
}

test('request loading and server errors stay distinct from empty results and support retry', async ({ page, request }) => {
  const destination = 'US10 Browse Retry Airport'
  await postRequest(request, destination)
  let release
  const pending = new Promise((resolve) => { release = resolve })
  await page.route('**/api/ride-requests?**', async (route) => {
    await pending
    await route.fulfill({ status: 500, json: { error: 'Server error' } })
  })
  try {
    await openRequests(page, `destination=${encodeURIComponent(destination)}&date=2099-06-02`)
    await expect(page.getByRole('status')).toHaveText('Loading ride requests...')
    await expect(page.getByText('No ride requests found', { exact: false })).toHaveCount(0)
    release()
    await expect(page.getByRole('alert')).toContainText('Could not load ride requests')
    await page.unroute('**/api/ride-requests?**')
    await page.getByRole('button', { name: 'Try again', exact: true }).click()
    await expect(results(page).getByRole('heading')).toHaveText([destination])
    await expect(page.getByLabel('Destination', { exact: true })).toHaveValue(destination)
    await expect(page.getByLabel('Departure date', { exact: true })).toHaveValue('2099-06-02')
  } finally {
    release()
  }
})

test('changing request filters discards an older pending response', async ({ page, request }) => {
  const destination = 'US10 Current Search Airport'
  await postRequest(request, destination)
  let release
  let finish
  const pending = new Promise((resolve) => { release = resolve })
  const completed = new Promise((resolve) => { finish = resolve })
  await page.route('**/api/ride-requests?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('destination') === 'old') {
      await pending
      await route.fulfill({ json: [{
        id: 999, rider_id: 42, destination: 'US10 Outdated Result Airport',
        earliest_departure: '2099-06-02T21:00:00Z', latest_departure: '2099-06-02T23:00:00Z',
      }] })
      finish()
    } else {
      await route.continue()
    }
  })
  try {
    await openRequests(page, 'destination=old')
    await expect(page.getByRole('status')).toHaveText('Loading ride requests...')
    await page.getByLabel('Destination', { exact: true }).fill(destination)
    await page.getByRole('button', { name: 'Search requests', exact: true }).click()
    await expect(results(page).getByRole('heading')).toHaveText([destination])
    release()
    await completed
    await expect(results(page).getByRole('heading')).toHaveText([destination])
    await expect(page.getByText('US10 Outdated Result Airport', { exact: true })).toHaveCount(0)
  } finally {
    release()
  }
})
