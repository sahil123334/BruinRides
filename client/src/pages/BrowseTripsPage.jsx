import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom'

const departureFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short',
})

function SearchResults({ query, requestsView, onRetry, clearFilters, resultsSearch, postedRequestId }) {
  const [result, setResult] = useState({ items: null, error: '' })
  const endpoint = requestsView ? '/api/ride-requests' : '/api/trips'
  const noun = requestsView ? 'ride request' : 'trip'
  const failureMessage = `Could not load ${noun}s. Please try again.`

  useEffect(() => {
    const controller = new AbortController()
    fetch(`${endpoint}${query ? `?${query}` : ''}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 400) {
            const { errors } = await response.json()
            const message = Object.values(errors || {}).join(' ') || 'Check your search filters, then search again.'
            throw new Error(message, { cause: 400 })
          }
          throw new Error(failureMessage)
        }
        return response.json()
      })
      .then((items) => {
        if (!controller.signal.aborted) setResult({ items, error: '' })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({ items: null, error: error.cause === 400
            ? error.message : failureMessage })
        }
      })
    return () => controller.abort()
  }, [query, endpoint, failureMessage])

  function resultsHeader(message, role = 'status') {
    return (
      <div className="browse-results-header">
        <p role={role}>{message}</p>
        {clearFilters}
      </div>
    )
  }

  if (result.error) return (
    <div>
      {resultsHeader(result.error, 'alert')}
      <button type="button" className="primary-button" onClick={onRetry}>Try again</button>
    </div>
  )
  if (!result.items) return resultsHeader(`Loading ${noun}s...`)
  if (result.items.length === 0) return (
    <>
      {resultsHeader(`No ${noun}s found. Try different search filters.`)}
      <p className="muted">
        {requestsView
          ? <>Driving somewhere? <Link className="secondary-link" to="/trips/new">Post a trip</Link></>
          : <>Nobody driving there yet? <Link className="secondary-link" to="/ride-requests/new">Post a ride request</Link> and drivers can offer you a seat.</>}
      </p>
    </>
  )

  const postedRequest = result.items.find((item) => item.id === postedRequestId)
  const items = postedRequest
    ? [postedRequest, ...result.items.filter((item) => item.id !== postedRequestId)]
    : result.items

  return (
    <>
      {resultsHeader(`${result.items.length} ${noun}${result.items.length === 1 ? '' : 's'} found`)}
      <ul className="trip-list" aria-label={requestsView ? 'Ride requests' : 'Available trips'}>
        {items.map((item) => (
          <li key={item.id} className="trip-summary">
            {requestsView ? (
              <>
                <h2>{item.destination}</h2>
                {item.id === postedRequestId && <p className="muted">Your new request</p>}
                <p>Departure window: <time dateTime={item.earliest_departure}>{departureFormat.format(new Date(item.earliest_departure))}</time>
                  {' – '}<time dateTime={item.latest_departure}>{departureFormat.format(new Date(item.latest_departure))}</time> (Los Angeles)</p>
                <p><Link className="secondary-link" to={`/trips/new?ride_request=${item.id}`}>Offer a Ride</Link></p>
              </>
            ) : (
              <>
                <h2><Link to={`/trips/${item.id}`} state={{ resultsSearch }}>{item.origin} &rarr; {item.destination}</Link></h2>
                <p className="trip-meta"><time dateTime={item.departure_time}>{departureFormat.format(new Date(item.departure_time))} PT</time>
                  {' · '}{item.seats_available} {item.seats_available === 1 ? 'seat' : 'seats'} available · ${Number(item.price).toFixed(2)} per seat</p>
                <p className="muted">Driver: {item.driver_name}</p>
                <p><Link className="secondary-link" to={`/trips/${item.id}`} state={{ resultsSearch }}
                  aria-label={`View trip from ${item.origin} to ${item.destination}`}>View trip</Link></p>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

function BrowseTripsPage() {
  const { key: locationKey, search, state } = useLocation()
  const navigationType = useNavigationType()
  const [searchParams, setSearchParams] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const [advancedDisclosure, setAdvancedDisclosure] = useState(null)
  const priceTimer = useRef(null)
  const latestParams = useRef(searchParams)
  const query = searchParams.toString()
  const formKey = navigationType === 'REPLACE' && state?.browseFormKey
    ? state.browseFormKey : `form:${locationKey}:${attempt}`
  const requestsView = searchParams.get('view') === 'requests'
  const hasAdvancedFilters = Boolean(searchParams.get('max_price') || searchParams.get('min_seats') ||
    (searchParams.get('sort') && searchParams.get('sort') !== 'departure'))
  const advancedOpen = advancedDisclosure?.formKey === formKey
    ? advancedDisclosure.open : (state?.browseAdvancedOpen ?? hasAdvancedFilters)
  const resultParams = new URLSearchParams(searchParams)
  resultParams.delete('view')
  if (requestsView) {
    for (const field of ['max_price', 'min_seats', 'sort']) resultParams.delete(field)
  }

  useLayoutEffect(() => {
    latestParams.current = searchParams
  }, [searchParams])

  useLayoutEffect(() => () => clearTimeout(priceTimer.current), [formKey])

  function applyAdvancedFilter(name, value) {
    const params = new URLSearchParams(latestParams.current)
    if (value && !(name === 'sort' && value === 'departure')) params.set(name, value)
    else params.delete(name)
    if (params.toString() === latestParams.current.toString()) return
    latestParams.current = params
    setSearchParams(params, { replace: true, state: { ...state, browseFormKey: formKey } })
  }

  function handlePriceChange(event) {
    clearTimeout(priceTimer.current)
    const { validity, value } = event.currentTarget
    if (validity.valid && (value === '' || /^\d+(\.\d{1,2})?$/.test(value))) {
      priceTimer.current = setTimeout(() => applyAdvancedFilter('max_price', value), 400)
    }
  }

  function switchView(nextRequestsView) {
    if (requestsView === nextRequestsView) return
    const params = new URLSearchParams(searchParams)
    for (const field of ['view', 'max_price', 'min_seats', 'sort']) params.delete(field)
    if (nextRequestsView) params.set('view', 'requests')
    setAttempt((previous) => previous + 1)
    setSearchParams(params)
  }

  function handleTabKey(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const nextRequestsView = event.key === 'Home' ? false : event.key === 'End' ? true : !requestsView
    switchView(nextRequestsView)
    document.getElementById(nextRequestsView ? 'requests-tab' : 'trips-tab').focus()
  }

  function handleSearch(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const params = new URLSearchParams()
    if (requestsView) params.set('view', 'requests')
    const fields = requestsView ? ['destination', 'date'] : ['destination', 'date', 'max_price', 'min_seats', 'sort']
    for (const field of fields) {
      const value = values.get(field).trim()
      if (value && !(field === 'sort' && value === 'departure')) params.set(field, value)
    }
    setAttempt((previous) => previous + 1)
    setSearchParams(params)
  }

  return (
    <section className="browse-page" aria-labelledby="browse-title">
      <h1 id="browse-title">Find a ride</h1>
      {requestsView && state?.postedRequestId != null && <p role="status">Ride request posted.</p>}
      <div className="browse-tabs" role="tablist" aria-label="Browse rides" onKeyDown={handleTabKey}>
        <button type="button" role="tab" id="trips-tab" aria-selected={!requestsView}
          aria-controls="browse-panel" tabIndex={requestsView ? -1 : 0} onClick={() => switchView(false)}>
          Available Trips
        </button>
        <button type="button" role="tab" id="requests-tab" aria-selected={requestsView}
          aria-controls="browse-panel" tabIndex={requestsView ? 0 : -1} onClick={() => switchView(true)}>
          Looking for a Ride
        </button>
      </div>
      <div role="tabpanel" id="browse-panel" aria-labelledby={requestsView ? 'requests-tab' : 'trips-tab'} tabIndex={0}>
        <p className="page-intro">{requestsView
          ? 'Find riders looking for a ride. Dates and departure windows are in Los Angeles time. Search by the date the window starts.'
          : 'Browse upcoming trips with open seats. Dates and times are in Los Angeles time.'}</p>
        <form key={formKey} className="search-form" onSubmit={handleSearch}>
          <div className="browse-search-controls">
            <div className="field-row">
              <div className="field">
                <label htmlFor="destination">Destination</label>
                <input id="destination" name="destination" maxLength={120} placeholder="e.g. LAX"
                  defaultValue={searchParams.get('destination') || ''} />
              </div>
              <div className="field">
                <label htmlFor="date">Departure date</label>
                <input id="date" name="date" type="date" defaultValue={searchParams.get('date') || ''} />
              </div>
            </div>
            <div className="search-actions">
              <button className="primary-button" type="submit">{requestsView ? 'Search requests' : 'Search trips'}</button>
              {!requestsView && <button className="secondary-button" type="button" aria-expanded={advancedOpen}
                aria-controls="browse-advanced-filters"
                onClick={() => setAdvancedDisclosure({ formKey, open: !advancedOpen })}>
                Advanced filters
              </button>}
            </div>
          </div>
          {!requestsView && <div id="browse-advanced-filters" hidden={!advancedOpen} onInvalidCapture={(event) => {
            event.currentTarget.hidden = false
            setAdvancedDisclosure({ formKey, open: true })
          }}>
            <div className="browse-advanced-fields">
              <div className="field">
                <label htmlFor="max_price">Maximum price per seat ($)</label>
                <input id="max_price" name="max_price" type="number" min="0" max="100" step="0.01"
                  placeholder="Any price" defaultValue={searchParams.get('max_price') || ''} onChange={handlePriceChange} />
              </div>
              <div className="field">
                <label htmlFor="min_seats">Minimum available seats</label>
                <select id="min_seats" name="min_seats" defaultValue={searchParams.get('min_seats') || ''}
                  onChange={(event) => applyAdvancedFilter('min_seats', event.target.value)}>
                  <option value="">Any open seats</option>
                  {[1, 2, 3, 4, 5, 6, 7].map((seats) => (
                    <option key={seats} value={seats}>{seats} {seats === 1 ? 'seat' : 'seats'}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="sort">Sort by</label>
                <select id="sort" name="sort" defaultValue={searchParams.get('sort') || 'departure'}
                  onChange={(event) => applyAdvancedFilter('sort', event.target.value)}>
                  <option value="departure">Earliest departure</option>
                  <option value="price_asc">Lowest price</option>
                  <option value="price_desc">Highest price</option>
                </select>
              </div>
            </div>
          </div>}
        </form>
        {requestsView && <p><Link className="secondary-link" to="/ride-requests/new">Post a ride request</Link></p>}
        <SearchResults key={`results:${requestsView}:${query}:${attempt}`} query={resultParams.toString()}
          resultsSearch={search}
          postedRequestId={requestsView ? state?.postedRequestId : undefined}
          requestsView={requestsView} onRetry={() => setAttempt((previous) => previous + 1)}
          clearFilters={<Link className="secondary-link" to={requestsView ? '/trips?view=requests' : '/trips'}
            state={{ browseAdvancedOpen: !requestsView && advancedOpen }}
            onClick={() => setAttempt((previous) => previous + 1)}>Clear filters</Link>} />
      </div>
    </section>
  )
}

export default BrowseTripsPage
