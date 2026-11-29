import { Link } from 'react-router-dom';
import { PortalSwitch } from '../common/PortalSwitch.jsx';

export function Footer() {
  return (
    <footer className="bg-surface border-t border-border mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-5 text-sm">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 rounded-lg bg-forest text-white flex items-center justify-center font-bold text-xs">
              ST
            </span>
            <span className="font-bold text-forest">SKYPPY TRACK</span>
          </div>
          <p className="text-ink/70 leading-relaxed">
            Curated meals and everyday pharmacy essentials delivered with clear, real-time order milestones.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold text-forest">Browse</h3>
          <ul className="space-y-1.5 text-ink/75">
            <li><Link to="/products" className="hover:text-forest">Full Catalogue</Link></li>
            <li><Link to="/products?category=FOOD" className="hover:text-forest">Fresh Food</Link></li>
            <li><Link to="/products?category=MEDICINE" className="hover:text-forest">Pharmacy &amp; Medicine</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold text-forest">Customer</h3>
          <ul className="space-y-1.5 text-ink/75">
            <li><Link to="/cart" className="hover:text-forest">Shopping Cart</Link></li>
            <li><Link to="/orders" className="hover:text-forest">Order History</Link></li>
            <li><Link to="/profile" className="hover:text-forest">Account &amp; Address</Link></li>
            <li><Link to="/login" className="hover:text-forest">Customer Login</Link></li>
            <li><Link to="/rider/login" className="hover:text-forest">Rider Login</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold text-forest">Administration</h3>
          <ul className="space-y-1.5 text-ink/75">
            <li><Link to="/admin/login" className="hover:text-forest">Admin Login</Link></li>
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="font-semibold text-forest">Pharmacy Notice</h3>
          <p className="text-ink/70 leading-relaxed">
            Prescription-required medicines require prescription verification at handover. Always check product labels before use.
          </p>
          <PortalSwitch placement="up" />
        </div>
      </div>

      <div className="border-t border-border py-4 px-4 sm:px-6 text-center text-xs text-ink/60">
        Skyppy Track · Food &amp; Medicine Delivery Platform
      </div>
    </footer>
  );
}
