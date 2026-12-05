

import Toolbar from './../components/Toolbar'
import UserLoginForm from './../components/authservice/UserLoginForm'

const Login = () => {
    return(
        <div className="login-page">
            <Toolbar />

            <main className="login-content">
                <UserLoginForm />
            </main>
        </div>
    )
}

export default Login
