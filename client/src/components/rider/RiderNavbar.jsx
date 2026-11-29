import { LogOut, Menu, Radio } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { PortalSwitch } from '../common/PortalSwitch.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';

export function RiderNavbar({ onOpenSidebar, socketConnected }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/rider/login');
  }

  return (
    <header className="h-16 bg-surface border-b border-border px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open rider menu"
          className="lg:hidden p-2 rounded-xl border border-border text-forest hover:bg-sage/40 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div>
          <p className="text-sm font-semibold text-forest">Partner Dispatch</p>
          <p className="text-xs text-ink/60 hidden sm:block">{user?.name}</p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <div className="hidden sm:block">
          <PortalSwitch />
        </div>
        <Badge variant={socketConnected ? 'sage' : 'warning'}>
          <Radio className="w-3 h-3" />
          {socketConnected ? 'Live' : 'Reconnecting'}
        </Badge>
        <Button variant="outline" size="sm" onClick={handleLogout}>
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Log out</span>
        </Button>
      </div>
    </header>
  );
}
