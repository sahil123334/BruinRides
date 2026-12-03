import { test, expect } from '@playwright/test'

// Inputs represent Los Angeles time even when the rider's browser is elsewhere.
test.use({ timezoneId: 'America/New_York' })

async function openForm(page) {
  await page.goto('/ride-requests/new')
  await expect(page.getByRole('heading', { name: 'Post a ride request', exact: true })).toBeVisible()
}

async function fillForm(page, destination = 'US10 Form Airport') {
  await page.getByLabel('Destination', { exact: false }).fill(destination)
  await page.getByLabel('Earliest departure', { exact: false }).fill('2099-06-02T14:00')
  await page.getByLabel('Latest departure', { exact: false }).fill('2099-06-02T16:00')
}

async function expectValues(page, destination = 'US10 Form Airport') {
  await expect(page.getByLabel('Destination', { exact: false })).toHaveValue(destination)
  await expect(page.getByLabel('Earliest departure', { exact: false })).toHaveValue('2099-06-02T14:00')
  await expect(page.getByLabel('Latest departure', { exact: false })).toHaveValue('2099-06-02T16:00')
}

test('a rider posts a real ride request and returns to request browsing with confirmation', async ({ page, request }) => {
  await openForm(page)
  await expect(page.getByText(/Los Angeles/)).toBeVisible()
  const destination = 'US10 Posted Request Airport'
  await fillForm(page, destination)
  const responsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname === '/api/ride-requests' && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
  const response = await responsePromise
  expect(response.status()).toBe(201)
  const created = await response.json()
  expect(created.destination).toBe(destination)
  expect(created.earliest_departure).toBe('2099-06-02T21:00:00.000Z')
  expect(created.latest_departure).toBe('2099-06-02T23:00:00.000Z')

  await expect(page).toHaveURL(/\/trips\?view=requests$/)
  await expect(page.getByText('Ride request posted.', { exact: true })).toBeVisible()
  const firstResult = page.getByRole('list', { name: 'Ride requests' }).getByRole('listitem').first()
  await expect(firstResult.getByRole('heading', { name: destination })).toBeVisible()
  await expect(firstResult.getByText('Your new request')).toBeVisible()
  const search = await request.get(`/api/ride-requests?destination=${encodeURIComponent(destination)}`)
  expect(search.status()).toBe(200)
  expect(await search.json()).toEqual([created])
})

test('an empty ride request shows inline errors without submitting', async ({ page }) => {
  let submissions = 0
  await page.route('**/api/ride-requests', async (route) => {
    if (route.request().method() === 'POST') submissions += 1
    await route.continue()
  })
  await openForm(page)
  await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
  for (const label of ['Destination', 'Earliest departure', 'Latest departure']) {
    await expect(page.getByLabel(label, { exact: false })).toHaveAttribute('aria-invalid', 'true')
  }
  expect(submissions).toBe(0)
  await expect(page).toHaveURL(/\/ride-requests\/new$/)
})

test('a reversed ride request window is rejected before submitting', async ({ page }) => {
  let submissions = 0
  await page.route('**/api/ride-requests', async (route) => {
    if (route.request().method() === 'POST') submissions += 1
    await route.continue()
  })
  await openForm(page)
  await fillForm(page)
  await page.getByLabel('Latest departure', { exact: false }).fill('2099-06-02T13:00')
  await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
  await expect(page.getByLabel('Latest departure', { exact: false })).toHaveAttribute('aria-invalid', 'true')
  expect(submissions).toBe(0)
})

test('a signed-out submission explains that sign-in is required and keeps the form values', async ({ page }) => {
  await page.route('**/api/ride-requests', (route) => route.fulfill({
    status: 401, json: { error: 'Sign in to post a ride request.' },
  }))
  await openForm(page)
  await fillForm(page)
  await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Sign in to post a ride request.')
  await expect(page).toHaveURL(/\/ride-requests\/new$/)
  await expectValues(page)
  await expect(page.getByRole('button', { name: 'Post ride request', exact: true })).toBeEnabled()
})

test('server validation errors appear beside the corresponding ride request field', async ({ page }) => {
  await page.route('**/api/ride-requests', (route) => route.fulfill({
    status: 400, json: { errors: { latest_departure: 'Choose a later departure.' } },
  }))
  await openForm(page)
  await fillForm(page)
  await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
  const latest = page.getByLabel('Latest departure', { exact: false })
  await expect(latest).toHaveAttribute('aria-invalid', 'true')
  await expect(latest).toHaveAccessibleDescription('Enter your departure window in Los Angeles time. Choose a later departure.')
  await expectValues(page)
})

test('a server failure preserves the ride request so the rider can retry', async ({ page }) => {
  await page.route('**/api/ride-requests', (route) => route.fulfill({
    status: 500, json: { error: 'Unable to post your ride request. Please try again.' },
  }))
  await openForm(page)
  await fillForm(page, 'US10 Retry Request Airport')
  await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Unable to post your ride request')
  await expectValues(page, 'US10 Retry Request Airport')
  await page.unroute('**/api/ride-requests')
  await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
  await expect(page).toHaveURL(/\/trips\?view=requests$/)
  await expect(page.getByText('Ride request posted.', { exact: true })).toBeVisible()
})

test('the ride request submit button is disabled while posting', async ({ page }) => {
  let release
  const pending = new Promise((resolve) => { release = resolve })
  await page.route('**/api/ride-requests', async (route) => {
    await pending
    await route.fulfill({ status: 500, json: { error: 'Please try again.' } })
  })
  try {
    await openForm(page)
    await fillForm(page)
    await page.getByRole('button', { name: 'Post ride request', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Posting...', exact: true })).toBeDisabled()
    release()
    await expect(page.getByRole('alert')).toContainText('Please try again.')
    await expect(page.getByRole('button', { name: 'Post ride request', exact: true })).toBeEnabled()
  } finally {
    release()
  }
})
