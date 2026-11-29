import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, CreditCard, MapPin, Navigation, Radio, RefreshCw, Truck } from 'lucide-react';
import { useAsyncFetch } from '../hooks/useAsyncFetch.js';
import { useRoadRoute } from '../hooks/useRoadRoute.js';
import { fetchOrderById } from '../services/orderService.js';
import { formatPaymentMethodLabel } from '../services/paymentService.js';
import { createSocket } from '../services/socket.js';
import { formatCurrency, formatDateTime } from '../utils/format.js';
import {
  DEFAULT_PICKUP_HUB,
  deriveUnifiedTrackingView,
  formatDistance,
  formatEtaDuration,
  getActiveTargetForOrder,
  isValidCoord
} from '../utils/navigation.js';
import { OrderStatusBadge } from '../components/common/OrderStatusBadge.jsx';
import { PaymentStatusBadge } from '../components/common/PaymentStatusBadge.jsx';
import { OrderTimeline } from '../components/orders/OrderTimeline.jsx';
import { DemoPaymentSimulator } from '../components/payments/DemoPaymentPanel.jsx';
import { LiveTrackingMap } from '../components/tracking/LiveTrackingMap.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

const STALE_GPS_MS = 45 * 1000;

export default function OrderDetails() {
  const { id } = useParams();
  const [socketConnected, setSocketConnected] = useState(false);
  const [liveTracking, setLiveTracking] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const latestRecordedMsRef = useRef(0);

  const fetcher = useCallback(async () => {
    const data = await fetchOrderById(id);
    return {
      order: data.order,
      activityHistory: data.activityHistory || [],
      latestLocation: data.latestLocation || null,
      tracking: data.tracking || null,
      payments: data.payments || []
    };
  }, [id]);

  const {
    loading,
    error,
    data,
    reload: loadOrder
  } = useAsyncFetch(fetcher, {
    initialData: {
      order: null,
      activityHistory: [],
      latestLocation: null,
      tracking: null,
      payments: []
    }
  });

  useEffect(() => {
    const ticker = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(ticker);
  }, []);

  useEffect(() => {
    latestRecordedMsRef.current = 0;
    const socket = createSocket();

    function applyTrackingPayload(payload) {
      if (payload?.orderId !== id) return;
      const incomingMs = new Date(payload.recordedAt || payload.timestamp || Date.now()).getTime();
      if (Number.isFinite(incomingMs) && incomingMs < latestRecordedMsRef.current) {
        return;
      }
      if (Number.isFinite(incomingMs)) {
        latestRecordedMsRef.current = incomingMs;
      }
      setLiveTracking(payload);
    }

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('join:order', id);
      loadOrder();
    });
    socket.on('disconnect', () => {
      setSocketConnected(false);
    });
    socket.on('order:statusUpdated', (payload) => {
      if (payload?.orderId === id) {
        loadOrder();
      }
    });
    socket.on('order:riderAssigned', (payload) => {
      if (payload?.orderId === id) {
        loadOrder();
      }
    });
    socket.on('payment:updated', (payload) => {
      if (payload?.orderId === id) {
        loadOrder();
      }
    });
    socket.on('rider:trackingStopped', (payload) => {
      if (payload?.orderId === id) {
        setLiveTracking((prev) => (prev ? { ...prev, trackingMode: 'IDLE' } : prev));
        loadOrder();
      }
    });
    socket.on('tracking:updated', applyTrackingPayload);
    socket.on('rider:locationUpdated', applyTrackingPayload);

    return () => {
      socket.emit('leave:order', id);
      socket.disconnect();
    };
  }, [id, loadOrder]);

  const state = {
    loading,
    error,
    order: data?.order || null,
    activityHistory: data?.activityHistory || [],
    latestLocation: data?.latestLocation || null,
    payments: data?.payments || []
  };
  const latestPayment = state.payments[0] || null;

  const activeTracking =
    liveTracking && liveTracking.orderId === id ? liveTracking : data?.tracking || null;

  const riderCoord =
    typeof activeTracking?.latitude === 'number' && typeof activeTracking?.longitude === 'number'
      ? {
          lat: activeTracking.latitude,
          lng: activeTracking.longitude,
          accuracy: activeTracking.accuracy ?? null,
          heading: activeTracking.heading ?? null,
          speed: activeTracking.speed ?? null,
          timestamp: activeTracking.timestamp,
          source: activeTracking.source || 'GPS'
        }
      : state.latestLocation
        ? {
            lat: state.latestLocation.latitude,
            lng: state.latestLocation.longitude,
            accuracy: state.latestLocation.accuracy ?? null,
            heading: state.latestLocation.heading ?? null,
            speed: state.latestLocation.speed ?? null,
            timestamp: state.latestLocation.timestamp,
            source: state.latestLocation.source || 'GPS'
          }
        : typeof state.order?.assignedRider?.currentLocation?.lat === 'number' &&
            typeof state.order?.assignedRider?.currentLocation?.lng === 'number'
          ? {
              lat: state.order.assignedRider.currentLocation.lat,
              lng: state.order.assignedRider.currentLocation.lng,
              accuracy: state.order.assignedRider.locationTelemetry?.accuracy ?? null,
              heading: state.order.assignedRider.locationTelemetry?.heading ?? null,
              speed: state.order.assignedRider.locationTelemetry?.speed ?? null,
              timestamp: state.order.assignedRider.lastLocationUpdate,
              source: state.order.assignedRider.locationTelemetry?.source || 'GPS'
            }
          : null;

  const pickupPoint = isValidCoord(state.order?.pickupLocation)
    ? state.order.pickupLocation
    : state.order
      ? DEFAULT_PICKUP_HUB
      : null;

  const destinationPoint = isValidCoord(state.order?.deliveryAddress?.coordinates)
    ? {
        lat: state.order.deliveryAddress.coordinates.lat,
        lng: state.order.deliveryAddress.coordinates.lng,
        label: state.order.deliveryAddress.street || 'Your Delivery Location'
      }
    : null;

  const activeTarget = getActiveTargetForOrder(state.order);
  const routeOrigin =
    isValidCoord(riderCoord)
      ? riderCoord
      : state.order?.status === 'PICKED_UP'
        ? pickupPoint
        : null;

  const {
    route: fallbackRoute,
    progress: fallbackProgress,
    routingError: fallbackRoutingError
  } = useRoadRoute({
    origin: routeOrigin,
    destination: activeTarget?.point || null,
    active: Boolean(
      state.order && state.order.status !== 'DELIVERED' && !activeTracking?.routeAvailable
    )
  });

  const { route: roadRoute, progress: routeProgress, closestIndex, routingError } =
    deriveUnifiedTrackingView({
      serverTracking: activeTracking,
      fallbackRoute,
      fallbackProgress,
      fallbackRoutingError
    });

  const lastUpdateMs = riderCoord?.timestamp ? new Date(riderCoord.timestamp).getTime() : 0;
  const ageMs = lastUpdateMs ? Math.max(0, nowMs - lastUpdateMs) : Infinity;
  const isStaleGps = Boolean(riderCoord) && (!socketConnected || ageMs > STALE_GPS_MS);

  const trackingStatusBadge = !riderCoord
    ? { label: 'Awaiting Rider GPS', variant: 'neutral' }
    : !socketConnected
      ? { label: `Disconnected · Last update ${formatDateTime(riderCoord.timestamp)}`, variant: 'warning' }
      : isStaleGps
        ? { label: `Stale Update · Last update ${formatDateTime(riderCoord.timestamp)}`, variant: 'warning' }
        : riderCoord.source === 'SIMULATED'
          ? { label: 'Demo Route Active', variant: 'sage' }
          : { label: 'Live GPS Active', variant: 'sage' };

  const etaDisplay = roadRoute?.available
    ? formatEtaDuration(routeProgress?.remainingDurationSeconds)
    : state.order?.estimatedDeliveryTime
      ? formatDateTime(state.order.estimatedDeliveryTime)
      : 'ETA unavailable';

  const progressPct =
    typeof routeProgress?.progressPercent === 'number' ? routeProgress.progressPercent : null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-pine hover:text-forest"
        >
          <ArrowLeft className="w-4 h-4" /> Back to My Orders
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant={socketConnected ? 'sage' : 'warning'}>
            <Radio className="w-3 h-3" />
            {socketConnected ? 'Live Updates On' : 'Reconnecting'}
          </Badge>
          <Button variant="outline" size="sm" onClick={loadOrder}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Status
          </Button>
        </div>
      </div>

      {state.loading ? (
        <StatusState tone="loading" title="Loading order details..." />
      ) : state.error ? (
        <StatusState
          tone="error"
          title="Could not load order"
          description={state.error}
          actionLabel="Retry"
          onAction={loadOrder}
        />
      ) : state.order ? (
        <div className="space-y-6">
          <Card className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-forest">
                  Order #{state.order._id.slice(-8).toUpperCase()}
                </h1>
                <p className="text-xs font-mono text-ink/60 mt-1">ID: {state.order._id}</p>
                <p className="text-xs text-ink/65 mt-1">
                  Placed {formatDateTime(state.order.createdAt)} · Estimated arrival:{' '}
                  {etaDisplay}
                </p>
              </div>
              <OrderStatusBadge status={state.order.status} />
            </div>

            <OrderTimeline
              status={state.order.status}
              activityHistory={state.activityHistory}
            />
          </Card>

          {state.order.status !== 'DELIVERED' ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-forest flex items-center gap-2">
                    <Navigation className="w-4 h-4 text-pine" /> Live Delivery Map
                  </h2>
                  <p className="text-xs text-ink/70">
                    {state.order.status === 'ACCEPTED'
                      ? 'Rider is en route to pickup hub'
                      : state.order.status === 'PICKED_UP'
                        ? 'Rider is heading to your delivery location'
                        : 'Preparing delivery route'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {riderCoord?.source === 'SIMULATED' ? (
                    <Badge variant="warning">DEMO / SIMULATED</Badge>
                  ) : null}
                  <Badge variant={trackingStatusBadge.variant}>{trackingStatusBadge.label}</Badge>
                </div>
              </div>

              {progressPct !== null ? (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-ink/70">
                    <span>Route Progress</span>
                    <span className="font-semibold text-forest">{progressPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-ivory border border-border overflow-hidden">
                    <div
                      className="h-full bg-forest transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
                    />
                  </div>
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-xl bg-ivory border border-border p-3">
                  <span className="text-ink/60">Distance Remaining</span>
                  <p className="font-semibold text-forest mt-0.5">
                    {roadRoute?.available
                      ? formatDistance(routeProgress?.remainingDistanceMeters)
                      : 'Unavailable'}
                  </p>
                </div>
                <div className="rounded-xl bg-ivory border border-border p-3">
                  <span className="text-ink/60">Estimated Arrival</span>
                  <p className="font-semibold text-forest mt-0.5 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-pine" />
                    {roadRoute?.available
                      ? formatEtaDuration(routeProgress?.remainingDurationSeconds)
                      : 'ETA unavailable'}
                  </p>
                </div>
                <div className="rounded-xl bg-ivory border border-border p-3">
                  <span className="text-ink/60">Latest GPS Timestamp</span>
                  <p className="font-semibold text-forest mt-0.5">
                    {riderCoord?.timestamp ? formatDateTime(riderCoord.timestamp) : 'No GPS signal yet'}
                  </p>
                </div>
              </div>

              <LiveTrackingMap
                riderPosition={riderCoord}
                riderLabel={state.order?.assignedRider?.user?.name || 'Delivery Partner'}
                riderHeading={riderCoord?.heading ?? null}
                isSimulated={riderCoord?.source === 'SIMULATED'}
                isStale={isStaleGps}
                pickupPoint={pickupPoint}
                destinationPoint={destinationPoint}
                routeGeometry={roadRoute?.geometry || null}
                closestIndex={closestIndex}
                routingError={routingError}
                ariaLabel="Customer live delivery tracking map"
              />
            </Card>
          ) : (
            <StatusState
              tone="success"
              title="Delivery Completed"
              description={`Order delivered${
                state.order.trackingCompletedAt
                  ? ` at ${formatDateTime(state.order.trackingCompletedAt)}`
                  : ''
              }. Live GPS tracking has stopped.`}
            />
          )}

          <div className="grid gap-6 md:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="text-base font-semibold text-forest flex items-center gap-2">
                <MapPin className="w-4 h-4 text-pine" /> Delivery Destination
              </h2>
              <div className="text-sm text-ink/80 space-y-1">
                <p>{state.order.deliveryAddress.street}</p>
                <p>
                  {state.order.deliveryAddress.city} · {state.order.deliveryAddress.postalCode}
                </p>
                {destinationPoint ? (
                  <p className="text-xs font-mono text-ink/60 pt-1">
                    Confirmed pin: {destinationPoint.lat.toFixed(5)}, {destinationPoint.lng.toFixed(5)}
                  </p>
                ) : null}
                {state.order.deliveryAddress.instructions ? (
                  <p className="text-xs text-ink/65 pt-1">
                    Instructions: {state.order.deliveryAddress.instructions}
                  </p>
                ) : null}
              </div>
            </Card>

            <Card className="space-y-3">
              <h2 className="text-base font-semibold text-forest flex items-center gap-2">
                <Truck className="w-4 h-4 text-pine" /> Delivery Partner
              </h2>
              {state.order.assignedRider?.user ? (
                <div className="text-sm text-ink/80 space-y-1">
                  <p className="font-medium text-forest">{state.order.assignedRider.user.name}</p>
                  <p>{state.order.assignedRider.user.phone}</p>
                </div>
              ) : (
                <p className="text-sm text-ink/70">
                  Awaiting delivery partner assignment. Milestone updates appear automatically as your
                  order progresses.
                </p>
              )}
            </Card>
          </div>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-forest flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-pine" /> Payment Information
              </h2>
              <PaymentStatusBadge
                status={state.order.paymentStatus}
                method={latestPayment?.method || state.order.paymentMethod}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-xl bg-ivory border border-border p-3">
                <span className="text-ink/60">Payment Method</span>
                <p className="font-semibold text-forest mt-0.5">
                  {formatPaymentMethodLabel(
                    latestPayment?.method || state.order.paymentMethod,
                    latestPayment?.providerLabel
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-ivory border border-border p-3">
                <span className="text-ink/60">Amount</span>
                <p className="font-semibold text-forest mt-0.5">
                  {formatCurrency(latestPayment?.amount ?? state.order.totalAmount)}
                </p>
              </div>
              <div className="rounded-xl bg-ivory border border-border p-3">
                <span className="text-ink/60">Transaction ID</span>
                <p className="font-mono font-semibold text-forest mt-0.5 truncate">
                  {latestPayment?.transactionId || state.order.paymentTransactionId || 'Not initiated'}
                </p>
              </div>
              <div className="rounded-xl bg-ivory border border-border p-3">
                <span className="text-ink/60">Timestamp</span>
                <p className="font-semibold text-forest mt-0.5">
                  {state.order.paidAt || latestPayment?.processedAt
                    ? formatDateTime(state.order.paidAt || latestPayment.processedAt)
                    : state.order.paymentMethod === 'COD'
                      ? 'Due on delivery'
                      : 'Awaiting payment'}
                </p>
              </div>
            </div>

            {state.order.paymentMethod &&
            state.order.paymentMethod !== 'COD' &&
            state.order.paymentStatus !== 'PAID' ? (
              <DemoPaymentSimulator
                order={state.order}
                initialMethod={state.order.paymentMethod}
                initialSubMethod={latestPayment?.providerLabel}
                onOrderUpdated={() => loadOrder()}
                onCompleted={() => loadOrder()}
              />
            ) : null}
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-forest">Items Ordered</h2>
            <ul className="divide-y divide-border text-sm">
              {state.order.items.map((item, idx) => (
                <li key={idx} className="py-3 flex justify-between gap-3">
                  <span>
                    {item.name} <span className="text-ink/60">× {item.quantity}</span>
                  </span>
                  <span className="font-semibold text-forest">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-t border-border pt-3 flex justify-between font-bold text-forest">
              <span>Total Amount</span>
              <span>{formatCurrency(state.order.totalAmount)}</span>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
