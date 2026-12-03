// us11 - small helpers for profiles and ratings, kept out of the pages so they can be unit tested.
// YEARS matches the list the server accepts (server/ratingRules.js)
export const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year+', 'Graduate']
// "4.5 star, 2 ratings", or "No ratings yet"
export function ratingSummary(average, count) {
  if (!count) return 'No ratings yet'
  return `${average.toFixed(1)} ★ · ${count} ${count === 1 ? 'rating' : 'ratings'}`
}

// "★★★★☆" for 4 stars
export function starText(stars) {
  return '★'.repeat(stars) + '☆'.repeat(5 - stars)
}
// "Computer Science · 2nd year", either part optional
export function majorAndYear({ major, year }) {
  return [major, year].filter(Boolean).join(' · ')
}