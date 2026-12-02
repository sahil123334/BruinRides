import { test, expect } from '@playwright/test'

// Trip cards on Find a ride show date, seats and price together on one line.
// Times are marked PT like everywhere else in the app (see tripTimeZone.spec.js).

test('a trip card shows date, seats and price on one line', async ({ page }) => {
  const destination = 'Trip Card Meta Line Airport'
  await page.goto('/trips/new')
  await page.getByLabel('Starting point').fill('UCLA')
  await page.getByLabel('Destination').fill(destination)
  await page.getByLabel('Departure date and time').fill('2099-06-02T14:00')
  await page.getByLabel('Open seats').fill('2')
  await page.getByLabel('Price per seat').fill('9.5')
  await page.getByRole('button', { name: 'Post trip', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Trip posted' })).toBeVisible()

  await page.goto(`/trips?destination=${encodeURIComponent(destination)}`)

  const card = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: `UCLA → ${destination}` }) })
  await expect(card.getByText('Jun 2, 2099, 2:00 PM PT · 2 seats available · $9.50 per seat', { exact: true })).toBeVisible()
  await expect(card).not.toContainText('(Los Angeles)')
})
