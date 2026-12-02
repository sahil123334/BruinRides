import { test, expect } from '@playwright/test'

test.use({ timezoneId: 'America/New_York' })

test('a trip posted from New York uses Pacific Time for departure', async ({ page }) => {
  await page.goto('/trips/new')
  await page.getByLabel('Starting point').fill('UCLA')
  await page.getByLabel('Destination').fill('Pacific Time test destination')
  await page.getByLabel('Departure date and time (Pacific Time)').fill('2099-06-02T16:00')
  await page.getByLabel('Open seats').fill('3')
  await page.getByLabel('Price per seat').fill('15')
  await page.getByRole('button', { name: 'Post trip', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Trip posted' })).toBeVisible()
  await expect(page.getByText(/4:00 PM PT/)).toBeVisible()
})
