import { test, expect } from '@playwright/test'

test('a posted trip can be searched, opened, and revisited through browser history', async ({ page }) => {
  await page.goto('/trips/new')
  await page.getByLabel('Starting point').fill('UCLA')
  await page.getByLabel('Destination').fill('LAX Terminal 3')
  await page.getByLabel('Departure date and time').fill('2099-06-02T14:00')
  await page.getByLabel('Open seats').fill('3')
  await page.getByLabel('Price per seat').fill('15')
  await page.getByRole('button', { name: 'Post trip', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Trip posted' })).toBeVisible()
  await page.getByRole('link', { name: 'Browse trips' }).click()
  await page.getByLabel('Destination').fill('lax')
  await page.getByLabel('Departure date').fill('2099-06-02')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page).toHaveURL(/destination=lax&date=2099-06-02/)
  await expect(page.getByRole('status')).toHaveText('1 trip found')
  await expect(page.getByText('3 seats available · $15.00 per seat')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Destination')).toHaveValue('lax')
  await page.getByRole('link', { name: 'View trip from UCLA to LAX Terminal 3' }).click()
  await expect(page.getByRole('heading', { name: 'UCLA → LAX Terminal 3' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to results' }).click()
  await expect(page).toHaveURL(/destination=lax&date=2099-06-02/)
  await expect(page.getByLabel('Departure date')).toHaveValue('2099-06-02')
  await expect(page.getByRole('status')).toHaveText('1 trip found')
  await page.getByLabel('Destination').fill('No matching destination')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('status')).toContainText('No trips found')
  await page.getByRole('link', { name: 'Clear filters' }).click()
  await expect(page.getByLabel('Destination')).toHaveValue('')
  await expect(page.getByLabel('Departure date')).toHaveValue('')
  await expect(page.getByRole('list', { name: 'Available trips' })).toBeVisible()
  await page.getByLabel('Destination').fill('Unsubmitted filter')
  await page.getByRole('link', { name: 'Clear filters' }).click()
  await expect(page.getByLabel('Destination')).toHaveValue('')
})

test('shows loading and a recoverable server error rather than an empty result', async ({ page }) => {
  let release
  const pending = new Promise((resolve) => { release = resolve })
  await page.route('**/api/trips', async (route) => {
    await pending
    await route.fulfill({ status: 500, json: { error: 'Server error' } })
  })
  await page.goto('/trips')
  await expect(page.getByRole('status')).toHaveText('Loading trips...')
  release()
  await expect(page.getByRole('alert')).toContainText('Could not load trips')
  await expect(page.getByText('No trips found', { exact: false })).toHaveCount(0)
  await page.unroute('**/api/trips')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('list', { name: 'Available trips' })).toBeVisible()
})

test('a changed search discards an older pending response', async ({ page }) => {
  let release
  let finish
  const pending = new Promise((resolve) => { release = resolve })
  const completed = new Promise((resolve) => { finish = resolve })
  await page.route('**/api/trips?destination=old', async (route) => {
    await pending
    await route.fulfill({ json: [{ id: 999, origin: 'Old result', destination: 'Old destination', departure_time: '2099-06-03T12:00:00Z', seats_available: 1, price: 5 }] })
    finish()
  })
  await page.goto('/trips?destination=old')
  await expect(page.getByRole('status')).toHaveText('Loading trips...')
  await page.getByLabel('Destination').fill('No matching destination')
  await page.getByRole('button', { name: 'Search trips' }).click()
  await expect(page.getByRole('status')).toContainText('No trips found')
  release()
  await completed
  await expect(page.getByText('Old result', { exact: false })).toHaveCount(0)
})
