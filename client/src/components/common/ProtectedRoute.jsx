import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { StatusState } from '../ui/StatusState.jsx';

export function ProtectedRoute({ children, requireCustomer = false }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <StatusState
          tone="loading"
          title="Verifying your session..."
          description="Checking your Skyppy Track account credentials"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (requireCustomer && user.role !== 'CUSTOMER') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <StatusState
          tone="error"
          title="Customer account required"
          description={`You are signed in as ${user.role}. Please sign in with a customer account to place orders.`}
        />
      </div>
    );
  }

  return children;
}
