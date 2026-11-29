import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bike, CheckCircle2 } from 'lucide-react';
import { applyAsRider } from '../../services/riderService.js';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function RiderRegister() {
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    address: '',
    city: '',
    vehicleType: 'BIKE',
    vehicleRegistrationNumber: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedApplication, setSubmittedApplication] = useState(null);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (form.name.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.phone.trim().length < 7) {
      setError('Please enter a valid phone number.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Password and confirm password do not match.');
      return;
    }
    if (form.address.trim().length < 4 || form.city.trim().length < 2) {
      setError('Residential address and city are required.');
      return;
    }
    if (
      (form.vehicleType === 'BIKE' || form.vehicleType === 'SCOOTER') &&
      form.vehicleRegistrationNumber.trim().length < 4
    ) {
      setError('Vehicle registration number is required for Bike or Scooter.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await applyAsRider({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        address: form.address.trim(),
        city: form.city.trim(),
        vehicleType: form.vehicleType,
        vehicleRegistrationNumber:
          form.vehicleType === 'BICYCLE' ? '' : form.vehicleRegistrationNumber.trim()
      });
      setSubmittedApplication(data.application);
    } catch (err) {
      setError(err.message || 'Could not submit delivery partner application.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedApplication) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
        <Card className="max-w-lg w-full space-y-5 text-center">
          <span className="mx-auto h-12 w-12 rounded-2xl bg-sage text-forest flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-forest">Application Submitted</h1>
            <p className="text-sm text-ink/75">
              Thank you, <strong>{submittedApplication.name}</strong>. Your delivery partner
              application is currently <strong>{submittedApplication.status}</strong> administrator
              approval.
            </p>
          </div>
          <div className="rounded-xl bg-ivory border border-border p-4 text-xs text-ink/80 space-y-1 text-left">
            <p>
              <strong>Email:</strong> {submittedApplication.email}
            </p>
            <p>
              <strong>Vehicle:</strong> {submittedApplication.vehicleType}
              {submittedApplication.vehicleRegistrationNumber
                ? ` (${submittedApplication.vehicleRegistrationNumber})`
                : ''}
            </p>
            <p>
              <strong>City:</strong> {submittedApplication.city}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link to="/rider/login" className="flex-1">
              <Button size="lg" className="w-full">
                Back to Rider Login
              </Button>
            </Link>
            <Link to="/" className="flex-1">
              <Button variant="outline" size="lg" className="w-full">
                Customer Storefront
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4 py-10">
      <Card className="max-w-xl w-full space-y-6">
        <div className="flex items-center gap-3">
          <span className="h-11 w-11 rounded-2xl bg-forest text-white flex items-center justify-center shrink-0">
            <Bike className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-forest">
              Apply to Join Skyppy Track
            </h1>
            <p className="text-xs text-ink/70">
              Delivery partner applications require administrator approval before activation.
            </p>
          </div>
        </div>

        {error ? <StatusState tone="error" title="Application error" description={error} /> : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="rr-name" className="block text-sm font-medium text-forest">
                Full name *
              </label>
              <input
                id="rr-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Rohan Verma"
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="rr-phone" className="block text-sm font-medium text-forest">
                Phone number *
              </label>
              <input
                id="rr-phone"
                type="tel"
                required
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rr-email" className="block text-sm font-medium text-forest">
              Email address *
            </label>
            <input
              id="rr-email"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="partner@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="rr-password" className="block text-sm font-medium text-forest">
                Password *
              </label>
              <input
                id="rr-password"
                type="password"
                required
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="rr-confirm" className="block text-sm font-medium text-forest">
                Confirm password *
              </label>
              <input
                id="rr-confirm"
                type="password"
                required
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={(e) => updateField('confirmPassword', e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="rr-address" className="block text-sm font-medium text-forest">
                Residential address *
              </label>
              <input
                id="rr-address"
                type="text"
                required
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="22 Indiranagar 100ft Rd"
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="rr-city" className="block text-sm font-medium text-forest">
                City *
              </label>
              <input
                id="rr-city"
                type="text"
                required
                value={form.city}
                onChange={(e) => updateField('city', e.target.value)}
                placeholder="Bengaluru"
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="rr-vehicle" className="block text-sm font-medium text-forest">
                Vehicle type *
              </label>
              <select
                id="rr-vehicle"
                value={form.vehicleType}
                onChange={(e) => updateField('vehicleType', e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              >
                <option value="BICYCLE">Bicycle</option>
                <option value="BIKE">Bike</option>
                <option value="SCOOTER">Scooter</option>
              </select>
            </div>

            {form.vehicleType !== 'BICYCLE' ? (
              <div className="space-y-1.5">
                <label htmlFor="rr-reg" className="block text-sm font-medium text-forest">
                  Vehicle registration number *
                </label>
                <input
                  id="rr-reg"
                  type="text"
                  required
                  value={form.vehicleRegistrationNumber}
                  onChange={(e) => updateField('vehicleRegistrationNumber', e.target.value)}
                  placeholder="KA01AB1234"
                  className="w-full px-3.5 py-2.5 text-sm bg-ivory border border-border rounded-xl uppercase focus:outline-none focus:border-pine"
                />
              </div>
            ) : null}
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Submitting application...' : 'Submit Partner Application'}
          </Button>
        </form>

        <div className="text-center text-xs text-ink/75 border-t border-border pt-4 space-y-1.5">
          <p>
            Already an approved delivery partner?{' '}
            <Link to="/rider/login" className="font-semibold text-forest hover:text-pine underline">
              Rider Login
            </Link>
          </p>
          <p>
            Looking to order food or medicines?{' '}
            <Link to="/login" className="font-semibold text-pine hover:text-forest underline">
              Customer Login
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
