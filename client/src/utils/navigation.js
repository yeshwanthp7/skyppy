const EARTH_RADIUS_M = 6371000;

export const DEFAULT_PICKUP_HUB = Object.freeze({
  name: 'Skyppy Central Kitchen & Pharmacy Hub',
  address: '100 Feet Road, Indiranagar, Bengaluru 560038',
  lat: 12.9784,
  lng: 77.6408
});

export function isValidCoord(point) {
  return (
    Boolean(point) &&
    typeof point.lat === 'number' &&
    typeof point.lng === 'number' &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lng >= -180 &&
    point.lng <= 180
  );
}

// Haversine distance is used ONLY for movement thresholds & polyline progress, never straight-line ETA.
export function haversineMeters(a, b) {
  if (!isValidCoord(a) || !isValidCoord(b)) return Infinity;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeBearingDegrees(from, to) {
  if (!isValidCoord(from) || !isValidCoord(to)) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function getActiveTargetForOrder(order) {
  if (!order) return null;
  const hub = isValidCoord(order.pickupLocation)
    ? order.pickupLocation
    : DEFAULT_PICKUP_HUB;
  const customerCoord = isValidCoord(order.deliveryAddress?.coordinates)
    ? {
        lat: order.deliveryAddress.coordinates.lat,
        lng: order.deliveryAddress.coordinates.lng,
        label: order.deliveryAddress.street || 'Customer Destination'
      }
    : null;

  if (order.status === 'ACCEPTED') {
    return { type: 'PICKUP', point: hub, label: hub.name || 'Pickup Hub' };
  }
  if (order.status === 'PICKED_UP' && customerCoord) {
    return { type: 'CUSTOMER', point: customerCoord, label: customerCoord.label };
  }
  return customerCoord
    ? { type: 'CUSTOMER', point: customerCoord, label: customerCoord.label }
    : { type: 'PICKUP', point: hub, label: hub.name || 'Pickup Hub' };
}

export function computeRouteProgress(riderPos, route) {
  if (
    !route?.available ||
    !Array.isArray(route.geometry) ||
    route.geometry.length < 2
  ) {
    return {
      remainingDistanceMeters: null,
      remainingDurationSeconds: null,
      progressPercent: null,
      nextStep: null
    };
  }

  const pts = route.geometry.map(([lat, lng]) => ({ lat, lng }));
  let totalRoadMeters = 0;
  const cumulative = [0];
  for (let i = 1; i < pts.length; i += 1) {
    totalRoadMeters += haversineMeters(pts[i - 1], pts[i]);
    cumulative.push(totalRoadMeters);
  }

  const effectiveTotal = Math.max(totalRoadMeters, route.distanceMeters || 0, 1);

  let closestIdx = 0;
  if (isValidCoord(riderPos)) {
    let minDist = Infinity;
    for (let i = 0; i < pts.length; i += 1) {
      const d = haversineMeters(riderPos, pts[i]);
      if (d < minDist) {
        minDist = d;
        closestIdx = i;
      }
    }
  }

  const traveledRoadMeters = cumulative[closestIdx] || 0;
  const remainingFraction = Math.max(0, Math.min(1, 1 - traveledRoadMeters / Math.max(totalRoadMeters, 1)));
  const remainingDistanceMeters = isValidCoord(riderPos)
    ? Math.round((route.distanceMeters || effectiveTotal) * remainingFraction)
    : Math.round(route.distanceMeters || effectiveTotal);
  const remainingDurationSeconds =
    typeof route.durationSeconds === 'number' && Number.isFinite(route.durationSeconds)
      ? Math.max(0, Math.round(route.durationSeconds * remainingFraction))
      : null;

  let nextStep = null;
  if (Array.isArray(route.steps) && route.steps.length > 0) {
    if (!isValidCoord(riderPos)) {
      nextStep = route.steps[0];
    } else {
      const upcoming = route.steps.find((step) => {
        if (!Array.isArray(step.location) || step.location.length < 2) return false;
        const distFromRider = haversineMeters(riderPos, {
          lat: step.location[0],
          lng: step.location[1]
        });
        return step.maneuverType !== 'depart' && distFromRider > 15;
      });
      nextStep = upcoming || route.steps[route.steps.length - 1];
    }
  }

  return {
    remainingDistanceMeters,
    remainingDurationSeconds,
    progressPercent: Math.round((1 - remainingFraction) * 100),
    nextStep
  };
}

export function buildInterpolatedRoadSamples(geometry, stepMeters = 35) {
  if (!Array.isArray(geometry) || geometry.length < 2) return [];
  const samples = [];
  for (let i = 0; i < geometry.length - 1; i += 1) {
    const start = { lat: geometry[i][0], lng: geometry[i][1] };
    const end = { lat: geometry[i + 1][0], lng: geometry[i + 1][1] };
    const segLen = haversineMeters(start, end);
    const heading = computeBearingDegrees(start, end);
    const steps = Math.max(1, Math.ceil(segLen / stepMeters));
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      samples.push({
        lat: Number((start.lat + (end.lat - start.lat) * t).toFixed(6)),
        lng: Number((start.lng + (end.lng - start.lng) * t).toFixed(6)),
        heading: Math.round(heading)
      });
    }
  }
  const last = geometry[geometry.length - 1];
  const prev = samples[samples.length - 1] || { lat: geometry[0][0], lng: geometry[0][1] };
  samples.push({
    lat: Number(last[0].toFixed(6)),
    lng: Number(last[1].toFixed(6)),
    heading: Math.round(computeBearingDegrees(prev, { lat: last[0], lng: last[1] }))
  });
  return samples;
}

export function formatDistance(meters) {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return 'Unavailable';
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatEtaDuration(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return 'ETA unavailable';
  if (seconds < 60) return '< 1 min';
  const totalMins = Math.round(seconds / 60);
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export function deriveUnifiedTrackingView({
  serverTracking,
  fallbackRoute,
  fallbackProgress,
  fallbackRoutingError
}) {
  if (
    serverTracking?.routeAvailable &&
    Array.isArray(serverTracking.routeGeometry) &&
    serverTracking.routeGeometry.length >= 2
  ) {
    return {
      route: {
        available: true,
        provider: 'OSRM',
        geometry: serverTracking.routeGeometry,
        steps: serverTracking.routeSteps || []
      },
      progress: {
        remainingDistanceMeters: serverTracking.distanceRemainingMeters ?? null,
        remainingDurationSeconds: serverTracking.etaSeconds ?? null,
        progressPercent: serverTracking.routeProgress ?? null,
        nextStep: serverTracking.nextInstruction
          ? { instruction: serverTracking.nextInstruction }
          : null
      },
      closestIndex: serverTracking.closestIndex ?? 0,
      routingError: serverTracking.routingError || ''
    };
  }

  return {
    route: fallbackRoute,
    progress: fallbackProgress,
    closestIndex: null,
    routingError: serverTracking?.routingError || fallbackRoutingError || ''
  };
}
