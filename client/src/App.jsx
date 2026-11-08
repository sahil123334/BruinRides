import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import TripDetails from './pages/TripDetails.jsx'
import PostTrip from './pages/PostTrip.jsx'
import MyTrips from './pages/MyTrips.jsx'
import Login from './pages/Login.jsx'
import Signup from './pages/Signup.jsx'
import NotFound from './pages/NotFound.jsx'

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="trips/new" element={<PostTrip />} />
        <Route path="trips/:id" element={<TripDetails />} />
        <Route path="my-trips" element={<MyTrips />} />
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

export default App
