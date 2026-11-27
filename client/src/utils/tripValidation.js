import { parseLosAngelesTime } from './losAngelesTime.js'

export function validateTripForm(values, { losAngelesTime = false } = {}) {
  const errors = {}
  const origin = values.origin.trim()
  const destination = values.destination.trim()
  const notes = values.notes.trim()

  if (!origin || origin.length > 120) {
    errors.origin = 'Enter a starting point (up to 120 characters).'
  }
  if (!destination || destination.length > 120) {
    errors.destination = 'Enter a destination (up to 120 characters).'
  }

  const departureDate = losAngelesTime
    ? parseLosAngelesTime(values.departure_time) : new Date(values.departure_time)
  if (!values.departure_time || !departureDate || Number.isNaN(departureDate.getTime()) || departureDate.getTime() <= Date.now()) {
    errors.departure_time = 'Choose a valid future departure date and time.'
  }

  const seats = Number(values.seats_total)
  if (!/^[1-7]$/.test(values.seats_total)) {
    errors.seats_total = 'Enter a whole number of seats from 1 to 7.'
  }

  const price = Number(values.price)
  if (!/^\d+(?:\.\d{1,2})?$/.test(values.price) || price < 0 || price > 100) {
    errors.price = 'Enter a price from $0 to $100, with at most 2 decimal places.'
  }

  if (notes.length > 1000) {
    errors.notes = 'Keep notes under 1,000 characters.'
  }

  if (Object.keys(errors).length > 0) return { errors }

  return {
    errors,
    payload: {
      origin,
      destination,
      departure_time: departureDate.toISOString(),
      seats_total: seats,
      price,
      notes,
    },
  }
}
