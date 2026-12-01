import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import CreateTripPage from './pages/CreateTripPage.jsx'
import TripDetailPage from './pages/TripDetailPage.jsx'
import BrowseTripsPage from './pages/BrowseTripsPage.jsx'
import CreateRideRequestPage from './pages/CreateRideRequestPage.jsx'
import NotificationsPage from './pages/NotificationsPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import EditTripPage from './pages/EditTripPage.jsx'
import NotificationBell from './components/NotificationBell.jsx'
import DemoUserSwitcher from './components/DemoUserSwitcher.jsx'
import AccountMenu from './auth/AccountMenu.jsx'
import { useAuth } from './auth/AuthContext.jsx'
import './App.css'

function App() {
  const { error } = useAuth()

  return (
    <BrowserRouter>
      <header className="site-header">
        <Link className="brand" to="/trips">Bruin<span>Rides</span></Link>
        <nav aria-label="Main navigation">
          <Link to="/trips">Find a ride</Link>
          <Link to="/trips/new">Post a trip</Link>
          <Link to="/ride-requests/new">Request a ride</Link>
          <Link to="/dashboard">My trips</Link>
          <NotificationBell />
          {import.meta.env.DEV && <DemoUserSwitcher />}
          <AccountMenu />
        </nav>
      </header>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <main className="page-container">
        <Routes>
          <Route path="/" element={<Navigate to="/trips" replace />} />
          <Route path="/trips" element={<BrowseTripsPage />} />
          <Route path="/trips/new" element={<CreateTripPage />} />
          <Route path="/ride-requests/new" element={<CreateRideRequestPage />} />
          <Route path="/trips/:id" element={<TripDetailPage />} />
          <Route path="/trips/:id/edit" element={<EditTripPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="*" element={<p>Page not found. <Link to="/trips/new">Post a trip</Link></p>} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}

export default App
