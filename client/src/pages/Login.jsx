import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

export default function Login() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login({ email: email.trim(), password });
      if (signedInUser.role !== 'CUSTOMER') {
        await logout();
        setError('Please sign in with a customer account here, or switch to the Rider/Admin portal.');
        return;
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <Card className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-forest">Welcome back</h1>
          <p className="text-sm text-ink/75">
            Sign in with your Skyppy Track account using secure HttpOnly cookie sessions.
          </p>
        </div>

        {error ? <StatusState tone="error" title="Sign in failed" description={error} /> : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-sm font-medium text-forest">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-sm font-medium text-forest">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
            />
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <p className="text-sm text-center text-ink/75">
          New to Skyppy Track?{' '}
          <Link
            to="/register"
            state={{ from: redirectTo }}
            className="font-semibold text-forest hover:text-pine underline"
          >
            Create a customer account
          </Link>
        </p>

        <p className="text-xs text-center text-ink/70 border-t border-border pt-4">
          Are you a delivery partner?{' '}
          <Link to="/rider/login" className="font-semibold text-pine hover:text-forest underline">
            Rider Login
          </Link>
        </p>
      </Card>
    </div>
  );
}
