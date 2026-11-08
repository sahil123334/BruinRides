import { Link } from 'react-router-dom'
import Placeholder from '../components/Placeholder.jsx'

function Signup() {
  return (
    <Placeholder title="Sign up" story="auth">
      <p>
        Sign up with a <code>@ucla.edu</code> or <code>@g.ucla.edu</code> email. Already have an
        account? <Link to="/login">Log in</Link>
      </p>
    </Placeholder>
  )
}

export default Signup
