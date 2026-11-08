import { Link, NavLink, Outlet } from 'react-router-dom'

function Layout() {
  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand">
            BruinRides
          </Link>
          <nav className="nav">
            <NavLink to="/" end>
              Find a ride
            </NavLink>
            <NavLink to="/trips/new">Post a trip</NavLink>
            <NavLink to="/my-trips">My trips</NavLink>
            <NavLink to="/login" className="nav-cta">
              Log in
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="container main">
        <Outlet />
      </main>
    </>
  )
}

export default Layout
