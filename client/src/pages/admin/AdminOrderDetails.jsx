import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, CreditCard, MapPin, Navigation, Truck, User } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { useRoadRoute } from '../../hooks/useRoadRoute.js';
import {
  assignOrderRider,
  fetchAdminOrderById,
  fetchAdminRiders,
  updateAdminOrderStatus
} from '../../services/adminService.js';
import { formatPaymentMethodLabel } from '../../services/paymentService.js';
import { formatCurrency, formatDateTime } from '../../utils/format.js';
import {
  DEFAULT_PICKUP_HUB,
  deriveUnifiedTrackingView,
  formatDistance,
  formatEtaDuration,
  getActiveTargetForOrder,
  isValidCoord
} from '../../utils/navigation.js';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge.jsx';
import { PaymentStatusBadge } from '../../components/common/PaymentStatusBadge.jsx';
import { OrderTimeline } from '../../components/orders/OrderTimeline.jsx';
import { LiveTrackingMap } from '../../components/tracking/LiveTrackingMap.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

const NEXT_STATUS_ACTION = {
  PLACED: { next: 'ACCEPTED', label: 'Accept Order' },
  ACCEPTED: { next: 'PICKED_UP', label: 'Mark Picked Up' },
  PICKED_UP: { next: 'DELIVERED', label: 'Mark Delivered' }
};

export default function AdminOrderDetails() {
  const { id } = useParams();
  const outletCtx = useOutletContext() || {};
  const subscribeAdminEvents = outletCtx.subscribeAdminEvents;
  const socketConnected = Boolean(outletCtx.socketConnected);

  const [selectedRiderId, setSelectedRiderId] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [mutating, setMutating] = useState(false);
  const [liveTracking, setLiveTracking] = useState(null);

  const fetcher = useCallback(async () => {
    const [orderData, ridersData] = await Promise.all([
      fetchAdminOrderById(id),
      fetchAdminRiders({ availability: true })
    ]);
    return {
      order: orderData.order,
      activityHistory: orderData.activityHistory || [],
      riderLocations: orderData.riderLocations || [],
      tracking: orderData.tracking || null,
      payments: orderData.payments || [],
      availableRiders: ridersData.riders || []
    };
  }, [id]);

  const { loading, error, data, reload } = useAsyncFetch(fetcher);

  useEffect(() => {
    if (!subscribeAdminEvents) return undefined;
    return subscribeAdminEvents((event, payload) => {
      if ((event === 'tracking:updated' || event === 'rider:locationUpdated') && payload?.orderId === id) {
        setLiveTracking(payload);
        return;
      }
      if (!payload?.orderId || payload.orderId === id) {
        reload();
      }
    });
  }, [subscribeAdminEvents, id, reload]);

  const order = data?.order;
  const activeTracking = liveTracking && liveTracking.orderId === id ? liveTracking : data?.tracking || null;
  const riderCoord =
    typeof activeTracking?.latitude === 'number' && typeof activeTracking?.longitude === 'number'
      ? {
          lat: activeTracking.latitude,
          lng: activeTracking.longitude,
          accuracy: activeTracking.accuracy ?? null,
          heading: activeTracking.heading ?? null,
          speed: activeTracking.speed ?? null,
          source: activeTracking.source || 'GPS',
          timestamp: activeTracking.timestamp
        }
      : isValidCoord(order?.assignedRider?.currentLocation)
        ? {
            lat: order.assignedRider.currentLocation.lat,
            lng: order.assignedRider.currentLocation.lng,
            heading: order.assignedRider.locationTelemetry?.heading ?? null,
            source: order.assignedRider.locationTelemetry?.source || 'GPS',
            timestamp: order.assignedRider.lastLocationUpdate
          }
        : null;

  const pickupPoint = isValidCoord(order?.pickupLocation)
    ? order.pickupLocation
    : order
      ? DEFAULT_PICKUP_HUB
      : null;
  const destinationPoint = isValidCoord(order?.deliveryAddress?.coordinates)
    ? {
        lat: order.deliveryAddress.coordinates.lat,
        lng: order.deliveryAddress.coordinates.lng,
        label: order.deliveryAddress.street
      }
    : null;
  const activeTarget = getActiveTargetForOrder(order);

  const { route: fallbackRoute, progress: fallbackProgress, routingError: fallbackRoutingError } = useRoadRoute({
    origin: riderCoord,
    destination: activeTarget?.point || null,
    active: Boolean(order && order.status !== 'DELIVERED' && !activeTracking?.routeAvailable)
  });

  const { route, progress, closestIndex, routingError } = deriveUnifiedTrackingView({
    serverTracking: activeTracking,
    fallbackRoute,
    fallbackProgress,
    fallbackRoutingError
  });

  async function handleStatusTransition(nextStatus) {
    setActionError('');
    setActionSuccess('');
    setMutating(true);
    try {
      await updateAdminOrderStatus(id, nextStatus);
      setActionSuccess(`Order status updated to ${nextStatus}.`);
      await reload();
    } catch (err) {
      setActionError(err.message || 'Status transition failed.');
    } finally {
      setMutating(false);
    }
  }

  async function handleAssignRider(e) {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    if (!selectedRiderId) {
      setActionError('Please select an available rider.');
      return;
    }

    setMutating(true);
    try {
      await assignOrderRider(id, selectedRiderId);
      setSelectedRiderId('');
      setActionSuccess('Rider assigned atomically.');
      await reload();
    } catch (err) {
      setActionError(err.message || 'Failed to assign rider.');
    } finally {
      setMutating(false);
    }
  }

  if (loading && !data) {
    return <StatusState tone="loading" title="Loading order details..." />;
  }

  if (error && !data) {
    return (
      <StatusState
        tone="error"
        title="Could not load order"
        description={error}
        actionLabel="Retry"
        onAction={reload}
      />
    );
  }

  const activityHistory = data?.activityHistory || [];
  const availableRiders = data?.availableRiders || [];
  const payments = data?.payments || [];
  const latestPayment = payments[0] || null;
  const nextStep = order ? NEXT_STATUS_ACTION[order.status] : null;
  const isPaymentDispatchReady =
    !order?.paymentMethod || order.paymentMethod === 'COD' || order.paymentStatus === 'PAID';
  const canAssignRider =
    order && !order.assignedRider && ['PLACED', 'ACCEPTED'].includes(order.status) && isPaymentDispatchReady;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-pine hover:text-forest"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Orders
        </Link>
        <OrderStatusBadge status={order?.status} />
      </div>

      {actionError ? <StatusState tone="error" title="Operation rejected" description={actionError} /> : null}
      {actionSuccess ? <StatusState tone="success" title="Updated" description={actionSuccess} /> : null}

      <div className="grid gap-6 lg:grid-cols-3 items-start">
        <div className="lg:col-span-2 space-y-6">
          <Card className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-forest">
                  Order #{order._id.slice(-8).toUpperCase()}
                </h1>
                <p className="text-xs font-mono text-ink/60 mt-1">ID: {order._id}</p>
                <p className="text-xs text-ink/65 mt-1">
                  Created: {formatDateTime(order.createdAt)}
                </p>
              </div>

              {nextStep ? (
                <Button
                  disabled={mutating}
                  onClick={() => handleStatusTransition(nextStep.next)}
                >
                  {mutating ? 'Updating...' : nextStep.label}
                </Button>
              ) : (
                <span className="text-xs font-semibold text-pine bg-sage/60 px-3 py-1.5 rounded-full">
                  Workflow Completed
                </span>
              )}
            </div>

            <OrderTimeline status={order.status} activityHistory={activityHistory} />
          </Card>

          {order.status !== 'DELIVERED' ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-forest flex items-center gap-2">
                    <Navigation className="w-4 h-4 text-pine" /> Live Order Tracking
                  </h2>
                  <p className="text-xs text-ink/70">
                    Synchronized live rider position, OSRM road route, ETA, and GPS telemetry.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {riderCoord?.source === 'SIMULATED' ? (
                    <Badge variant="warning">DEMO / SIMULATED</Badge>
                  ) : null}
                  <Badge variant={socketConnected && riderCoord ? 'sage' : 'warning'}>
                    {!riderCoord
                      ? 'Awaiting GPS'
                      : socketConnected
                        ? 'Live Stream On'
                        : 'Socket Offline'}
                  </Badge>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-xl bg-ivory border border-border p-3">
                  <span className="text-ink/60">Progress &amp; Distance Left</span>
                  <p className="font-semibold text-forest mt-0.5">
                    {typeof progress?.progressPercent === 'number' ? `${progress.progressPercent}% · ` : ''}
                    {route?.available ? formatDistance(progress?.remainingDistanceMeters) : 'Unavailable'}
                  </p>
                </div>
                <div className="rounded-xl bg-ivory border border-border p-3">
                  <span className="text-ink/60">Estimated Arrival</span>
                  <p className="font-semibold text-forest mt-0.5 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-pine" />
                    {route?.available
                      ? formatEtaDuration(progress?.remainingDurationSeconds)
                      : 'ETA unavailable'}
                  </p>
                </div>
                <div className="rounded-xl bg-ivory border border-border p-3">
                  <span className="text-ink/60">Last GPS Update</span>
                  <p className="font-semibold text-forest mt-0.5">
                    {riderCoord?.timestamp ? formatDateTime(riderCoord.timestamp) : 'Not reported'}
                  </p>
                </div>
              </div>

              <LiveTrackingMap
                riderPosition={riderCoord}
                riderLabel={order.assignedRider?.user?.name || 'Assigned Rider'}
                riderHeading={riderCoord?.heading ?? null}
                isSimulated={riderCoord?.source === 'SIMULATED'}
                isStale={!socketConnected}
                pickupPoint={pickupPoint}
                destinationPoint={destinationPoint}
                routeGeometry={route?.geometry || null}
                closestIndex={closestIndex}
                routingError={routingError}
                ariaLabel="Admin order live tracking map"
              />
            </Card>
          ) : null}

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-forest">Ordered Products</h2>
            <ul className="divide-y divide-border text-sm">
              {order.items.map((item, idx) => (
                <li key={idx} className="py-3 flex justify-between gap-4">
                  <span>
                    {item.name} <span className="text-ink/60">× {item.quantity}</span>
                  </span>
                  <span className="font-semibold text-forest">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-t border-border pt-3 space-y-1.5 text-sm">
              <div className="flex justify-between text-ink/75">
                <span>Subtotal</span>
                <span>{formatCurrency(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-ink/75">
                <span>Delivery Charge</span>
                <span className="text-pine">Free ($0.00)</span>
              </div>
              <div className="flex justify-between text-base font-bold text-forest pt-1">
                <span>Final Amount</span>
                <span>{formatCurrency(order.totalAmount)}</span>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-forest flex items-center gap-2">
              <User className="w-4 h-4 text-pine" /> Customer Details
            </h2>
            <div className="text-sm space-y-1 text-ink/80">
              <p className="font-medium text-forest">{order.customer?.name}</p>
              <p>{order.customer?.email}</p>
              <p>{order.customer?.phone || 'No phone available'}</p>
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-forest flex items-center gap-2">
              <MapPin className="w-4 h-4 text-pine" /> Delivery Address
            </h2>
            <div className="text-sm space-y-1 text-ink/80">
              <p>{order.deliveryAddress?.street}</p>
              <p>
                {order.deliveryAddress?.city} · {order.deliveryAddress?.postalCode}
              </p>
              {order.deliveryAddress?.instructions ? (
                <p className="text-xs text-ink/65 pt-1">
                  Instructions: {order.deliveryAddress.instructions}
                </p>
              ) : null}
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-forest flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-pine" /> Demo Payment
              </h2>
              <PaymentStatusBadge
                status={order.paymentStatus}
                method={latestPayment?.method || order.paymentMethod}
              />
            </div>
            <div className="text-xs space-y-1 text-ink/80">
              <p>
                Method:{' '}
                <span className="font-semibold text-forest">
                  {formatPaymentMethodLabel(
                    latestPayment?.method || order.paymentMethod,
                    latestPayment?.providerLabel
                  )}
                </span>
              </p>
              <p>Amount: {formatCurrency(order.totalAmount)}</p>
              <p className="font-mono break-all">
                Tx ID: {latestPayment?.transactionId || order.paymentTransactionId || 'None yet'}
              </p>
              {order.paidAt || latestPayment?.processedAt ? (
                <p>Processed: {formatDateTime(order.paidAt || latestPayment.processedAt)}</p>
              ) : null}
              <p className="text-[11px] text-ink/60 pt-1">
                Simulated demo record only (no real funds).
              </p>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-forest flex items-center gap-2">
              <Truck className="w-4 h-4 text-pine" /> Rider Assignment
            </h2>

            {order.assignedRider ? (
              <div className="rounded-xl bg-sage/40 border border-pine/20 p-3 text-sm space-y-1">
                <p className="font-semibold text-forest">
                  {order.assignedRider.user?.name || 'Assigned Rider'}
                </p>
                <p className="text-xs text-ink/75">{order.assignedRider.user?.phone}</p>
                <p className="text-xs text-ink/65">{order.assignedRider.user?.email}</p>
              </div>
            ) : canAssignRider ? (
              <form onSubmit={handleAssignRider} className="space-y-3">
                <label htmlFor="assign-rider-select" className="block text-xs font-medium text-ink/75">
                  Select an available delivery partner:
                </label>
                <select
                  id="assign-rider-select"
                  value={selectedRiderId}
                  onChange={(e) => setSelectedRiderId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                >
                  <option value="">Choose rider...</option>
                  {availableRiders.map((rider) => (
                    <option key={rider._id} value={rider._id}>
                      {rider.user?.name} ({rider.activeDeliveriesCount} active)
                    </option>
                  ))}
                </select>
                <Button type="submit" className="w-full" size="sm" disabled={mutating}>
                  {mutating ? 'Assigning...' : 'Assign Rider'}
                </Button>
              </form>
            ) : !isPaymentDispatchReady ? (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                Online demo payment has not completed yet. Rider assignment activates automatically
                once payment succeeds.
              </p>
            ) : (
              <p className="text-xs text-ink/65">
                Rider assignment is closed for orders in {order.status} status.
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
