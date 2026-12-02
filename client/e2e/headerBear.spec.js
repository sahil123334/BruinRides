import { test, expect } from '@playwright/test'

// The driving bear sits next to the BruinRides logo. It's decorative (alt=""),
// drives in once on page load, and people who prefer reduced motion get a still image.

const bear = (page) => page.locator('.site-header img[src*="bear-driving"]')

test('the header shows the driving bear next to the logo as a decorative image', async ({ page }) => {
  await page.goto('/trips')

  await expect(bear(page)).toBeVisible()
  await expect(bear(page)).toHaveAttribute('alt', '')
  expect(await bear(page).evaluate((img) => img.currentSrc)).toContain('bear-driving.gif')
})

test('the bear drives in when motion is allowed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  await page.goto('/trips')

  await expect(bear(page)).toBeVisible()
  expect(await bear(page).evaluate((img) => getComputedStyle(img).animationName)).not.toBe('none')
})

test('with reduced motion the bear is a still image that does not drive in', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })

  await page.goto('/trips')

  await expect(bear(page)).toBeVisible()
  expect(await bear(page).evaluate((img) => img.currentSrc)).toContain('bear-driving-still')
  expect(await bear(page).evaluate((img) => getComputedStyle(img).animationName)).toBe('none')
})
