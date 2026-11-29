import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ClipboardList, Navigation, Truck } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { getRiderPaymentLabel } from '../../services/paymentService.js';
import { fetchRiderDashboard, updateRiderAvailability } from '../../services/riderService.js';
import { formatCurrency, formatDateTime } from '../../utils/format.js';
import { StatCard } from '../../components/admin/StatCard.jsx';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge.jsx';
import { AvailabilityToggle } from '../../components/rider/AvailabilityToggle.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function RiderDashboard() {
  const outletCtx = useOutletContext() || {};
  const subscribeRiderEvents = outletCtx.subscribeRiderEvents;

  const fetcher = useCallback(() => fetchRiderDashboard(), []);
  const { loading, error, data, reload } = useAsyncFetch(fetcher);
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState('');

  useEffect(() => {
    if (!subscribeRiderEvents) return undefined;
    return subscribeRiderEvents(() => {
      reload();
    });
  }, [subscribeRiderEvents, reload]);

  async function handleToggleAvailability(nextAvailability) {
    setToggling(true);
    setToggleError('');
    try {
      await updateRiderAvailability(nextAvailability);
      await reload();
    } catch (err) {
      setToggleError(err.message || 'Could not update availability');
    } finally {
      setToggling(false);
    }
  }

  if (loading && !data) {
    return <StatusState tone="loading" title="Loading partner dashboard..." />;
  }

  if (error && !data) {
    return (
      <StatusState
        tone="error"
        title="Could not load rider dashboard"
        description={error}
        actionLabel="Retry"
        onAction={reload}
      />
    );
  }

  const rider = data?.rider;
  const stats = data?.stats || {};
  const activeDelivery = data?.activeDelivery;
  const recentHistory = data?.recentHistory || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">
          Welcome, {rider?.user?.name || 'Partner'}
        </h1>
        <p className="text-sm text-ink/70">
          {rider?.user?.phone} · {rider?.user?.email}
        </p>
      </div>

      {toggleError ? <StatusState tone="error" title="Update failed" description={toggleError} /> : null}

      <AvailabilityToggle
        availability={Boolean(stats.availability)}
        loading={toggling}
        onToggle={handleToggleAvailability}
      />

      <section className="grid gap-4 grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Assigned Deliveries"
          value={stats.assignedCount ?? 0}
          icon={Truck}
          highlight
        />
        <StatCard
          label="Open Requests"
          value={stats.openRequestsCount ?? 0}
          hint={stats.availability ? 'Available to accept' : 'Go online to accept'}
          icon={ClipboardList}
        />
        <StatCard
          label="Completed"
          value={stats.completedCount ?? 0}
          icon={CheckCircle2}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-forest">Current Active Delivery</h2>
        {activeDelivery ? (
          <Card padding="p-5" className="space-y-4 border-pine/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono font-bold text-forest">
                  #{activeDelivery._id.slice(-8).toUpperCase()}
                </span>
                <p className="text-xs text-ink/65">
                  Customer: {activeDelivery.customer?.name} · {activeDelivery.customer?.phone}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    activeDelivery.paymentMethod !== 'COD' &&
                    activeDelivery.paymentStatus === 'PAID'
                      ? 'sage'
                      : 'warning'
                  }
                >
                  {getRiderPaymentLabel(activeDelivery)}
                </Badge>
                <OrderStatusBadge status={activeDelivery.status} />
              </div>
            </div>

            <p className="text-sm text-ink/85">
              Destination: {activeDelivery.deliveryAddress?.street},{' '}
              {activeDelivery.deliveryAddress?.city} {activeDelivery.deliveryAddress?.postalCode}
            </p>

            <Link to={`/rider/assignments/${activeDelivery._id}`} className="block">
              <Button size="lg" className="w-full sm:w-auto">
                <Navigation className="w-4 h-4" /> Continue Delivery
              </Button>
            </Link>
          </Card>
        ) : (
          <StatusState
            tone="empty"
            title="No active delivery assigned"
            description="Browse incoming requests to accept your next order."
            actionLabel="View Requests"
            onAction={() => {
              window.location.assign('/rider/assignments');
            }}
          />
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-forest">Recent Deliveries</h2>
          <Link to="/rider/history" className="text-sm font-semibold text-pine hover:text-forest inline-flex items-center gap-1">
            Full history <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {recentHistory.length === 0 ? (
          <StatusState tone="empty" title="No completed deliveries yet" />
        ) : (
          <Card padding="p-0" className="divide-y divide-border">
            {recentHistory.map((ord) => (
              <div key={ord._id} className="p-4 flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-mono font-semibold text-forest">
                    #{ord._id.slice(-8).toUpperCase()}
                  </p>
                  <p className="text-xs text-ink/65">
                    {ord.deliveryAddress?.street} · {formatDateTime(ord.updatedAt)}
                  </p>
                </div>
                <div className="text-right">
                  <OrderStatusBadge status={ord.status} />
                  <p className="text-xs font-semibold text-forest mt-1">
                    {formatCurrency(ord.totalAmount)}
                  </p>
                </div>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
