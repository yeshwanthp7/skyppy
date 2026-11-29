import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { updateSavedAddress } from '../services/authService.js';
import { geocodeDeliveryAddress } from '../services/navigationService.js';
import { placeOrder } from '../services/orderService.js';
import { formatPaymentMethodLabel } from '../services/paymentService.js';
import { formatCurrency } from '../utils/format.js';
import { isValidCoord } from '../utils/navigation.js';
import { AddressLocationPicker } from '../components/common/AddressLocationPicker.jsx';
import {
  DemoPaymentMethodSelector,
  DemoPaymentSimulator
} from '../components/payments/DemoPaymentPanel.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

export default function Checkout() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const {
    items,
    subtotal,
    deliveryCharge,
    total,
    hasUnavailable,
    deliveryAddress,
    saveDeliveryAddress,
    clearCart
  } = useCart();

  const savedServerAddr = user?.savedAddress || {};
  const initialCoords = isValidCoord(deliveryAddress.coordinates)
    ? deliveryAddress.coordinates
    : isValidCoord(savedServerAddr.coordinates)
      ? savedServerAddr.coordinates
      : null;

  const [form, setForm] = useState({
    customerName: user?.name || '',
    phone: user?.phone || '',
    street: deliveryAddress.street || savedServerAddr.street || '',
    city: deliveryAddress.city || savedServerAddr.city || '',
    postalCode: deliveryAddress.postalCode || savedServerAddr.postalCode || '',
    instructions: deliveryAddress.instructions || savedServerAddr.instructions || '',
    formattedAddress: deliveryAddress.formattedAddress || savedServerAddr.formattedAddress || '',
    locationConfirmed: Boolean(
      initialCoords && (deliveryAddress.locationConfirmed || savedServerAddr.locationConfirmed)
    ),
    coordinates: initialCoords
  });
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [paymentSubMethod, setPaymentSubMethod] = useState('CASH_ON_DELIVERY');
  const [pendingOrder, setPendingOrder] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function updateField(field, value) {
    setForm((prev) => {
      const addressChanged = field === 'street' || field === 'city' || field === 'postalCode';
      return {
        ...prev,
        [field]: value,
        ...(addressChanged ? { coordinates: null, locationConfirmed: false, formattedAddress: '' } : {})
      };
    });
  }

  const handlePickerLocationChange = useCallback(
    ({ coordinates, formattedAddress, locationConfirmed }) => {
      setForm((prev) => ({
        ...prev,
        coordinates,
        formattedAddress: formattedAddress ?? prev.formattedAddress,
        locationConfirmed: Boolean(locationConfirmed)
      }));
    },
    []
  );

  const handleReverseFill = useCallback((loc) => {
    setForm((prev) => ({
      ...prev,
      street: prev.street.trim() || loc.street || '',
      city: prev.city.trim() || loc.city || '',
      postalCode: prev.postalCode.trim() || loc.postalCode || ''
    }));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (items.length === 0) {
      setError('Your cart is empty.');
      return;
    }
    if (hasUnavailable) {
      setError('Please remove unavailable items from your cart before placing an order.');
      return;
    }
    if (form.customerName.trim().length < 2) {
      setError('Please enter the recipient full name.');
      return;
    }
    if (form.phone.trim().length < 7) {
      setError('Please enter a valid contact phone number.');
      return;
    }
    if (!form.street.trim() || !form.city.trim() || !form.postalCode.trim()) {
      setError('Street address, city, and postal code are required.');
      return;
    }

    setSubmitting(true);
    try {
      let resolvedCoords = isValidCoord(form.coordinates) ? form.coordinates : null;
      let resolvedFormatted = form.formattedAddress || '';
      let resolvedConfirmed = Boolean(resolvedCoords && form.locationConfirmed);

      if (!resolvedCoords) {
        const geo = await geocodeDeliveryAddress({
          street: form.street.trim(),
          city: form.city.trim(),
          postalCode: form.postalCode.trim()
        });
        if (!geo?.found || !isValidCoord(geo.location)) {
          setError(
            'Could not accurately resolve coordinates for this address. Please click on the map above to select your delivery location.'
          );
          setSubmitting(false);
          return;
        }
        resolvedCoords = { lat: geo.location.lat, lng: geo.location.lng };
        resolvedFormatted = geo.location.displayName || '';
        resolvedConfirmed = true;
        setForm((prev) => ({
          ...prev,
          coordinates: resolvedCoords,
          formattedAddress: resolvedFormatted,
          locationConfirmed: true
        }));
      }

      const addressPayload = {
        street: form.street.trim(),
        city: form.city.trim(),
        postalCode: form.postalCode.trim(),
        instructions: form.instructions.trim(),
        formattedAddress: resolvedFormatted,
        locationConfirmed: resolvedConfirmed,
        coordinates: resolvedCoords
      };

      saveDeliveryAddress(addressPayload);
      updateSavedAddress(addressPayload)
        .then(() => refreshUser?.())
        .catch(() => {});

      const data = await placeOrder({
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity
        })),
        deliveryAddress: addressPayload,
        paymentMethod
      });

      clearCart();
      if (paymentMethod === 'COD') {
        navigate(`/orders/success/${data.order._id}`, {
          replace: true,
          state: { order: data.order, activityHistory: data.activityHistory }
        });
      } else {
        setPendingOrder(data.order);
      }
    } catch (err) {
      setError(err.message || 'Could not place order. Please review your details.');
    } finally {
      setSubmitting(false);
    }
  }

  if (pendingOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Complete Demo Payment</h1>
          <p className="text-sm text-ink/75">
            Your order is saved. Finish this simulated payment step to activate delivery dispatch.
          </p>
        </div>

        <DemoPaymentSimulator
          order={pendingOrder}
          initialMethod={paymentMethod}
          initialSubMethod={paymentSubMethod}
          onOrderUpdated={(updatedOrder) => setPendingOrder(updatedOrder)}
          onCompleted={(updatedOrder, payment) => {
            navigate(`/orders/success/${updatedOrder._id}`, {
              replace: true,
              state: { order: updatedOrder, payment }
            });
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link to={`/orders/${pendingOrder._id}`} className="font-medium text-pine hover:text-forest">
            View Order Details &amp; Pay Later
          </Link>
          <Link to="/orders" className="text-ink/70 hover:text-forest">
            Go to My Orders
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <StatusState
          tone="empty"
          title="Your cart is empty"
          description="Add products before checking out."
          actionLabel="Browse Products"
          onAction={() => navigate('/products')}
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">Checkout</h1>
        <p className="text-sm text-ink/75">
          Confirm delivery details. Totals are validated and calculated securely on our server.
        </p>
      </div>

      {error ? <StatusState tone="error" title="Checkout validation" description={error} /> : null}

      <div className="grid gap-6 lg:grid-cols-3 items-start">
        <Card className="lg:col-span-2">
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <h2 className="text-lg font-semibold text-forest">Delivery Information</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="chk-name" className="block text-sm font-medium text-forest">
                  Customer name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={form.customerName}
                  onChange={(e) => updateField('customerName', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chk-phone" className="block text-sm font-medium text-forest">
                  Phone number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="chk-street" className="block text-sm font-medium text-forest">
                Delivery street address *
              </label>
              <input
                id="chk-street"
                type="text"
                required
                value={form.street}
                onChange={(e) => updateField('street', e.target.value)}
                placeholder="42 MG Road, Apartment 4B"
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="chk-city" className="block text-sm font-medium text-forest">
                  City *
                </label>
                <input
                  id="chk-city"
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  placeholder="Bengaluru"
                  className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chk-postal" className="block text-sm font-medium text-forest">
                  Postal code *
                </label>
                <input
                  id="chk-postal"
                  type="text"
                  required
                  value={form.postalCode}
                  onChange={(e) => updateField('postalCode', e.target.value)}
                  placeholder="560001"
                  className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="chk-notes" className="block text-sm font-medium text-forest">
                Additional delivery instructions
              </label>
              <textarea
                id="chk-notes"
                rows={3}
                value={form.instructions}
                onChange={(e) => updateField('instructions', e.target.value)}
                placeholder="Gate code, landmark, or contactless drop-off instructions"
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>

            <AddressLocationPicker
              street={form.street}
              city={form.city}
              postalCode={form.postalCode}
              coordinates={form.coordinates}
              locationConfirmed={form.locationConfirmed}
              formattedAddress={form.formattedAddress}
              onChangeLocation={handlePickerLocationChange}
              onAddressFieldsFill={handleReverseFill}
            />

            <div className="space-y-3 border-t border-border pt-4">
              <h2 className="text-lg font-semibold text-forest">Payment Method (Demo)</h2>
              <DemoPaymentMethodSelector
                method={paymentMethod}
                subMethod={paymentSubMethod}
                onSelectMethod={setPaymentMethod}
                onSelectSubMethod={setPaymentSubMethod}
                disabled={submitting}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link to="/cart" className="text-sm font-medium text-pine hover:text-forest">
                Return to cart
              </Link>
              <Button type="submit" size="lg" disabled={submitting || hasUnavailable}>
                <Lock className="w-4 h-4" />
                {submitting
                  ? 'Placing order...'
                  : paymentMethod === 'COD'
                    ? `Place Order · ${formatCurrency(total)}`
                    : `Place Order & Pay (Demo) · ${formatCurrency(total)}`}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold text-forest">Order Summary</h2>
          <ul className="divide-y divide-border text-sm">
            {items.map((item) => (
              <li key={item.productId} className="py-2.5 flex justify-between gap-3">
                <span className="text-ink/85">
                  {item.name} <span className="text-ink/60">× {item.quantity}</span>
                </span>
                <span className="font-medium text-forest shrink-0">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="space-y-2 border-t border-border pt-3 text-sm">
            <div className="flex justify-between">
              <span className="text-ink/75">Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/75">Delivery charge</span>
              <span className="text-pine">
                {deliveryCharge === 0 ? 'Free' : formatCurrency(deliveryCharge)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/75">Payment option</span>
              <span className="font-medium text-forest">
                {formatPaymentMethodLabel(paymentMethod, paymentSubMethod)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-forest pt-1">
              <span>Final total</span>
              <span>{formatCurrency(total)}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
