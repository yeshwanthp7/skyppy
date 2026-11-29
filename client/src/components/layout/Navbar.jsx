import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { MapPin, Menu, Package, Search, ShoppingBag, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { PortalSwitch } from '../common/PortalSwitch.jsx';
import { Button } from '../ui/Button.jsx';

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { itemCount, deliveryAddress } = useCart();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const locationLabel = deliveryAddress.street
    ? `${deliveryAddress.street}, ${deliveryAddress.city}`
    : deliveryAddress.city
      ? `${deliveryAddress.city} · Set address`
      : 'Set delivery location';

  function handleSearchSubmit(e) {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    setMobileOpen(false);
    navigate(trimmed ? `/products?search=${encodeURIComponent(trimmed)}` : '/products');
  }

  async function handleLogout() {
    await logout();
    setMobileOpen(false);
    navigate('/');
  }

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors px-2.5 py-1.5 rounded-lg ${
      isActive ? 'bg-sage text-forest font-semibold' : 'text-ink/80 hover:text-forest hover:bg-sage/40'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 shrink-0" onClick={() => setMobileOpen(false)}>
              <span className="h-9 w-9 rounded-xl bg-forest text-white flex items-center justify-center font-bold text-sm tracking-tight">
                ST
              </span>
              <div className="leading-tight">
                <span className="font-bold text-forest text-base tracking-tight block">
                  SKYPPY TRACK
                </span>
                <span className="text-[11px] text-ink/65 hidden sm:block">
                  Fresh Food &amp; Pharmacy
                </span>
              </div>
            </Link>

            <Link
              to="/profile"
              className="hidden lg:inline-flex items-center gap-1.5 text-xs text-ink/80 bg-ivory border border-border rounded-full px-3 py-1.5 hover:border-pine transition-colors max-w-[230px]"
              title="Manage delivery address"
            >
              <MapPin className="w-3.5 h-3.5 text-pine shrink-0" />
              <span className="truncate">{locationLabel}</span>
            </Link>
          </div>

          <form onSubmit={handleSearchSubmit} className="hidden md:flex flex-1 max-w-md mx-2">
            <label htmlFor="navbar-search" className="sr-only">
              Search food and medicines
            </label>
            <div className="relative w-full">
              <Search className="w-4 h-4 text-ink/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="navbar-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search meals, medicines, wellness..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-ivory border border-border rounded-xl text-ink placeholder:text-ink/50 focus:outline-none focus:border-pine focus:ring-2 focus:ring-sage"
              />
            </div>
          </form>

          <nav className="hidden md:flex items-center gap-1.5" aria-label="Primary navigation">
            <NavLink to="/products?category=FOOD" className={navLinkClass}>
              Food
            </NavLink>
            <NavLink to="/products?category=MEDICINE" className={navLinkClass}>
              Medicine
            </NavLink>
            {isAuthenticated ? (
              <NavLink to="/orders" className={navLinkClass}>
                My Orders
              </NavLink>
            ) : null}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/cart"
              aria-label={`Shopping cart with ${itemCount} items`}
              className="relative inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-surface hover:border-pine text-sm font-medium text-forest transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Cart</span>
              {itemCount > 0 ? (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold rounded-full bg-forest text-white">
                  {itemCount}
                </span>
              ) : null}
            </Link>

            <div className="hidden md:flex items-center gap-2">
              <PortalSwitch />
              {isAuthenticated ? (
                <>
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sage/60 text-forest text-sm font-medium hover:bg-sage transition-colors"
                  >
                    <User className="w-4 h-4" />
                    <span className="max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
                  </Link>
                  <Button variant="ghost" size="sm" onClick={handleLogout}>
                    Log out
                  </Button>
                </>
              ) : (
                <>
                  <Link to="/login">
                    <Button variant="ghost" size="sm">
                      Sign in
                    </Button>
                  </Link>
                  <Link to="/register">
                    <Button variant="primary" size="sm">
                      Sign up
                    </Button>
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="md:hidden p-2 rounded-xl border border-border text-forest hover:bg-sage/40 cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="md:hidden pb-4 pt-2 border-t border-border space-y-3">
            <form onSubmit={handleSearchSubmit}>
              <div className="relative">
                <Search className="w-4 h-4 text-ink/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search food or medicine..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                />
              </div>
            </form>

            <div className="flex flex-col gap-1">
              <Link
                to="/products"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-lg text-sm font-medium hover:bg-sage/40"
              >
                All Products
              </Link>
              <Link
                to="/products?category=FOOD"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-lg text-sm font-medium hover:bg-sage/40"
              >
                Food Menu
              </Link>
              <Link
                to="/products?category=MEDICINE"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-lg text-sm font-medium hover:bg-sage/40"
              >
                Pharmacy &amp; Medicine
              </Link>
              <div className="px-3 py-1.5">
                <PortalSwitch placement="down" />
              </div>
              {isAuthenticated ? (
                <>
                  <Link
                    to="/orders"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2 rounded-lg text-sm font-medium hover:bg-sage/40 inline-flex items-center gap-2"
                  >
                    <Package className="w-4 h-4" /> My Orders
                  </Link>
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2 rounded-lg text-sm font-medium hover:bg-sage/40 inline-flex items-center gap-2"
                  >
                    <User className="w-4 h-4" /> Profile ({user.name})
                  </Link>
                  <Button variant="outline" size="sm" onClick={handleLogout} className="mt-1">
                    Log out
                  </Button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="outline" size="sm" className="w-full">
                      Sign in
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)}>
                    <Button variant="primary" size="sm" className="w-full">
                      Sign up
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
}
