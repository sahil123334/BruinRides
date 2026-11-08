// Small fetch wrapper for the BruinRides API. In dev, Vite proxies /api to the Express server.

export async function apiGet(path) {
  const res = await fetch(`/api${path}`)
  const body = await res.json().catch(() => null)

  if (!res.ok) {
    const error = new Error(body?.error || `Request failed (${res.status})`)
    error.status = res.status
    throw error
  }
  return body
}

export function getTrip(id) {
  return apiGet(`/trips/${id}`)
}
