import { BrowserRouter, Link, Navigate, NavLink, Route, Routes } from 'react-router-dom'
import CreateTripPage from './pages/CreateTripPage.jsx'
import TripDetailPage from './pages/TripDetailPage.jsx'
import BrowseTripsPage from './pages/BrowseTripsPage.jsx'
import CreateRideRequestPage from './pages/CreateRideRequestPage.jsx'
import NotificationsPage from './pages/NotificationsPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import EditTripPage from './pages/EditTripPage.jsx'
import TripChatPage from './pages/TripChatPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import NotificationBell from './components/NotificationBell.jsx'
import DemoUserSwitcher from './components/DemoUserSwitcher.jsx'
import AccountMenu from './auth/AccountMenu.jsx'
import RequireLogin from './auth/RequireLogin.jsx'
import { useAuth } from './auth/AuthContext.jsx'
import bearGif from './assets/bear-driving.gif'
import bearStill from './assets/bear-driving-still.png'
import './App.css'

function App() {
  const { error } = useAuth()

  return (
    <BrowserRouter>
      <header className="site-header">
        <Link className="brand" to="/trips">
          <picture>
            <source srcSet={bearStill} media="(prefers-reduced-motion: reduce)" />
            <img className="header-bear" src={bearGif} alt="" width="48" height="34" />
          </picture>
          Bruin<span>Rides</span>
        </Link>
        <nav aria-label="Main navigation">
          <NavLink to="/trips" end>Find a ride</NavLink>
          <NavLink to="/trips/new">Post a trip</NavLink>
          <NavLink to="/ride-requests/new">Request a ride</NavLink>
          <NavLink to="/dashboard">My trips</NavLink>
          <NavLink to="/users/me">Profile</NavLink>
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
          <Route
            path="/trips/new"
            element={
              <RequireLogin action="post a trip">
                <CreateTripPage />
              </RequireLogin>
            }
          />
          <Route
            path="/ride-requests/new"
            element={
              <RequireLogin action="request a ride">
                <CreateRideRequestPage />
              </RequireLogin>
            }
          />
          <Route path="/trips/:id" element={<TripDetailPage />} />
          <Route
            path="/trips/:id/chat"
            element={
              <RequireLogin action="open a trip chat">
                <TripChatPage />
              </RequireLogin>
            }
          />
          <Route
            path="/trips/:id/edit"
            element={
              <RequireLogin action="edit your trip">
                <EditTripPage />
              </RequireLogin>
            }
          />
          <Route
            path="/dashboard"
            element={
              <RequireLogin action="see your trips">
                <DashboardPage />
              </RequireLogin>
            }
          />
          <Route
            path="/users/:id"
            element={
              <RequireLogin action="see profiles">
                <ProfilePage />
              </RequireLogin>
            }
          />
          <Route
            path="/notifications"
            element={
              <RequireLogin action="see your notifications">
                <NotificationsPage />
              </RequireLogin>
            }
          />
          <Route path="*" element={<p>Page not found. <Link className="secondary-link" to="/trips">Find a ride</Link></p>} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}

export default App
