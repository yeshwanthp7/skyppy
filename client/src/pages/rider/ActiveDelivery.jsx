import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { ArrowLeft, Banknote, MapPin, Phone, Store } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { useRoadRoute } from '../../hooks/useRoadRoute.js';
import { collectCodPayment, getRiderPaymentLabel } from '../../services/paymentService.js';
import {
  acceptRiderAssignment,
  confirmRiderDelivery,
  confirmRiderPickup,
  fetchRiderAssignmentById,
  fetchRiderDashboard
} from '../../services/riderService.js';
import { formatCurrency } from '../../utils/format.js';
import {
  DEFAULT_PICKUP_HUB,
  deriveUnifiedTrackingView,
  getActiveTargetForOrder,
  isValidCoord
} from '../../utils/navigation.js';
import { PaymentStatusBadge } from '../../components/common/PaymentStatusBadge.jsx';
import { DeliveryStatus } from '../../components/rider/DeliveryStatus.jsx';
import { LocationSharing } from '../../components/rider/LocationSharing.jsx';
import { RiderMap } from '../../components/rider/RiderMap.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function ActiveDelivery() {
  const { id } = useParams();
  const outletCtx = useOutletContext() || {};
  const subscribeRiderEvents = outletCtx.subscribeRiderEvents;
  const joinOrderRoom = outletCtx.joinOrderRoom;
  const leaveOrderRoom = outletCtx.leaveOrderRoom;

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [livePosition, setLivePosition] = useState(null);
  const [liveTracking, setLiveTracking] = useState(null);

  const fetcher = useCallback(async () => {
    if (id) {
      return fetchRiderAssignmentById(id);
    }
    const dash = await fetchRiderDashboard();
    if (!dash.activeDelivery) {
      return { order: null, riderLocations: [], tracking: null };
    }
    return fetchRiderAssignmentById(dash.activeDelivery._id);
  }, [id]);

  const { loading, error, data, reload } = useAsyncFetch(fetcher);
  const order = data?.order || null;
  const orderId = order?._id || null;

  useEffect(() => {
    if (!orderId || !joinOrderRoom) return undefined;
    joinOrderRoom(orderId);
    return () => leaveOrderRoom?.(orderId);
  }, [orderId, joinOrderRoom, leaveOrderRoom]);

  useEffect(() => {
    if (!subscribeRiderEvents) return undefined;
    return subscribeRiderEvents((event, payload) => {
      const targetOrderId = id || orderId;
      if (!targetOrderId || payload?.orderId !== targetOrderId) return;

      if (event === 'tracking:updated' || event === 'rider:locationUpdated') {
        setLiveTracking(payload);
        if (typeof payload.latitude === 'number' && typeof payload.longitude === 'number') {
          setLivePosition({
            lat: payload.latitude,
            lng: payload.longitude,
            accuracy: payload.accuracy ?? null,
            heading: payload.heading ?? null,
            speed: payload.speed ?? null,
            source: payload.source || 'GPS',
            timestamp: payload.timestamp
          });
        }
        return;
      }

      if (
        event === 'order:statusUpdated' ||
        event === 'payment:updated' ||
        event === 'rider:trackingStopped'
      ) {
        if (event === 'rider:trackingStopped') {
          setLiveTracking((prev) => (prev ? { ...prev, trackingMode: 'IDLE' } : prev));
        }
        reload();
      }
    });
  }, [subscribeRiderEvents, id, orderId, reload]);

  const authoritativeTracking =
    liveTracking && liveTracking.orderId === orderId ? liveTracking : data?.tracking || null;

  const latestStoredLoc = data?.riderLocations?.[0];
  const mapPosition =
    typeof authoritativeTracking?.latitude === 'number' &&
    typeof authoritativeTracking?.longitude === 'number'
      ? {
          lat: authoritativeTracking.latitude,
          lng: authoritativeTracking.longitude,
          accuracy: authoritativeTracking.accuracy ?? null,
          heading: authoritativeTracking.heading ?? null,
          speed: authoritativeTracking.speed ?? null,
          source: authoritativeTracking.source || 'GPS',
          timestamp: authoritativeTracking.timestamp
        }
      : livePosition ||
        (latestStoredLoc
          ? {
              lat: latestStoredLoc.latitude,
              lng: latestStoredLoc.longitude,
              accuracy: latestStoredLoc.accuracy ?? null,
              heading: latestStoredLoc.heading ?? null,
              speed: latestStoredLoc.speed ?? null,
              source: latestStoredLoc.source || 'GPS'
            }
          : null);

  const pickupPoint = isValidCoord(order?.pickupLocation)
    ? order.pickupLocation
    : order
      ? DEFAULT_PICKUP_HUB
      : null;

  const destinationPoint = isValidCoord(order?.deliveryAddress?.coordinates)
    ? {
        lat: order.deliveryAddress.coordinates.lat,
        lng: order.deliveryAddress.coordinates.lng,
        label: order.deliveryAddress.street || 'Customer Destination'
      }
    : null;

  const activeTarget = getActiveTargetForOrder(order);
  const routeOrigin = mapPosition || (order?.status === 'PICKED_UP' ? pickupPoint : null);

  const {
    route: fallbackRoute,
    progress: fallbackProgress,
    routingError: fallbackRoutingError
  } = useRoadRoute({
    origin: routeOrigin,
    destination: activeTarget?.point || null,
    active: Boolean(
      order && order.status !== 'DELIVERED' && !authoritativeTracking?.routeAvailable
    )
  });

  const { route, progress, closestIndex, routingError } = deriveUnifiedTrackingView({
    serverTracking: authoritativeTracking,
    fallbackRoute,
    fallbackProgress,
    fallbackRoutingError
  });

  async function runAction(actionFn) {
    if (!data?.order?._id) return;
    setBusy(true);
    setActionError('');
    try {
      const res = await actionFn(data.order._id);
      if (res?.tracking) setLiveTracking(res.tracking);
      await reload();
    } catch (err) {
      setActionError(err.message || 'Operation failed');
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) {
    return <StatusState tone="loading" title="Loading active delivery..." />;
  }

  if (error && !data) {
    return (
      <StatusState
        tone="error"
        title="Could not load delivery"
        description={error}
        actionLabel="Retry"
        onAction={reload}
      />
    );
  }

  if (!order) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-forest">Active Delivery</h1>
        <StatusState
          tone="empty"
          title="No active delivery right now"
          description="Accept an order from your Requests page to start delivery tracking."
        />
        <Link to="/rider/assignments" className="text-sm font-semibold text-pine underline">
          Go to Delivery Requests
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/rider/assignments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-pine hover:text-forest"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Requests
        </Link>
        <span className="font-mono text-sm font-bold text-forest">
          Order #{order._id.slice(-8).toUpperCase()}
        </span>
      </div>

      {actionError ? <StatusState tone="error" title="Action failed" description={actionError} /> : null}

      <DeliveryStatus
        status={order.status}
        busy={busy}
        onAccept={() => runAction(acceptRiderAssignment)}
        onPickup={() => runAction(confirmRiderPickup)}
        onDeliver={() => runAction(confirmRiderDelivery)}
      />

      <LocationSharing
        orderId={order._id}
        orderStatus={order.status}
        authoritativeTracking={authoritativeTracking}
        routeProgress={progress}
        onLocationUpdate={(pos) => setLivePosition(pos)}
        onTrackingUpdate={(trk) => setLiveTracking(trk)}
      />

      <RiderMap
        riderPosition={mapPosition}
        pickupPoint={pickupPoint}
        destinationPoint={destinationPoint}
        route={route}
        routeProgress={progress}
        closestIndex={closestIndex}
        routingError={routingError}
        orderStatus={order.status}
        orderLabel={`Order #${order._id.slice(-8).toUpperCase()} (${order.status})`}
      />

      <div className="grid gap-5 md:grid-cols-2">
        <Card padding="p-5" className="space-y-3">
          <h2 className="text-base font-semibold text-forest flex items-center gap-2">
            <Store className="w-4 h-4 text-pine" /> Pickup &amp; Items
          </h2>
          <p className="text-xs text-ink/70">Skyppy Central Kitchen &amp; Pharmacy Hub, Bengaluru</p>
          <ul className="divide-y divide-border text-sm">
            {order.items.map((item, idx) => (
              <li key={idx} className="py-2 flex justify-between">
                <span>
                  {item.name} × {item.quantity}
                </span>
                <span className="font-semibold text-forest">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between font-bold text-forest text-sm pt-1 border-t border-border">
            <span>Order Total</span>
            <span>{formatCurrency(order.totalAmount)}</span>
          </div>
          <div className="rounded-xl bg-ivory border border-border p-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge
                variant={
                  order.paymentMethod !== 'COD' && order.paymentStatus === 'PAID' ? 'sage' : 'warning'
                }
              >
                {getRiderPaymentLabel(order)}
              </Badge>
              <PaymentStatusBadge status={order.paymentStatus} method={order.paymentMethod} />
            </div>
            {order.paymentMethod === 'COD' && order.paymentStatus !== 'PAID' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-ink/75">
                  Collect {formatCurrency(order.totalAmount)} in cash on delivery.
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => runAction(collectCodPayment)}
                >
                  <Banknote className="w-3.5 h-3.5" /> Mark COD Collected
                </Button>
              </div>
            ) : null}
          </div>
        </Card>

        <Card padding="p-5" className="space-y-3">
          <h2 className="text-base font-semibold text-forest flex items-center gap-2">
            <MapPin className="w-4 h-4 text-pine" /> Customer &amp; Destination
          </h2>
          <div className="text-sm space-y-1">
            <p className="font-semibold text-forest">{order.customer?.name}</p>
            <p className="text-ink/80 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-pine" /> {order.customer?.phone || 'N/A'}
            </p>
            <p className="text-ink/85 pt-2">{order.deliveryAddress?.street}</p>
            <p className="text-ink/85">
              {order.deliveryAddress?.city} · {order.deliveryAddress?.postalCode}
            </p>
            {order.deliveryAddress?.instructions ? (
              <p className="text-xs bg-ivory border border-border rounded-lg p-2.5 mt-2">
                Instructions: {order.deliveryAddress.instructions}
              </p>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
