import { Navigation, Route as RouteIcon } from 'lucide-react';
import { formatDistance, formatEtaDuration } from '../../utils/navigation.js';
import { LiveTrackingMap } from '../tracking/LiveTrackingMap.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Card } from '../ui/Card.jsx';

export function RiderMap({
  riderPosition,
  pickupPoint,
  destinationPoint,
  route,
  routeProgress,
  closestIndex,
  routingError,
  orderStatus,
  orderLabel
}) {
  const targetLabel =
    orderStatus === 'ACCEPTED'
      ? 'Heading to Pickup Hub'
      : orderStatus === 'PICKED_UP'
        ? 'Delivering to Customer'
        : orderLabel || 'Delivery Route';

  const accuracy = typeof riderPosition?.accuracy === 'number' ? riderPosition.accuracy : null;
  const heading = typeof riderPosition?.heading === 'number' ? riderPosition.heading : null;
  const isSimulated = riderPosition?.source === 'SIMULATED';
  const pct = typeof routeProgress?.progressPercent === 'number' ? routeProgress.progressPercent : null;

  return (
    <Card padding="p-4 sm:p-5" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-forest flex items-center gap-2">
            <Navigation className="w-4 h-4 text-pine" /> Rider Turn-by-Turn Map
          </h2>
          <p className="text-xs text-ink/70">{targetLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {accuracy !== null ? <Badge variant="neutral">GPS ±{accuracy} m</Badge> : null}
          {isSimulated ? <Badge variant="warning">DEMO / SIMULATED</Badge> : null}
          <Badge variant={route?.available ? 'sage' : 'warning'}>
            {route?.available
              ? formatEtaDuration(routeProgress?.remainingDurationSeconds)
              : 'ETA unavailable'}
          </Badge>
        </div>
      </div>

      {pct !== null ? (
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-ink/70">
            <span>Route Progress</span>
            <span className="font-semibold text-forest">{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-ivory border border-border overflow-hidden">
            <div
              className="h-full bg-forest transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
            />
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-xl bg-ivory border border-border p-3">
          <span className="text-ink/60">Distance Remaining</span>
          <p className="font-semibold text-forest mt-0.5">
            {route?.available ? formatDistance(routeProgress?.remainingDistanceMeters) : 'Unavailable'}
          </p>
        </div>
        <div className="rounded-xl bg-ivory border border-border p-3">
          <span className="text-ink/60">Estimated Arrival (OSRM)</span>
          <p className="font-semibold text-forest mt-0.5">
            {route?.available
              ? formatEtaDuration(routeProgress?.remainingDurationSeconds)
              : 'ETA unavailable'}
          </p>
        </div>
        <div className="rounded-xl bg-ivory border border-border p-3">
          <span className="text-ink/60">Next Manoeuvre</span>
          <p className="font-semibold text-forest mt-0.5 flex items-center gap-1">
            <RouteIcon className="w-3.5 h-3.5 text-pine shrink-0" />
            <span className="truncate">
              {routeProgress?.nextStep?.instruction ||
                (route?.available ? 'Continue along route' : 'Awaiting road route')}
            </span>
          </p>
        </div>
      </div>

      <LiveTrackingMap
        riderPosition={riderPosition}
        riderLabel="Your Motorcycle"
        riderHeading={heading}
        isSimulated={isSimulated}
        pickupPoint={pickupPoint}
        destinationPoint={destinationPoint}
        routeGeometry={route?.geometry || null}
        closestIndex={closestIndex}
        routingError={routingError}
        ariaLabel="Rider navigation map"
      />
    </Card>
  );
}
