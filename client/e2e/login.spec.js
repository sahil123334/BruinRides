import { test, expect } from '@playwright/test'

// User Story 1: log in with a UCLA Google account.
// Google's sign-in script is replaced with a fake one, so these tests never
// talk to Google. The server side is covered in server/test/auth.test.js.

const JOE = { id: 1, name: 'Joe Bruin', email: 'joe@g.ucla.edu', picture: null }

// Fake Google Identity Services: renders a plain "Sign in with Google" button
// that signs in with whatever credential the test put in window.fakeCredential.
const FAKE_GOOGLE_SCRIPT = `
  window.google = { accounts: { id: {
    initialize(options) { window.googleOptions = options },
    renderButton(element) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = 'Sign in with Google'
      button.onclick = () => window.googleOptions.callback({ credential: window.fakeCredential || 'joe-token' })
      element.appendChild(button)
    },
    disableAutoSelect() {},
  } } }
`

async function asGuest(page) {
  await page.route('**/gsi/client', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: FAKE_GOOGLE_SCRIPT }),
  )
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 401, json: { error: 'Please sign in first' } }),
  )
  // The e2e server runs with DEMO_AUTH=1; hide its demo user to act as a real guest.
  await page.route('**/api/me', (route) => route.fulfill({ status: 401, json: { error: 'Not signed in.' } }))
}

const header = (page) => page.locator('.site-header')

test('a guest sees a Sign in with Google button in the header', async ({ page }) => {
  await asGuest(page)

  await page.goto('/trips')

  await expect(header(page).getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
})

test('signing in with a UCLA account shows the student name and Log out', async ({ page }) => {
  await asGuest(page)
  let sentCredential
  await page.route('**/api/auth/google', (route) => {
    sentCredential = route.request().postDataJSON().credential
    return route.fulfill({ json: { user: JOE } })
  })
  await page.goto('/trips')

  await header(page).getByRole('button', { name: 'Sign in with Google' }).click()

  expect(sentCredential).toBe('joe-token')
  await expect(header(page).getByText('Joe Bruin', { exact: true })).toBeVisible()
  await expect(header(page).getByRole('button', { name: 'Log out' })).toBeVisible()
})

test('a non-UCLA account sees "not a valid UCLA email"', async ({ page }) => {
  await asGuest(page)
  await page.route('**/api/auth/google', (route) =>
    route.fulfill({ status: 403, json: { error: 'not a valid UCLA email' } }),
  )
  await page.goto('/trips')
  await page.evaluate(() => {
    window.fakeCredential = 'gmail-token'
  })

  await header(page).getByRole('button', { name: 'Sign in with Google' }).click()

  await expect(page.getByRole('alert')).toHaveText('not a valid UCLA email')
  await expect(header(page).getByRole('button', { name: 'Log out' })).toHaveCount(0)
})

test('a signed-in student stays signed in after a refresh', async ({ page }) => {
  await asGuest(page)
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: JOE } }))

  await page.goto('/trips')
  await page.reload()

  await expect(header(page).getByText('Joe Bruin', { exact: true })).toBeVisible()
})

test('logging out returns to the Sign in with Google button', async ({ page }) => {
  await asGuest(page)
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: JOE } }))
  let loggedOut = false
  await page.route('**/api/auth/logout', (route) => {
    loggedOut = true
    return route.fulfill({ status: 204 })
  })
  await page.goto('/trips')

  await header(page).getByRole('button', { name: 'Log out' }).click()

  await expect.poll(() => loggedOut).toBe(true)
  await expect(header(page).getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
})

// --- Pages that need a logged-in student ---

const PAGES_THAT_NEED_LOGIN = [
  ['/trips/new', 'Sign in to post a trip'],
  ['/ride-requests/new', 'Sign in to request a ride'],
  ['/dashboard', 'Sign in to see your trips'],
  ['/notifications', 'Sign in to see your notifications'],
  ['/trips/1/edit', 'Sign in to edit your trip'],
]

for (const [path, heading] of PAGES_THAT_NEED_LOGIN) {
  test(`a guest opening ${path} gets "${heading}" with a sign-in button`, async ({ page }) => {
    await asGuest(page)

    await page.goto(path)

    const prompt = page.locator('.login-prompt')
    await expect(prompt.getByRole('heading', { name: heading })).toBeVisible()
    await expect(prompt.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
  })
}

test('signing in from the prompt shows the Post a trip form without a reload', async ({ page }) => {
  await asGuest(page)
  await page.route('**/api/auth/google', (route) => route.fulfill({ json: { user: JOE } }))
  await page.goto('/trips/new')

  await page.locator('.login-prompt').getByRole('button', { name: 'Sign in with Google' }).click()

  await expect(page.getByLabel('Starting point')).toBeVisible()
  await expect(page.locator('.login-prompt')).toHaveCount(0)
})
