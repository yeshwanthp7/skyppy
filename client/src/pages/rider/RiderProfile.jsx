import { useCallback, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { fetchRiderProfile, updateRiderProfile } from '../../services/riderService.js';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function RiderProfile() {
  const { refreshUser } = useAuth();
  const fetcher = useCallback(() => fetchRiderProfile(), []);
  const { loading, error, data, reload } = useAsyncFetch(fetcher);

  const [formState, setFormState] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  if (loading && !data) {
    return <StatusState tone="loading" title="Loading partner profile..." />;
  }

  if (error && !data) {
    return <StatusState tone="error" title="Error" description={error} actionLabel="Retry" onAction={reload} />;
  }

  const user = data?.user;
  const rider = data?.rider;
  const activeValues = formState || { name: user?.name || '', phone: user?.phone || '' };

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      await updateRiderProfile({
        name: activeValues.name.trim(),
        phone: activeValues.phone.trim()
      });
      await Promise.all([reload(), refreshUser()]);
      setFormState(null);
      setFeedback({ type: 'success', text: 'Contact profile updated.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Could not update profile' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">Partner Profile</h1>
        <p className="text-sm text-ink/70">View your verification details and update contact info.</p>
      </div>

      {feedback.text ? (
        <StatusState
          tone={feedback.type === 'error' ? 'error' : 'success'}
          title={feedback.type === 'error' ? 'Update failed' : 'Profile saved'}
          description={feedback.text}
        />
      ) : null}

      <div className="grid gap-6 md:grid-cols-2 items-start">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-forest">Account Overview</h2>
            <Badge variant={rider?.availability ? 'sage' : 'neutral'}>
              {rider?.availability ? 'Online' : 'Offline'}
            </Badge>
          </div>

          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs text-ink/60">Email</dt>
              <dd className="font-medium text-forest">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/60">Account Role</dt>
              <dd className="font-medium text-forest">{user?.role}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/60">Completed Deliveries</dt>
              <dd className="font-bold text-pine text-lg">{data?.completedCount ?? 0}</dd>
            </div>
          </dl>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-forest">Update Contact Info</h2>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="rp-name" className="text-xs font-medium text-forest">
                Full name
              </label>
              <input
                id="rp-name"
                type="text"
                required
                value={activeValues.name}
                onChange={(e) => setFormState({ ...activeValues, name: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="rp-phone" className="text-xs font-medium text-forest">
                Phone number
              </label>
              <input
                id="rp-phone"
                type="tel"
                required
                value={activeValues.phone}
                onChange={(e) => setFormState({ ...activeValues, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
