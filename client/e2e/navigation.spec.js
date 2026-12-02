import { test, expect } from '@playwright/test'

// The main nav marks the page you're on with aria-current="page" (styled as an underline).

const nav = (page) => page.getByRole('navigation', { name: 'Main navigation' })

const NAV_PAGES = [
  ['/trips', 'Find a ride'],
  ['/trips/new', 'Post a trip'],
  ['/ride-requests/new', 'Request a ride'],
  ['/dashboard', 'My trips'],
]

for (const [path, linkName] of NAV_PAGES) {
  test(`on ${path} only "${linkName}" is marked as the current page`, async ({ page }) => {
    await page.goto(path)

    await expect(nav(page).getByRole('link', { name: linkName, exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(nav(page).locator('a[aria-current="page"]')).toHaveCount(1)
  })
}
