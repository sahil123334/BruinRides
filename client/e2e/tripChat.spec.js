import { test, expect } from '@playwright/test'

test('long chats open at the latest message and preserve the reader’s scroll position', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const message = (id) => ({
    id,
    sender_name: 'Demo Driver',
    created_at: '2099-06-02T23:00:00.000Z',
    message: `Chat message ${id}`,
  })
  const messages = Array.from({ length: 24 }, (_, index) => message(index + 1))
  await page.route('**/api/trips/1/chat/messages', (route) => route.fulfill({ json: { messages } }))
  await page.goto('/trips/1/chat')

  const list = page.getByRole('list', { name: 'Chat messages' })
  const distanceFromBottom = () => list.evaluate((element) =>
    element.scrollHeight - element.scrollTop - element.clientHeight)
  await expect.poll(distanceFromBottom).toBeLessThan(2)
  await expect(page.getByRole('button', { name: 'Send' })).toBeInViewport()

  await list.evaluate((element) => { element.scrollTop = 0 })
  const jump = page.getByRole('button', { name: 'Jump to latest' })
  await expect(jump).toBeVisible()
  messages.push(message(25))
  await expect(list.getByText('Chat message 25', { exact: true })).toBeAttached()
  expect(await list.evaluate((element) => element.scrollTop)).toBe(0)

  await jump.click()
  await expect.poll(distanceFromBottom).toBeLessThan(2)
  messages.push(message(26))
  await expect(list.getByText('Chat message 26', { exact: true })).toBeAttached()
  await expect.poll(distanceFromBottom).toBeLessThan(2)
})

async function actAs(page, userId) {
  await page.goto('/trips')
  await page.evaluate((id) => {
    if (id) localStorage.setItem('demoUserId', id)
    else localStorage.removeItem('demoUserId')
  }, userId)
}

async function postTrip(page, destination) {
  await actAs(page, null)
  await page.goto('/trips/new')
  await page.getByLabel('Starting point').fill('UCLA')
  await page.getByLabel('Destination').fill(destination)
  await page.getByLabel('Departure date and time').fill('2099-07-01T10:00')
  await page.getByLabel('Open seats').fill('3')
  await page.getByLabel('Price per seat').fill('12')
  await page.getByRole('button', { name: 'Post trip', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Trip posted' })).toBeVisible()
  return page.url().match(/\/trips\/(\d+)/)[1]
}

async function requestAndAcceptSeat(driverPage, riderPage, tripId, destination) {
  await actAs(riderPage, '201')
  await riderPage.goto(`/trips/${tripId}`)
  await riderPage.getByRole('button', { name: 'Request a Seat' }).click()
  await expect(riderPage.getByRole('button', { name: 'Withdraw request' })).toBeVisible()

  await actAs(driverPage, null)
  await driverPage.goto('/dashboard')
  // the exact card for this test's trip, since earlier tests leave other trips on the dashboard
  const myTrip = driverPage.getByRole('list', { name: "Trips you're driving" })
    .getByRole('listitem', { name: `UCLA → ${destination}` })
  await myTrip.getByRole('button', { name: 'Accept' }).click()
  await expect(myTrip).toContainText('1 accepted')
  return myTrip
}

test('the driver and accepted rider see messages within two seconds with sender and time', async ({ page, browser }) => {
  const riderContext = await browser.newContext({
    baseURL: 'http://127.0.0.1:5174',
    timezoneId: 'America/Los_Angeles',
  })
  const riderPage = await riderContext.newPage()

  try {
    // unique destination so this card can't collide with any other trip on the dashboard
    const destination = `Chat Test Airport ${Date.now()}`
    const tripId = await postTrip(page, destination)
    const myTrip = await requestAndAcceptSeat(page, riderPage, tripId, destination)

    await myTrip.getByRole('link', { name: 'Open trip chat' }).click()
    await expect(page).toHaveURL(new RegExp(`/trips/${tripId}/chat$`))
    await expect(page.getByRole('heading', { name: 'Trip chat' })).toBeVisible()

    await riderPage.goto(`/trips/${tripId}/chat`)
    await expect(riderPage.getByRole('heading', { name: 'Trip chat' })).toBeVisible()

    await page.getByRole('textbox', { name: 'Message' }).fill('Meet at the UCLA sign.')
    await page.getByRole('button', { name: 'Send' }).click()
    const driverMessage = riderPage.getByRole('list', { name: 'Chat messages' })
      .getByRole('listitem').filter({ hasText: 'Meet at the UCLA sign.' })
    await expect(driverMessage).toBeVisible({ timeout: 1900 })
    await expect(driverMessage).toContainText('Demo Driver')
    await expect(driverMessage.locator('time')).toHaveAttribute('datetime')

    await riderPage.getByRole('textbox', { name: 'Message' }).fill('I will be there in two minutes.')
    await riderPage.getByRole('button', { name: 'Send' }).click()
    const riderMessage = page.getByRole('list', { name: 'Chat messages' })
      .getByRole('listitem').filter({ hasText: 'I will be there in two minutes.' })
    await expect(riderMessage).toBeVisible({ timeout: 1900 })
    await expect(riderMessage).toContainText('Demo User 201')
    await expect(riderMessage.locator('time')).toHaveAttribute('datetime')
    const ownMessage = page.getByRole('listitem').filter({ hasText: 'Meet at the UCLA sign.' })
    await expect(ownMessage.getByText('You', { exact: true })).toBeVisible()
    expect((await ownMessage.boundingBox()).x).toBeGreaterThan((await riderMessage.boundingBox()).x)

    await riderPage.reload()
    await expect(riderPage.getByText('Meet at the UCLA sign.')).toBeVisible()
    await expect(riderPage.getByText('I will be there in two minutes.')).toBeVisible()
  } finally {
    await riderContext.close()
  }
})

test('a rider who has not been accepted cannot open the trip chat', async ({ page }) => {
  const tripId = await postTrip(page, 'Private Chat Airport')

  await actAs(page, '202')
  await page.goto(`/trips/${tripId}/chat`)
  await expect(page.getByRole('alert')).toHaveText(
    'Only the driver and accepted riders can access this trip\'s chat.',
  )
})
