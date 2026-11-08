import { Link } from 'react-router-dom'
import Placeholder from '../components/Placeholder.jsx'

function Home() {
  return (
    <Placeholder title="Find a ride" story="browse & search trips">
      <p>Search upcoming trips to LAX, Union Station, and home for breaks.</p>
      <p>
        In the meantime, try a trip details page: <Link to="/trips/1">Trip #1</Link> ·{' '}
        <Link to="/trips/2">Trip #2</Link>
      </p>
    </Placeholder>
  )
}

export default Home
