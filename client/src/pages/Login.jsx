import { Link } from 'react-router-dom'
import Placeholder from '../components/Placeholder.jsx'

function Login() {
  return (
    <Placeholder title="Log in" story="auth">
      <p>
        Log in with your UCLA email. New here? <Link to="/signup">Create an account</Link>
      </p>
    </Placeholder>
  )
}

export default Login
