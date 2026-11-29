import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { useRoadRoute } from '../../hooks/useRoadRoute.js';
import { fetchAdminTracking } from '../../services/adminService.js';
import { formatDateTime } from '../../utils/format.js';
import {
  DEFAULT_PICKUP_HUB,
  deriveUnifiedTrackingView,
  formatDistance,
  formatEtaDuration,
  getActiveTargetForOrder,
  isValidCoord
} from '../../utils/navigation.js';
import { DeliveryMap } from '../../components/admin/DeliveryMap.jsx';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

function getFreshnessInfo(lastLocationUpdate, riderAvailable, socketConnected, nowMs) {
  if (!lastLocationUpdate) {
    return { label: 'No GPS Signal', variant: 'neutral', isStale: true };
  }
  const ageSeconds = Math.max(
    0,
    Math.floor((nowMs - new Date(lastLocationUpdate).getTime()) / 1000)
  );
  if (!riderAvailable) {
    return { label: 'Rider Offline', variant: 'error', isStale: true };
  }
  if (!socketConnected) {
    return { label: `Socket Offline (${ageSeconds}s ago)`, variant: 'warning', isStale: true };
  }
  if (ageSeconds <= 45) {
    return { label: `Live (${ageSeconds}s ago)`, variant: 'sage', isStale: false };
  }
  return {
    label: `Stale (${Math.max(1, Math.floor(ageSeconds / 60))}m ago)`,
    variant: 'warning',
    isStale: true
  };
}

export default function AdminTracking() {
  const outletCtx = useOutletContext() || {};
  const subscribeAdminEvents = outletCtx.subscribeAdminEvents;
  const socketConnected = Boolean(outletCtx.socketConnected);

  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [liveTrackingByOrder, setLiveTrackingByOrder] = useState({});
  const [liveRiderById, setLiveRiderById] = useState({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetcher = useCallback(() => fetchAdminTracking(), []);
  const { loading, error, data, reload } = useAsyncFetch(fetcher);

  useEffect(() => {
    const ticker = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (!subscribeAdminEvents) return undefined;
    return subscribeAdminEvents((event, payload) => {
      if ((event === 'tracking:updated' || event === 'rider:locationUpdated') && payload) {
        if (payload.orderId) {
          setLiveTrackingByOrder((prev) => ({
            ...prev,
            [payload.orderId]: payload
          }));
        }
        if (payload.riderId && typeof payload.latitude === 'number') {
          setLiveRiderById((prev) => ({
            ...prev,
            [payload.riderId]: {
              lat: payload.latitude,
              lng: payload.longitude,
              heading: payload.heading ?? null,
              accuracy: payload.accuracy ?? null,
              speed: payload.speed ?? null,
              source: payload.source || 'GPS',
              timestamp: payload.timestamp
            }
          }));
        }
        return;
      }
      reload();
    });
  }, [subscribeAdminEvents, reload]);

  const activeOrders = useMemo(() => data?.activeOrders || [], [data?.activeOrders]);
  const hub = isValidCoord(data?.hub) ? data.hub : DEFAULT_PICKUP_HUB;

  const enrichedOrders = useMemo(
    () =>
      activeOrders.map((order) => {
        const rider = order.assignedRider;
        const tracking = liveTrackingByOrder[order._id] || order.tracking || null;
        const liveOverride = rider?._id ? liveRiderById[rider._id] : null;
        const coord =
          typeof tracking?.latitude === 'number' && typeof tracking?.longitude === 'number'
            ? {
                lat: tracking.latitude,
                lng: tracking.longitude,
                heading: tracking.heading ?? null,
                accuracy: tracking.accuracy ?? null,
                source: tracking.source || 'GPS',
                timestamp: tracking.timestamp
              }
            : liveOverride ||
              (isValidCoord(rider?.currentLocation)
                ? {
                    lat: rider.currentLocation.lat,
                    lng: rider.currentLocation.lng,
                    heading: rider.locationTelemetry?.heading ?? null,
                    accuracy: rider.locationTelemetry?.accuracy ?? null,
                    source: rider.locationTelemetry?.source || 'GPS',
                    timestamp: rider.lastLocationUpdate
                  }
                : null);
        return { order, rider, coord, tracking };
      }),
    [activeOrders, liveTrackingByOrder, liveRiderById]
  );

  const focusedEntry =
    enrichedOrders.find((entry) => entry.order._id === selectedOrderId) ||
    enrichedOrders[0] ||
    null;

  const focusedTracking = focusedEntry?.tracking || null;
  const focusedTarget = getActiveTargetForOrder(focusedEntry?.order);
  const focusedDestination = isValidCoord(focusedEntry?.order?.deliveryAddress?.coordinates)
    ? {
        lat: focusedEntry.order.deliveryAddress.coordinates.lat,
        lng: focusedEntry.order.deliveryAddress.coordinates.lng,
        label: focusedEntry.order.deliveryAddress.street
      }
    : null;

  const {
    route: fallbackRoute,
    progress: fallbackProgress,
    routingError: fallbackRoutingError
  } = useRoadRoute({
    origin: focusedEntry?.coord || null,
    destination: focusedTarget?.point || null,
    active: Boolean(
      focusedEntry?.coord && focusedTarget?.point && !focusedTracking?.routeAvailable
    )
  });

  const {
    route: focusedRoute,
    progress: focusedProgress,
    closestIndex: focusedClosestIndex,
    routingError
  } = deriveUnifiedTrackingView({
    serverTracking: focusedTracking,
    fallbackRoute,
    fallbackProgress,
    fallbackRoutingError
  });

  const extraMarkers = enrichedOrders
    .filter((entry) => entry.coord && entry.order._id !== focusedEntry?.order._id)
    .map((entry) => {
      const freshness = getFreshnessInfo(
        entry.coord.timestamp,
        entry.rider?.availability,
        socketConnected,
        nowMs
      );
      return {
        id: entry.order._id,
        lat: entry.coord.lat,
        lng: entry.coord.lng,
        heading: entry.coord.heading ?? 0,
        source: entry.coord.source,
        isStale: freshness.isStale,
        label: entry.rider?.user?.name || 'Rider',
        sublabel: `Order #${entry.order._id.slice(-8).toUpperCase()} (${entry.order.status})`
      };
    });

  const focusedFreshness = focusedEntry
    ? getFreshnessInfo(
        focusedEntry.coord?.timestamp,
        focusedEntry.rider?.availability,
        socketConnected,
        nowMs
      )
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Live Delivery Monitoring</h1>
          <p className="text-sm text-ink/70">
            Active deliveries, fleet rider positions, road route progress, and GPS freshness.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={socketConnected ? 'sage' : 'warning'}>
            {socketConnected ? 'Admin Room Connected' : 'Socket Disconnected'}
          </Badge>
          <Button variant="outline" size="sm" onClick={reload}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {loading && !data ? (
        <StatusState tone="loading" title="Loading active deliveries..." />
      ) : error ? (
        <StatusState
          tone="error"
          title="Could not load tracking data"
          description={error}
          actionLabel="Retry"
          onAction={reload}
        />
      ) : (
        <>
          {focusedEntry && focusedRoute?.available ? (
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <Card padding="p-3.5">
                <p className="text-ink/60">Focused Order</p>
                <p className="font-mono font-bold text-forest">
                  #{focusedEntry.order._id.slice(-8).toUpperCase()} ({focusedEntry.order.status})
                </p>
              </Card>
              <Card padding="p-3.5">
                <p className="text-ink/60">Road Progress &amp; Distance Left</p>
                <p className="font-semibold text-forest">
                  {focusedProgress.progressPercent ?? 0}% ·{' '}
                  {formatDistance(focusedProgress.remainingDistanceMeters)} remaining
                </p>
              </Card>
              <Card padding="p-3.5">
                <p className="text-ink/60">Road ETA (OSRM)</p>
                <p className="font-semibold text-forest">
                  {formatEtaDuration(focusedProgress.remainingDurationSeconds)}
                </p>
              </Card>
            </div>
          ) : null}

          <DeliveryMap
            riderPosition={
              focusedEntry?.coord
                ? {
                    ...focusedEntry.coord,
                    label: focusedEntry.rider?.user?.name || 'Assigned Rider'
                  }
                : null
            }
            riderHeading={focusedEntry?.coord?.heading ?? null}
            riderLabel={focusedEntry?.rider?.user?.name || 'Assigned Rider'}
            isStale={Boolean(focusedFreshness?.isStale)}
            isSimulated={focusedEntry?.coord?.source === 'SIMULATED'}
            pickupPoint={focusedEntry?.order?.pickupLocation || hub}
            destinationPoint={focusedDestination}
            routeGeometry={focusedRoute?.geometry || null}
            closestIndex={focusedClosestIndex}
            routingError={routingError}
            extraRiders={extraMarkers}
            ariaLabel="Admin live fleet monitoring map"
          />

          {enrichedOrders.length === 0 ? (
            <StatusState
              tone="empty"
              title="No active deliveries right now"
              description="Orders in PLACED, ACCEPTED, or PICKED_UP status appear here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {enrichedOrders.map(({ order, rider, coord, tracking }) => {
                const freshness = getFreshnessInfo(
                  coord?.timestamp,
                  rider?.availability,
                  socketConnected,
                  nowMs
                );
                const isSelected = focusedEntry?.order._id === order._id;

                return (
                  <Card
                    key={order._id}
                    padding="p-5"
                    className={`space-y-3 ${isSelected ? 'ring-2 ring-pine' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/admin/orders/${order._id}`}
                          className="font-mono font-bold text-forest hover:text-pine underline"
                        >
                          #{order._id.slice(-8).toUpperCase()}
                        </Link>
                        {coord?.source === 'SIMULATED' ? (
                          <Badge variant="warning">DEMO / SIMULATED</Badge>
                        ) : null}
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-ink/60">Customer &amp; Destination</p>
                        <p className="font-medium text-forest">{order.customer?.name}</p>
                        <p className="text-ink/70 truncate">{order.deliveryAddress?.street}</p>
                      </div>
                      <div>
                        <p className="text-ink/60">Assigned Rider</p>
                        <p className="font-medium text-forest">
                          {rider?.user?.name || 'Unassigned'}
                        </p>
                      </div>
                      <div>
                        <p className="text-ink/60">Last Known GPS</p>
                        <p className="text-ink/85 font-mono">
                          {coord
                            ? `${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)}`
                            : 'Not reported'}
                        </p>
                      </div>
                      <div>
                        <p className="text-ink/60">Freshness &amp; Last Update</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          <Badge variant={freshness.variant}>{freshness.label}</Badge>
                        </div>
                        {coord?.timestamp ? (
                          <p className="text-[11px] text-ink/60 mt-0.5">
                            {formatDateTime(coord.timestamp)}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 text-xs text-ink/65">
                      <span>
                        ETA:{' '}
                        {typeof tracking?.etaSeconds === 'number'
                          ? formatEtaDuration(tracking.etaSeconds)
                          : order.estimatedDeliveryTime
                            ? formatDateTime(order.estimatedDeliveryTime)
                            : isSelected && focusedRoute?.available
                              ? formatEtaDuration(focusedProgress.remainingDurationSeconds)
                              : 'ETA unavailable'}
                      </span>
                      <Button
                        type="button"
                        variant={isSelected ? 'secondary' : 'outline'}
                        size="sm"
                        onClick={() => setSelectedOrderId(order._id)}
                      >
                        {isSelected ? 'Viewing Route' : 'Track on Map'}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
