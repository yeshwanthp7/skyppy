import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, MapPin, Package, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { updateSavedAddress } from '../services/authService.js';
import { geocodeDeliveryAddress } from '../services/navigationService.js';
import { formatDateTime } from '../utils/format.js';
import { isValidCoord } from '../utils/navigation.js';
import { AddressLocationPicker } from '../components/common/AddressLocationPicker.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

export default function Profile() {
  const { user, logout, refreshUser } = useAuth();
  const { deliveryAddress, saveDeliveryAddress } = useCart();
  const navigate = useNavigate();

  const serverAddr = user?.savedAddress || {};
  const [address, setAddress] = useState({
    street: deliveryAddress.street || serverAddr.street || '',
    city: deliveryAddress.city || serverAddr.city || '',
    postalCode: deliveryAddress.postalCode || serverAddr.postalCode || '',
    instructions: deliveryAddress.instructions || serverAddr.instructions || '',
    formattedAddress: deliveryAddress.formattedAddress || serverAddr.formattedAddress || '',
    locationConfirmed: Boolean(deliveryAddress.locationConfirmed || serverAddr.locationConfirmed),
    coordinates: isValidCoord(deliveryAddress.coordinates)
      ? deliveryAddress.coordinates
      : isValidCoord(serverAddr.coordinates)
        ? serverAddr.coordinates
        : null
  });
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState('');

  const handlePickerChange = useCallback(({ coordinates, formattedAddress, locationConfirmed }) => {
    setAddress((p) => ({
      ...p,
      coordinates,
      formattedAddress: formattedAddress ?? p.formattedAddress,
      locationConfirmed: Boolean(locationConfirmed)
    }));
  }, []);

  async function handleAddressSave(e) {
    e.preventDefault();
    setSaveError('');
    setSavedNotice(false);

    if (!address.street.trim() || !address.city.trim() || !address.postalCode.trim()) {
      setSaveError('Street, city, and postal code are required.');
      return;
    }

    let coords = isValidCoord(address.coordinates) ? address.coordinates : null;
    let formatted = address.formattedAddress || '';
    let confirmed = Boolean(coords && address.locationConfirmed);

    if (!coords) {
      try {
        const geo = await geocodeDeliveryAddress({
          street: address.street.trim(),
          city: address.city.trim(),
          postalCode: address.postalCode.trim()
        });
        if (geo?.found && isValidCoord(geo.location)) {
          coords = { lat: geo.location.lat, lng: geo.location.lng };
          formatted = geo.location.displayName || '';
          confirmed = true;
        }
      } catch {
        // Handled below
      }
    }

    if (!coords) {
      setSaveError('Please locate or click your delivery pin on the map before saving.');
      return;
    }

    const payload = {
      street: address.street.trim(),
      city: address.city.trim(),
      postalCode: address.postalCode.trim(),
      instructions: address.instructions.trim(),
      formattedAddress: formatted,
      locationConfirmed: confirmed,
      coordinates: coords
    };

    try {
      await updateSavedAddress(payload);
      await refreshUser?.();
    } catch (err) {
      setSaveError(err.message || 'Could not save address to profile.');
      return;
    }

    saveDeliveryAddress(payload);
    setAddress(payload);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  }

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">My Profile</h1>
          <p className="text-sm text-ink/75">Manage your account and default delivery address.</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleLogout}>
          <LogOut className="w-4 h-4" /> Log out
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2 items-start">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-forest flex items-center gap-2">
              <User className="w-4 h-4 text-pine" /> Account Details
            </h2>
            <Badge variant="sage">{user?.role}</Badge>
          </div>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-ink/60 text-xs">Name</dt>
              <dd className="font-medium text-forest">{user?.name}</dd>
            </div>
            <div>
              <dt className="text-ink/60 text-xs">Email</dt>
              <dd className="font-medium text-forest">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-ink/60 text-xs">Phone</dt>
              <dd className="font-medium text-forest">{user?.phone}</dd>
            </div>
            <div>
              <dt className="text-ink/60 text-xs">Member since</dt>
              <dd className="font-medium text-forest">{formatDateTime(user?.createdAt)}</dd>
            </div>
          </dl>

          <div className="pt-2">
            <Link to="/orders">
              <Button variant="secondary" size="sm">
                <Package className="w-4 h-4" /> View My Orders
              </Button>
            </Link>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-forest flex items-center gap-2">
            <MapPin className="w-4 h-4 text-pine" /> Saved Delivery Address
          </h2>

          {savedNotice ? (
            <StatusState
              tone="success"
              title="Delivery address saved"
              description="Your default address and map coordinates will be pre-filled at checkout."
            />
          ) : null}
          {saveError ? <StatusState tone="error" title="Could not save address" description={saveError} /> : null}

          <form onSubmit={handleAddressSave} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="prof-street" className="text-xs font-medium text-forest">
                Street address
              </label>
              <input
                id="prof-street"
                type="text"
                value={address.street}
                onChange={(e) =>
                  setAddress((p) => ({
                    ...p,
                    street: e.target.value,
                    coordinates: null,
                    locationConfirmed: false
                  }))
                }
                placeholder="42 MG Road"
                className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="prof-city" className="text-xs font-medium text-forest">
                  City
                </label>
                <input
                  id="prof-city"
                  type="text"
                  value={address.city}
                  onChange={(e) =>
                    setAddress((p) => ({
                      ...p,
                      city: e.target.value,
                      coordinates: null,
                      locationConfirmed: false
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-postal" className="text-xs font-medium text-forest">
                  Postal code
                </label>
                <input
                  id="prof-postal"
                  type="text"
                  value={address.postalCode}
                  onChange={(e) =>
                    setAddress((p) => ({
                      ...p,
                      postalCode: e.target.value,
                      coordinates: null,
                      locationConfirmed: false
                    }))
                  }
                  placeholder="560001"
                  className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="prof-notes" className="text-xs font-medium text-forest">
                Instructions
              </label>
              <input
                id="prof-notes"
                type="text"
                value={address.instructions}
                onChange={(e) => setAddress((p) => ({ ...p, instructions: e.target.value }))}
                placeholder="Leave at security desk"
                className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>

            <AddressLocationPicker
              street={address.street}
              city={address.city}
              postalCode={address.postalCode}
              coordinates={address.coordinates}
              locationConfirmed={address.locationConfirmed}
              formattedAddress={address.formattedAddress}
              onChangeLocation={handlePickerChange}
            />

            <Button type="submit" size="sm">
              Save Delivery Address
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
