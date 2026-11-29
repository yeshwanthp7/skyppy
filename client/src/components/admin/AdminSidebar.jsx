import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  ClipboardList,
  LayoutDashboard,
  MapPin,
  Package,
  Store,
  Truck,
  UserCheck,
  X
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/riders', label: 'Riders', icon: Truck },
  { to: '/admin/rider-applications', label: 'Rider Applications', icon: UserCheck },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/tracking', label: 'Live Tracking', icon: MapPin },
  { to: '/admin/activities', label: 'Activity Log', icon: Activity }
];

export function AdminSidebar({ mobileOpen, onClose }) {
  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
      isActive
        ? 'bg-forest text-white shadow-xs'
        : 'text-ink/80 hover:bg-sage/60 hover:text-forest'
    }`;

  const content = (
    <div className="h-full flex flex-col bg-surface border-r border-border w-64">
      <div className="h-16 px-5 flex items-center justify-between border-b border-border">
        <Link to="/admin" onClick={onClose} className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-forest text-white flex items-center justify-center font-bold text-sm">
            ST
          </span>
          <div className="leading-tight">
            <span className="font-bold text-forest text-sm tracking-tight block">SKYPPY TRACK</span>
            <span className="text-[11px] text-pine font-medium">Operations Console</span>
          </div>
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="lg:hidden p-1.5 rounded-lg text-ink/70 hover:bg-sage/50 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-4 space-y-1.5" aria-label="Admin navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.end} className={linkClass} onClick={onClose}>
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-border">
        <Link
          to="/"
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-forest bg-ivory border border-border hover:border-pine transition-colors"
        >
          <Store className="w-4 h-4 text-pine" />
          <span>Customer Storefront</span>
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{content}</aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-ink/40" onClick={onClose} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      ) : null}
    </>
  );
}
