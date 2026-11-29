import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { StatusState } from '../ui/StatusState.jsx';

export function RiderProtectedRoute({ children }) {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <StatusState
            tone="loading"
            title="Verifying delivery partner session..."
            description="Checking your Skyppy Track rider credentials"
          />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
        <Card className="max-w-md w-full space-y-4 text-center">
          <h1 className="text-xl font-bold text-forest">Rider Sign In Required</h1>
          <p className="text-sm text-ink/75">
            Sign in with your delivery partner account to manage assignments and share live updates.
          </p>
          <Link to="/rider/login" state={{ from: location.pathname + location.search }}>
            <Button className="w-full" size="lg">
              Go to Rider Login
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (user.role !== 'RIDER') {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
        <Card className="max-w-md w-full space-y-4 text-center">
          <h1 className="text-xl font-bold text-forest">Delivery Partner Access Restricted</h1>
          <p className="text-sm text-ink/75">
            You are signed in as <strong>{user.role}</strong>. Only registered RIDER accounts can
            access the delivery partner portal.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Link to="/">
              <Button variant="outline">Return to Storefront</Button>
            </Link>
            <Button onClick={() => logout()}>Switch Account</Button>
          </div>
        </Card>
      </div>
    );
  }

  return children;
}
