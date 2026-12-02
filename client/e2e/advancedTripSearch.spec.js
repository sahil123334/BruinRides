import { test, expect } from '@playwright/test'

async function postTrips(request, destination, trips) {
  for (const fields of trips) {
    const response = await request.post('/api/trips', {
      data: {
        origin: 'UCLA', destination, departure_time: '2099-06-02T21:00:00Z',
        seats_total: 3, price: 10, ...fields,
      },
    })
    expect(response.status()).toBe(201)
  }
}

test('maximum price filters real trips and restores its value from the URL', async ({ page, request }) => {
  const destination = 'US12 Price Airport'
  await postTrips(request, destination, [
    { origin: 'Free pickup', price: 0 },
    { origin: 'Exact pickup', price: 12.5 },
    { origin: 'Over pickup', price: 12.51 },
  ])
  await page.goto(`/trips?destination=${encodeURIComponent(destination)}&date=2099-06-02&max_price=12.50`)
  const price = page.getByLabel('Maximum price per seat ($)', { exact: true })
  await expect(price).toHaveValue('12.50')
  await expect(page.getByRole('status')).toHaveText('2 trips found')
  await expect(page.getByRole('list', { name: 'Available trips' }).getByRole('heading').getByRole('link')).toHaveText([
    `Free pickup → ${destination}`, `Exact pickup → ${destination}`,
  ])

  await price.fill('0')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page).toHaveURL(/max_price=0/)
  await expect(page.getByRole('status')).toHaveText('1 trip found')
  const params = new URL(page.url()).searchParams
  expect(params.get('destination')).toBe(destination)
  expect(params.get('date')).toBe('2099-06-02')
  await page.reload()
  await expect(price).toHaveValue('0')

  await price.fill('')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('status')).toHaveText('3 trips found')
  expect(new URL(page.url()).searchParams.has('max_price')).toBe(false)
})

test('maximum price blocks out-of-range values and excess decimal places in the form', async ({ page }) => {
  await page.goto('/trips')
  const price = page.getByLabel('Maximum price per seat ($)', { exact: true })
  await expect(price).toBeHidden()
  await page.getByText('Advanced filters', { exact: true }).click()
  await expect(price).toBeVisible()
  for (const value of ['-1', '100.01', '1.001']) {
    await price.fill(value)
    await page.getByRole('button', { name: 'Search trips' }).click()
    expect(await price.evaluate((input) => input.validity.valid)).toBe(false)
    expect(new URL(page.url()).search).toBe('')
  }
})

test('minimum seats combines with price and restores its selection from the URL', async ({ page, request }) => {
  const destination = 'US12 Seats Airport'
  await postTrips(request, destination, [
    { origin: 'Two-seat pickup', seats_total: 2 },
    { origin: 'Three-seat pickup', seats_total: 3, price: 12.5 },
    { origin: 'Seven-seat pickup', seats_total: 7, price: 13 },
  ])
  await page.goto(`/trips?destination=${encodeURIComponent(destination)}&date=2099-06-02&max_price=12.50&min_seats=3`)
  const seats = page.getByLabel('Minimum available seats', { exact: true })
  await expect(seats).toHaveValue('3')
  await expect(page.getByRole('status')).toHaveText('1 trip found')
  await expect(page.getByRole('link', { name: `Three-seat pickup → ${destination}` })).toBeVisible()

  await seats.selectOption('1')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('status')).toHaveText('2 trips found')
  expect(new URL(page.url()).searchParams.get('max_price')).toBe('12.50')
  await seats.selectOption('7')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('status')).toContainText('No trips found')
  await page.getByLabel('Maximum price per seat ($)', { exact: true }).fill('13')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('link', { name: `Seven-seat pickup → ${destination}` })).toBeVisible()
  await page.reload()
  await expect(seats).toHaveValue('7')

  await seats.selectOption('')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('status')).toHaveText('3 trips found')
  expect(new URL(page.url()).searchParams.has('min_seats')).toBe(false)
})

test('sort selection orders real results and preserves every active filter', async ({ page, request }) => {
  const destination = 'US12 Sort Airport'
  await postTrips(request, destination, [
    { origin: 'Early pickup', departure_time: '2099-06-02T20:00:00Z' },
    { origin: 'High-price pickup', price: 20 },
    { origin: 'Free pickup', price: 0, departure_time: '2099-06-02T22:00:00Z' },
    { origin: 'Over-budget pickup', price: 25 },
    { origin: 'Small pickup', seats_total: 2, price: 5 },
  ])
  await page.goto(`/trips?destination=${encodeURIComponent(destination)}&date=2099-06-02&max_price=20&min_seats=3&sort=price_asc`)
  const sort = page.getByLabel('Sort by', { exact: true })
  await expect(sort).toHaveValue('price_asc')
  const results = page.getByRole('list', { name: 'Available trips' }).getByRole('heading').getByRole('link')
  await expect(results).toHaveText([
    `Free pickup → ${destination}`, `Early pickup → ${destination}`, `High-price pickup → ${destination}`,
  ])

  for (const [value, origins] of [
    ['price_desc', ['High-price pickup', 'Early pickup', 'Free pickup']],
    ['departure', ['Early pickup', 'High-price pickup', 'Free pickup']],
  ]) {
    await sort.selectOption(value)
    await page.getByRole('button', { name: 'Search trips' }).click()
    await expect(results).toHaveText(origins.map((origin) => `${origin} → ${destination}`))
    const params = new URL(page.url()).searchParams
    expect(params.get('destination')).toBe(destination)
    expect(params.get('date')).toBe('2099-06-02')
    expect(params.get('max_price')).toBe('20')
    expect(params.get('min_seats')).toBe('3')
    expect(params.get('sort') || 'departure').toBe(value)
    await page.reload()
    await expect(sort).toHaveValue(value)
  }
})

test('advanced searches survive detail links, history, refresh, and clearing filters', async ({ page, request }) => {
  const destination = 'US12 Navigation Airport'
  await postTrips(request, destination, [
    { origin: 'Small pickup', seats_total: 2, price: 0 },
    { origin: 'Within-budget pickup', price: 10 },
    { origin: 'Higher-price pickup', price: 20 },
  ])
  await page.goto(`/trips?destination=${encodeURIComponent(destination)}&date=2099-06-02&max_price=15&min_seats=3&sort=price_desc`)
  await expect(page.getByRole('status')).toHaveText('1 trip found')
  const firstSearch = page.url()
  const price = page.getByLabel('Maximum price per seat ($)', { exact: true })
  const seats = page.getByLabel('Minimum available seats', { exact: true })
  const sort = page.getByLabel('Sort by', { exact: true })
  await price.fill('25')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('status')).toHaveText('2 trips found')
  const secondSearch = page.url()
  await page.getByRole('link', { name: `Higher-price pickup → ${destination}` }).click()
  await expect(page.getByRole('heading', { name: 'Trip details' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(secondSearch)
  await expect(price).toHaveValue('25')
  await expect(seats).toHaveValue('3')
  await expect(sort).toHaveValue('price_desc')
  await page.goBack()
  await expect(page).toHaveURL(firstSearch)
  await expect(price).toHaveValue('15')
  await expect(page.getByRole('status')).toHaveText('1 trip found')
  await page.goForward()
  await expect(page).toHaveURL(secondSearch)
  await page.reload()
  await expect(price).toHaveValue('25')
  await expect(seats).toHaveValue('3')
  await expect(sort).toHaveValue('price_desc')
  await expect(page.getByRole('list', { name: 'Available trips' }).getByRole('heading').getByRole('link')).toHaveText([
    `Higher-price pickup → ${destination}`, `Within-budget pickup → ${destination}`,
  ])

  await page.getByRole('link', { name: 'Clear filters' }).click()
  await expect(page).toHaveURL(/\/trips$/)
  await expect(page.getByLabel('Destination', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Departure date', { exact: true })).toHaveValue('')
  await expect(price).toHaveValue('')
  await expect(seats).toHaveValue('')
  await expect(sort).toHaveValue('departure')
  await expect(price).toBeHidden()
  await page.getByText('Advanced filters', { exact: true }).click()
  await price.fill('0')
  await seats.selectOption('7')
  await sort.selectOption('price_asc')
  await page.getByRole('link', { name: 'Clear filters' }).click()
  await expect(price).toHaveValue('')
  await expect(seats).toHaveValue('')
  await expect(sort).toHaveValue('departure')
})

for (const [query, message] of [
  ['max_price=free', 'Enter a maximum price'],
  ['min_seats=8', 'Enter a minimum seat count'],
  ['sort=random', 'Choose earliest departure, lowest price, or highest price'],
]) {
  test(`invalid advanced query ${query} explains the error and can be corrected`, async ({ page }) => {
    await page.goto(`/trips?destination=NoMatchingRecoveryTrip&${query}`)
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(page.getByText('No trips found', { exact: false })).toHaveCount(0)
    await page.getByLabel('Maximum price per seat ($)', { exact: true }).fill('100')
    await page.getByLabel('Minimum available seats', { exact: true }).selectOption('1')
    await page.getByLabel('Sort by', { exact: true }).selectOption('departure')
    await page.getByRole('button', { name: 'Search trips' }).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('status')).toContainText('No trips found')
  })
}

test('retry keeps advanced search values after a server failure', async ({ page, request }) => {
  const destination = 'US12 Retry Airport'
  await postTrips(request, destination, [{ price: 5 }])
  await page.route('**/api/trips?**', async (route) => {
    await route.fulfill({ status: 500, json: { error: 'Server error' } })
  })
  await page.goto(`/trips?destination=${encodeURIComponent(destination)}&max_price=10&min_seats=3&sort=price_desc`)
  await expect(page.getByRole('alert')).toContainText('Could not load trips')
  await page.unroute('**/api/trips?**')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('status')).toHaveText('1 trip found')
  await expect(page.getByLabel('Maximum price per seat ($)', { exact: true })).toHaveValue('10')
  await expect(page.getByLabel('Minimum available seats', { exact: true })).toHaveValue('3')
  await expect(page.getByLabel('Sort by', { exact: true })).toHaveValue('price_desc')
})

test('changing advanced filters discards an older pending response', async ({ page, request }) => {
  const destination = 'US12 Pending Airport'
  await postTrips(request, destination, [{ origin: 'Current pickup', price: 15 }])
  let release
  let finish
  const pending = new Promise((resolve) => { release = resolve })
  const completed = new Promise((resolve) => { finish = resolve })
  await page.route('**/api/trips?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('max_price') === '10') {
      await pending
      await route.fulfill({ json: [{
        id: 999, origin: 'Outdated pickup', destination, departure_time: '2099-06-02T21:00:00Z',
        seats_available: 3, price: 5,
      }] })
      finish()
    } else {
      await route.continue()
    }
  })
  await page.goto(`/trips?destination=${encodeURIComponent(destination)}&max_price=10&min_seats=3&sort=price_asc`)
  await expect(page.getByRole('status')).toHaveText('Loading trips...')
  await page.getByLabel('Maximum price per seat ($)', { exact: true }).fill('20')
  await page.getByLabel('Sort by', { exact: true }).selectOption('price_desc')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('link', { name: `Current pickup → ${destination}` })).toBeVisible()
  release()
  await completed
  await expect(page.getByRole('link', { name: `Outdated pickup → ${destination}` })).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('1 trip found')
})
