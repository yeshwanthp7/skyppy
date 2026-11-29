import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Bike } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function RiderLogin() {
  const { user, isAuthenticated, login, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/rider';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated && user?.role === 'RIDER') {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Delivery partner email and password are required.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login({ email: email.trim(), password });
      if (signedInUser.role !== 'RIDER') {
        await logout();
        setError('Access denied: only registered RIDER accounts can sign in here.');
        return;
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid rider credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <Card className="max-w-md w-full space-y-6">
        <div className="flex items-center gap-3">
          <span className="h-11 w-11 rounded-2xl bg-forest text-white flex items-center justify-center shrink-0">
            <Bike className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-forest">Delivery Partner Sign In</h1>
            <p className="text-xs text-ink/70">Skyppy Track Dispatch Portal</p>
          </div>
        </div>

        {isAuthenticated && user?.role !== 'RIDER' ? (
          <StatusState
            tone="empty"
            title={`Signed in as ${user.name} (${user.role})`}
            description="Your existing session stays active until you sign in with a delivery partner account."
          />
        ) : null}

        {error ? <StatusState tone="error" title="Sign in failed" description={error} /> : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="rider-email" className="block text-sm font-medium text-forest">
              Partner email
            </label>
            <input
              id="rider-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rider1@skyppytrack.com"
              className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rider-password" className="block text-sm font-medium text-forest">
              Password
            </label>
            <input
              id="rider-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
            />
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Existing Delivery Partner Login'}
          </Button>
        </form>

        <div className="rounded-xl border border-border bg-ivory/70 p-4 space-y-2.5 text-center">
          <p className="text-xs font-semibold text-forest uppercase tracking-wide">
            New Delivery Partner?
          </p>
          <p className="text-xs text-ink/75">
            Submit your details for administrator review before accessing dispatch tools.
          </p>
          <Link to="/rider/register" className="block">
            <Button variant="secondary" size="md" className="w-full">
              Apply to Join
            </Button>
          </Link>
        </div>

        <div className="space-y-2 text-center border-t border-border pt-4">
          <p className="text-xs text-ink/70">
            Are you a customer?{' '}
            <Link to="/login" className="font-semibold text-pine hover:text-forest underline">
              Customer Login
            </Link>
          </p>
          <Link to="/" className="text-xs font-medium text-ink/65 hover:text-forest underline block">
            Return to Customer Storefront
          </Link>
        </div>
      </Card>
    </div>
  );
}
