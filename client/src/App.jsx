import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import CreateTripPage from './pages/CreateTripPage.jsx'
import TripDetailPage from './pages/TripDetailPage.jsx'
import BrowseTripsPage from './pages/BrowseTripsPage.jsx'
import CreateRideRequestPage from './pages/CreateRideRequestPage.jsx'
import './App.css'

function App() {
  return (
    <BrowserRouter>
      <header className="site-header">
        <Link className="brand" to="/trips">Bruin<span>Rides</span></Link>
        <nav aria-label="Main navigation">
          <Link to="/trips">Find a ride</Link>
          <Link to="/trips/new">Post a trip</Link>
          <Link to="/ride-requests/new">Request a ride</Link>
        </nav>
      </header>
      <main className="page-container">
        <Routes>
          <Route path="/" element={<Navigate to="/trips" replace />} />
          <Route path="/trips" element={<BrowseTripsPage />} />
          <Route path="/trips/new" element={<CreateTripPage />} />
          <Route path="/ride-requests/new" element={<CreateRideRequestPage />} />
          <Route path="/trips/:id" element={<TripDetailPage />} />
          <Route path="*" element={<p>Page not found. <Link to="/trips/new">Post a trip</Link></p>} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}

export default App
