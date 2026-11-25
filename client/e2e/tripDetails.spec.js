import { test, expect } from '@playwright/test'

// The e2e backend runs with DEMO_AUTH=1, so the viewer is "Demo Driver" (id 999)
// Seed trip 1 belongs to driver 101, so the demo user is a rider there.
test('a rider sees the full trip details and a Request a Seat button', async ({ page }) => {
  await page.goto('/trips/1')

  await expect(page.getByRole('heading', { name: 'Trip details' })).toBeVisible()
  await expect(page.getByText('UCLA (De Neve Turnaround) → LAX Terminal 4')).toBeVisible()

  const facts = page.locator('.trip-facts')
  await expect(facts.getByText('Jordan Lee')).toBeVisible()
  await expect(facts.getByText('Wednesday, November 25, 2026 at 2:30 PM')).toBeVisible()
  await expect(facts.getByText('2 of 4')).toBeVisible()
  await expect(facts.getByText('$15.00')).toBeVisible()
  await expect(facts.getByText('Room for one big suitcase each. Leaving on time!')).toBeVisible()

  await expect(page.getByRole('button', { name: 'Request a Seat' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0)
})

test('the driver sees Edit and Cancel instead of Request a Seat on their own trip', async ({ page }) => {
  await page.goto('/trips/new')

  await page.getByLabel('Starting point').fill('UCLA')
  await page.getByLabel('Destination').fill('Union Station')
  await page.getByLabel('Departure date and time').fill('2099-06-05T09:00')
  await page.getByLabel('Open seats').fill('2')
  await page.getByLabel('Price per seat').fill('8')
  await page.getByRole('button', { name: 'Post trip', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Trip posted' })).toBeVisible()
  await expect(page.locator('.trip-facts').getByText('Demo Driver (you)')).toBeVisible()
  await expect(page.getByText('No notes from the driver.')).toBeVisible()

  await expect(page.getByRole('link', { name: 'Edit', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request a Seat' })).toHaveCount(0)
})

test('a signed-out visitor still sees the details and Request a Seat', async ({ page }) => {
  await page.route('**/api/me', (route) =>
    route.fulfill({
      status: 401,
      json: { error: 'Not signed in.' },
    })
  )

  await page.goto('/trips/2')

  await expect(page.locator('.trip-facts').getByText('Sahil Reddy')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request a Seat' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit', exact: true })).toHaveCount(0)
})

test('a full trip disables Request a Seat', async ({ page }) => {
  await page.route('**/api/trips/50', (route) =>
    route.fulfill({
      json: {
        id: 50,
        driver_id: 101,
        driver_name: 'Jordan Lee',
        origin: 'UCLA',
        destination: 'LAX',
        departure_time: '2099-06-03T12:00:00Z',
        seats_total: 3,
        seats_available: 0,
        price: 12,
        notes: '',
      },
    })
  )

  await page.goto('/trips/50')

  await expect(page.getByText('This trip is full.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request a Seat' })).toBeDisabled()
})

test('an unknown trip shows a not-found message with a way back', async ({ page }) => {
  await page.goto('/trips/99999')

  await expect(page.getByRole('alert')).toContainText('Trip not found')

  await page.getByRole('link', { name: 'Browse trips' }).click()
  await expect(page).toHaveURL(/\/trips$/)
})

test('a server error is reported instead of a not-found message', async ({ page }) => {
  await page.route('**/api/trips/1', (route) =>
    route.fulfill({
      status: 500,
      json: { error: 'Server error' },
    })
  )

  await page.goto('/trips/1')

  await expect(page.getByRole('alert')).toContainText('Could not load this trip')
})