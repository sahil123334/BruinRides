import { test, expect } from '@playwright/test'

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

async function requestSeat(page, userId, tripId) {
  await actAs(page, userId)
  await page.goto(`/trips/${tripId}`)
  await page.getByRole('button', { name: 'Request a Seat' }).click()
  await expect(page.getByRole('button', { name: 'Withdraw request' })).toBeVisible()
}

test('drivers accept or decline pending requests from My trips', async ({ page }) => {
  const tripId = await postTrip(page, 'US6 Decisions Airport')
  await requestSeat(page, '201', tripId)
  await requestSeat(page, '202', tripId)

  await actAs(page, null)
  await page.goto('/dashboard')
  const myTrip = page.getByRole('list', { name: "Trips you're driving" })
    .getByRole('listitem', { name: 'UCLA → US6 Decisions Airport' })
  await expect(myTrip).toContainText('2 pending requests:')

  const rider201 = myTrip.locator('.request-list li').filter({ hasText: 'Demo User 201' })
  await rider201.getByRole('button', { name: 'Accept' }).click()
  await expect(myTrip).toContainText('2 of 3 seats open')
  await expect(myTrip).toContainText('1 accepted')
  await expect(myTrip).not.toContainText('Demo User 201')

  const rider202 = myTrip.locator('.request-list li').filter({ hasText: 'Demo User 202' })
  await rider202.getByRole('button', { name: 'Decline' }).click()
  await expect(myTrip).toContainText('No pending requests.')
  await expect(myTrip).toContainText('2 of 3 seats open')

  await actAs(page, '201')
  await page.goto('/dashboard')
  await expect(page.getByText('Request: Accepted')).toBeVisible()
  await page.goto(`/trips/${tripId}`)
  await expect(page.getByRole('button', { name: 'Seat confirmed' })).toBeVisible()
  await page.goto('/notifications')
  await expect(page.getByText('Your seat request on UCLA → US6 Decisions Airport was accepted.')).toBeVisible()

  await actAs(page, '202')
  await page.goto('/dashboard')
  await expect(page.getByText('Request: Declined')).toBeVisible()
  await page.goto(`/trips/${tripId}`)
  await expect(page.getByRole('button', { name: 'Request declined' })).toBeVisible()
  await page.goto('/notifications')
  await expect(page.getByText('Your seat request on UCLA → US6 Decisions Airport was declined.')).toBeVisible()
})

test('My trips refreshes request status while the page is visible', async ({ page }) => {
  let reads = 0
  await page.route('**/api/me/trips', (route) => {
    reads += 1
    const request = {
      id: 91,
      trip_id: 90,
      rider_id: 999,
      rider_name: 'Demo Driver',
      status: reads <= 2 ? 'pending' : 'accepted',
      created_at: '2099-01-01T00:00:00.000Z',
    }
    return route.fulfill({
      json: {
        driving: [],
        riding: [{
          request,
          trip: {
            id: 90,
            driver_id: 101,
            driver_name: 'Trip Driver',
            origin: 'UCLA',
            destination: 'LAX',
            departure_time: '2099-07-01T10:00:00-07:00',
            seats_total: 3,
            seats_available: 2,
            status: 'upcoming',
          },
        }],
      },
    })
  })

  await page.goto('/dashboard')
  await expect(page.getByText('Request: Pending')).toBeVisible()
  await expect(page.getByText('Request: Accepted')).toBeVisible({ timeout: 7000 })
  expect(reads).toBeGreaterThan(2)
})

test('an open trip detail refreshes the rider request status while visible', async ({ page }) => {
  let reads = 0
  await page.route(/\/api\/trips\/90$/, (route) => route.fulfill({
    json: {
      id: 90,
      driver_id: 101,
      driver_name: 'Trip Driver',
      origin: 'UCLA',
      destination: 'LAX',
      departure_time: '2099-07-01T10:00:00-07:00',
      seats_total: 3,
      seats_available: 2,
      price: 12,
      notes: '',
    },
  }))
  await page.route(/\/api\/me$/, (route) => route.fulfill({ json: { id: 999, name: 'Demo Driver' } }))
  await page.route(/\/api\/trips\/90\/seat-requests\/mine$/, (route) => {
    reads += 1
    return route.fulfill({
      json: {
        id: 91,
        trip_id: 90,
        rider_id: 999,
        rider_name: 'Demo Driver',
        status: reads <= 2 ? 'pending' : 'accepted',
        created_at: '2099-01-01T00:00:00.000Z',
      },
    })
  })

  await page.goto('/trips/90')
  await expect(page.getByRole('button', { name: 'Withdraw request' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Seat confirmed' })).toBeVisible({ timeout: 7000 })
  expect(reads).toBeGreaterThan(2)
})
