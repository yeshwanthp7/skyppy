import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Bike, ChevronDown, Shield, Store } from 'lucide-react';

const PORTAL_OPTIONS = [
  {
    label: 'Customer Portal',
    description: 'Browse food & medicines, cart & order tracking',
    to: '/',
    icon: Store
  },
  {
    label: 'Delivery Partner Portal',
    description: 'Rider dispatch, deliveries & live GPS sharing',
    to: '/rider/login',
    icon: Bike
  },
  {
    label: 'Admin Portal',
    description: 'Platform management, orders and rider approvals',
    to: '/admin/login',
    icon: Shield
  }
];

export function PortalSwitch({ placement = 'down', className = '' }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    function handleOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }

    function handleEscape(e) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const menuPositionClass =
    placement === 'up' ? 'bottom-full mb-2 left-0' : 'top-full mt-2 right-0';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-ivory hover:border-pine text-xs sm:text-sm font-medium text-forest transition-colors cursor-pointer"
      >
        <ArrowLeftRight className="w-3.5 h-3.5 text-pine shrink-0" />
        <span>Switch Portal</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Portal options"
          className={`absolute ${menuPositionClass} w-64 rounded-2xl border border-border bg-surface shadow-lg p-1.5 z-50 space-y-1`}
        >
          {PORTAL_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <Link
                key={option.to}
                to={option.to}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl hover:bg-sage/50 transition-colors"
              >
                <span className="h-8 w-8 rounded-lg bg-sage text-forest flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="leading-tight">
                  <span className="block text-sm font-semibold text-forest">{option.label}</span>
                  <span className="block text-[11px] text-ink/65 mt-0.5">{option.description}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
