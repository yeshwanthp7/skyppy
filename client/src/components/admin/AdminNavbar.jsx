import { LogOut, Menu, Radio } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';

export function AdminNavbar({ onOpenSidebar, socketConnected }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/admin/login');
  }

  return (
    <header className="h-16 bg-surface border-b border-border px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open admin menu"
          className="lg:hidden p-2 rounded-xl border border-border text-forest hover:bg-sage/40 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div>
          <p className="text-sm font-semibold text-forest">Admin Workspace</p>
          <p className="text-xs text-ink/60 hidden sm:block">
            Real-time order dispatch &amp; catalogue operations
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Badge variant={socketConnected ? 'sage' : 'neutral'}>
          <Radio className="w-3 h-3" />
          {socketConnected ? 'Live Sync' : 'Connecting'}
        </Badge>
        <div className="hidden sm:block text-right">
          <p className="text-xs font-semibold text-forest">{user?.name}</p>
          <p className="text-[11px] text-ink/60">{user?.role}</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleLogout}>
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Log out</span>
        </Button>
      </div>
    </header>
  );
}
