import { test, expect } from '@playwright/test'

// Empty searches and the 404 page point to a next step instead of a dead end.
// Links are looked up inside <main> so the header nav links don't count.

const main = (page) => page.getByRole('main')

test('a trip search with no matches suggests posting a ride request', async ({ page }) => {
  await page.goto('/trips?destination=EmptyStateNoMatchingTrip')

  await expect(page.getByRole('status')).toContainText('No trips found')
  await expect(main(page).getByRole('link', { name: 'Post a ride request', exact: true })).toHaveAttribute('href', '/ride-requests/new')
})

test('a ride request search with no matches suggests posting a trip', async ({ page }) => {
  await page.goto('/trips?view=requests&destination=EmptyStateNoMatchingRequest')

  await expect(page.getByRole('status')).toContainText('No ride requests found')
  await expect(main(page).getByRole('link', { name: 'Post a trip', exact: true })).toHaveAttribute('href', '/trips/new')
})

test('an unknown page links back to Find a ride', async ({ page }) => {
  await page.goto('/no-such-page')

  await expect(main(page)).toContainText('Page not found')
  await expect(main(page).getByRole('link', { name: 'Find a ride', exact: true })).toHaveAttribute('href', '/trips')
})
