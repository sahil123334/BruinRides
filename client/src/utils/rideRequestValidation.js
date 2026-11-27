import { parseLosAngelesTime } from './losAngelesTime.js'

export function validateRideRequestForm(values) {
  const errors = {}
  const destination = values.destination.trim()
  const earliest = parseLosAngelesTime(values.earliest_departure)
  const latest = parseLosAngelesTime(values.latest_departure)

  if (!destination || destination.length > 120) {
    errors.destination = 'Enter a destination (up to 120 characters).'
  }
  if (!earliest || earliest.getTime() <= Date.now()) {
    errors.earliest_departure = 'Choose a valid future start date and time in Los Angeles.'
  }
  if (!latest) {
    errors.latest_departure = 'Choose a valid end date and time in Los Angeles.'
  } else if (earliest && latest.getTime() <= earliest.getTime()) {
    errors.latest_departure = 'Choose an end time after the start time.'
  }

  if (Object.keys(errors).length > 0) return { errors }

  return {
    errors,
    payload: {
      destination,
      earliest_departure: earliest.toISOString(),
      latest_departure: latest.toISOString(),
    },
  }
}
