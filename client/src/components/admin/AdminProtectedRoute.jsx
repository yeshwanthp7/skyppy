import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { StatusState } from '../ui/StatusState.jsx';

export function AdminProtectedRoute({ children }) {
  const { user, loading, isAuthenticated, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <StatusState
            tone="loading"
            title="Verifying administrator session..."
            description="Checking your Skyppy Track credentials"
          />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
        <Card className="max-w-md w-full space-y-4 text-center">
          <h1 className="text-xl font-bold text-forest">Admin Sign In Required</h1>
          <p className="text-sm text-ink/75">
            Please sign in with an administrator account to access Skyppy Track Operations.
          </p>
          <Link to="/admin/login" state={{ from: location.pathname + location.search }}>
            <Button className="w-full">Go to Admin Login</Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (user.role !== 'ADMIN') {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
        <Card className="max-w-md w-full space-y-4 text-center">
          <h1 className="text-xl font-bold text-forest">Administrator Access Restricted</h1>
          <p className="text-sm text-ink/75">
            You are currently signed in as <strong>{user.role}</strong>. Only administrator accounts
            can access the operations console.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Link to="/">
              <Button variant="outline">Return to Storefront</Button>
            </Link>
            <Button
              onClick={async () => {
                await logout();
              }}
            >
              Switch Account
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return children;
}
