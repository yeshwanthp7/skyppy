import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { PortalSwitch } from '../../components/common/PortalSwitch.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function AdminLogin() {
  const { user, isAuthenticated, loginAdminWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/admin';
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

  const googleBtnRef = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleCredential = useCallback(
    async (response) => {
      const credential = response?.credential;
      if (!credential) {
        setError('Google sign-in did not return an ID token.');
        return;
      }

      setSubmitting(true);
      setError('');
      try {
        await loginAdminWithGoogle(credential);
        navigate(redirectTo, { replace: true });
      } catch (err) {
        setError(err.message || 'Google administrator verification failed.');
      } finally {
        setSubmitting(false);
      }
    },
    [loginAdminWithGoogle, navigate, redirectTo]
  );

  useEffect(() => {
    if (!googleClientId) return undefined;

    function initGsi() {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: handleGoogleCredential
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
        text: 'continue_with'
      });
    }

    if (window.google?.accounts?.id) {
      initGsi();
      return undefined;
    }

    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    const script = existing || document.createElement('script');
    if (!existing) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', initGsi);
    return () => {
      script.removeEventListener('load', initGsi);
    };
  }, [googleClientId, handleGoogleCredential]);

  if (isAuthenticated && user?.role === 'ADMIN') {
    return <Navigate to={redirectTo} replace />;
  }

  function handleContinueClick() {
    if (!googleClientId) {
      setError(
        'Google OAuth Client ID (VITE_GOOGLE_CLIENT_ID) is not configured yet. Add VITE_GOOGLE_CLIENT_ID to client/.env and GOOGLE_CLIENT_ID to server/.env.'
      );
      return;
    }
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      setError('Google Sign-In script is still loading. Please try again.');
    }
  }

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <Card className="max-w-md w-full space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="h-11 w-11 rounded-2xl bg-forest text-white flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-forest">Admin Portal Sign In</h1>
              <p className="text-xs text-ink/70">Skyppy Track Operations &amp; Dispatch</p>
            </div>
          </div>
          <PortalSwitch />
        </div>

        {isAuthenticated && user?.role !== 'ADMIN' ? (
          <StatusState
            tone="empty"
            title={`Signed in as ${user.name} (${user.role})`}
            description="Your existing session stays active until an authorized administrator signs in."
          />
        ) : null}

        {error ? <StatusState tone="error" title="Authentication error" description={error} /> : null}

        <div className="space-y-4">
          <p className="text-sm text-ink/80 leading-relaxed">
            Administrator access is restricted to the authorized Google account{' '}
            <strong className="text-forest">yeshwanthp949@gmail.com</strong>.
          </p>

          {googleClientId ? <div className="flex justify-center" ref={googleBtnRef} /> : null}

          {!googleClientId ? (
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="w-full"
              disabled={submitting}
              onClick={handleContinueClick}
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              {submitting ? 'Verifying with Google...' : 'Continue with Google'}
            </Button>
          ) : null}
        </div>

        <div className="text-center border-t border-border pt-4">
          <Link to="/" className="text-xs font-medium text-pine hover:text-forest underline">
            Return to Customer Storefront
          </Link>
        </div>
      </Card>
    </div>
  );
}
