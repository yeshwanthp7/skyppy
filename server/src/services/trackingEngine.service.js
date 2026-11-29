import { getPickupHub } from '../config/hub.js';
import { Order } from '../models/Order.js';
import { Rider } from '../models/Rider.js';
import { RiderLocation } from '../models/RiderLocation.js';
import { broadcastOrderEvent } from '../socket/index.js';
import { fetchDrivingRoute, isValidCoordinatePair } from './navigation.service.js';

const EARTH_RADIUS_M = 6371000;
const SIM_TICK_MS = Number(process.env.TRACKING_SIM_TICK_MS) || 2000;
const SIM_STEP_METERS = 40;
const SIM_SPEED_MPS = 9.5; // ~34 km/h urban motorcycle speed
const ROUTE_RECALC_DISTANCE_M = 60;
const ROUTE_RECALC_MIN_MS = 5000;
const DUP_THROTTLE_MS = 3000;

const activeSessions = new Map(); // orderId -> session state

export function haversineDistanceMeters(a, b) {
  if (!isValidCoordinatePair(a) || !isValidCoordinatePair(b)) return Infinity;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeBearing(from, to) {
  if (!isValidCoordinatePair(from) || !isValidCoordinatePair(to)) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return Math.round((toDeg(Math.atan2(y, x)) + 360) % 360);
}

export function interpolateRoadGeometry(geometry, stepMeters = SIM_STEP_METERS) {
  if (!Array.isArray(geometry) || geometry.length < 2) return [];
  const points = [];
  for (let i = 0; i < geometry.length - 1; i += 1) {
    const start = { lat: geometry[i][0], lng: geometry[i][1] };
    const end = { lat: geometry[i + 1][0], lng: geometry[i + 1][1] };
    const segLen = haversineDistanceMeters(start, end);
    const heading = computeBearing(start, end);
    const steps = Math.max(1, Math.ceil(segLen / stepMeters));
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      points.push({
        lat: Number((start.lat + (end.lat - start.lat) * t).toFixed(6)),
        lng: Number((start.lng + (end.lng - start.lng) * t).toFixed(6)),
        heading
      });
    }
  }
  const last = geometry[geometry.length - 1];
  const prev = points[points.length - 1] || { lat: geometry[0][0], lng: geometry[0][1] };
  points.push({
    lat: Number(last[0].toFixed(6)),
    lng: Number(last[1].toFixed(6)),
    heading: computeBearing(prev, { lat: last[0], lng: last[1] })
  });
  return points;
}

export function computeAuthoritativeProgress({ position, route }) {
  if (!route?.available || !Array.isArray(route.geometry) || route.geometry.length < 2) {
    return {
      routeProgress: null,
      distanceRemainingMeters: null,
      etaSeconds: null,
      nextInstruction: null,
      closestIndex: 0
    };
  }

  const pts = route.geometry.map(([lat, lng]) => ({ lat, lng }));
  const cumulative = [0];
  let totalRoadMeters = 0;
  for (let i = 1; i < pts.length; i += 1) {
    totalRoadMeters += haversineDistanceMeters(pts[i - 1], pts[i]);
    cumulative.push(totalRoadMeters);
  }

  let closestIndex = 0;
  if (isValidCoordinatePair(position)) {
    let minDist = Infinity;
    for (let i = 0; i < pts.length; i += 1) {
      const dist = haversineDistanceMeters(position, pts[i]);
      if (dist < minDist) {
        minDist = dist;
        closestIndex = i;
      }
    }
  }

  const traveledMeters = cumulative[closestIndex] || 0;
  const remainingFraction = Math.max(
    0,
    Math.min(1, 1 - traveledMeters / Math.max(totalRoadMeters, 1))
  );
  const totalDistance = Math.max(route.distanceMeters || 0, totalRoadMeters);
  const distanceRemainingMeters = isValidCoordinatePair(position)
    ? Math.round(totalDistance * remainingFraction)
    : Math.round(totalDistance);

  const etaSeconds =
    typeof route.durationSeconds === 'number' && Number.isFinite(route.durationSeconds)
      ? Math.max(0, Math.round(route.durationSeconds * remainingFraction))
      : null;

  let nextInstruction = null;
  if (Array.isArray(route.steps) && route.steps.length > 0) {
    if (!isValidCoordinatePair(position)) {
      nextInstruction = route.steps[0]?.instruction || null;
    } else {
      const upcoming = route.steps.find((step) => {
        if (!Array.isArray(step.location) || step.location.length < 2) return false;
        const d = haversineDistanceMeters(position, {
          lat: step.location[0],
          lng: step.location[1]
        });
        return step.maneuverType !== 'depart' && d > 15;
      });
      nextInstruction = (upcoming || route.steps[route.steps.length - 1])?.instruction || null;
    }
  }

  return {
    routeProgress: Math.round((1 - remainingFraction) * 100),
    distanceRemainingMeters,
    etaSeconds,
    nextInstruction,
    closestIndex
  };
}

function resolveLegEndpoints(order) {
  const hub = isValidCoordinatePair(order?.pickupLocation) ? order.pickupLocation : getPickupHub();
  const customerDest = isValidCoordinatePair(order?.deliveryAddress?.coordinates)
    ? {
        lat: order.deliveryAddress.coordinates.lat,
        lng: order.deliveryAddress.coordinates.lng,
        label: order.deliveryAddress.street || 'Customer Destination'
      }
    : null;

  if (order?.status === 'ACCEPTED') {
    return {
      destinationType: 'PICKUP',
      pickupLocation: hub,
      destinationLocation: hub,
      customerDestination: customerDest
    };
  }

  return {
    destinationType: customerDest ? 'CUSTOMER' : 'PICKUP',
    pickupLocation: hub,
    destinationLocation: customerDest || hub,
    customerDestination: customerDest
  };
}

function serializeTrackingState(session) {
  if (!session) return null;
  return {
    orderId: session.orderId,
    riderId: session.riderId,
    riderName: session.riderName,
    latitude: session.latitude,
    longitude: session.longitude,
    accuracy: session.accuracy,
    heading: session.heading,
    speed: session.speed,
    routeAvailable: Boolean(session.route?.available),
    routeGeometry: session.route?.geometry || null,
    routeSteps: session.route?.steps || [],
    routeProgress: session.routeProgress,
    distanceRemainingMeters: session.distanceRemainingMeters,
    etaSeconds: session.etaSeconds,
    estimatedDeliveryTime: session.estimatedDeliveryTime,
    nextInstruction: session.nextInstruction,
    destinationType: session.destinationType,
    pickupLocation: session.pickupLocation,
    destinationLocation: session.destinationLocation,
    closestIndex: session.closestIndex ?? 0,
    timestamp: session.timestamp,
    recordedAt: session.recordedAt,
    trackingMode: session.trackingMode,
    source: session.trackingMode === 'SIMULATED' ? 'SIMULATED' : 'GPS',
    routingError: session.routingError || '',
    simulationCompleted: Boolean(session.simulationCompleted)
  };
}

function clearSimulationTimer(session) {
  if (session?.simTimer) {
    clearInterval(session.simTimer);
    session.simTimer = null;
  }
}

function attachSimulationTicker(session) {
  clearSimulationTimer(session);
  const { orderId } = session;
  session.simTimer = setInterval(async () => {
    try {
      const currentOrder = await Order.findById(orderId).select(
        'status assignedRider pickupLocation deliveryAddress estimatedDeliveryTime'
      );
      if (
        !currentOrder ||
        !['ACCEPTED', 'PICKED_UP'].includes(currentOrder.status) ||
        String(currentOrder.assignedRider) !== session.riderId
      ) {
        clearSimulationTimer(session);
        session.trackingMode = 'IDLE';
        return;
      }

      if (session.simIndex + 1 >= session.simWaypoints.length) {
        clearSimulationTimer(session);
        session.simulationCompleted = true;
        broadcastOrderEvent('tracking:updated', serializeTrackingState(session), orderId);
        return;
      }

      session.simIndex += 1;
      const nextPt = session.simWaypoints[session.simIndex];
      const tickNow = new Date();
      session.latitude = nextPt.lat;
      session.longitude = nextPt.lng;
      session.heading = nextPt.heading;
      session.speed = SIM_SPEED_MPS;
      session.timestamp = tickNow.toISOString();
      session.recordedAt = tickNow.toISOString();

      await persistAndBroadcastUpdate(session, {
        order: currentOrder,
        rider: { _id: session.riderId },
        updateLocationDoc: true
      });
    } catch {
      // Keep background simulation resilient on transient DB error
    }
  }, SIM_TICK_MS);
}

async function ensureAuthoritativeRoute(session, originPoint) {
  if (!isValidCoordinatePair(originPoint) || !isValidCoordinatePair(session.destinationLocation)) {
    return;
  }

  const now = Date.now();
  const destMoved =
    !session.lastRouteDest ||
    haversineDistanceMeters(session.lastRouteDest, session.destinationLocation) > 15;
  const originMoved =
    !session.lastRouteOrigin ||
    haversineDistanceMeters(session.lastRouteOrigin, originPoint) > ROUTE_RECALC_DISTANCE_M;
  const throttleOk = now - (session.lastRouteFetchAt || 0) >= ROUTE_RECALC_MIN_MS;

  if (!destMoved && session.route?.available && !(originMoved && throttleOk)) {
    return;
  }
  if (!destMoved && !session.route?.available && !throttleOk) {
    return;
  }

  session.lastRouteOrigin = { lat: originPoint.lat, lng: originPoint.lng };
  session.lastRouteDest = { lat: session.destinationLocation.lat, lng: session.destinationLocation.lng };
  session.lastRouteFetchAt = now;

  const route = await fetchDrivingRoute({
    origin: originPoint,
    destination: session.destinationLocation
  });

  if (route.available) {
    session.route = route;
    session.routingError = '';
  } else {
    session.route = null;
    session.routingError = route.reason || 'Road routing service unavailable';
  }
}

async function persistAndBroadcastUpdate(session, { order, rider, updateLocationDoc = true }) {
  const now = new Date(session.timestamp || Date.now());
  const progress = computeAuthoritativeProgress({
    position:
      typeof session.latitude === 'number' && typeof session.longitude === 'number'
        ? { lat: session.latitude, lng: session.longitude }
        : null,
    route: session.route
  });

  session.routeProgress = progress.routeProgress;
  session.distanceRemainingMeters = progress.distanceRemainingMeters;
  session.etaSeconds = progress.etaSeconds;
  session.nextInstruction = progress.nextInstruction;
  session.closestIndex = progress.closestIndex;

  let etaIso = order?.estimatedDeliveryTime
    ? new Date(order.estimatedDeliveryTime).toISOString()
    : null;
  if (typeof session.etaSeconds === 'number' && order?.status !== 'DELIVERED') {
    etaIso = new Date(now.getTime() + session.etaSeconds * 1000).toISOString();
  }
  session.estimatedDeliveryTime = etaIso;

  const sourceEnum = session.trackingMode === 'SIMULATED' ? 'SIMULATED' : 'GPS';
  let locationDoc = null;

  if (updateLocationDoc && rider && order) {
    locationDoc = await RiderLocation.create({
      rider: rider._id,
      order: order._id,
      latitude: session.latitude,
      longitude: session.longitude,
      accuracy: session.accuracy,
      heading: session.heading,
      speed: session.speed,
      source: sourceEnum,
      recordedAt: new Date(session.recordedAt || now),
      timestamp: now
    });

    await Rider.findByIdAndUpdate(rider._id, {
      $set: {
        currentLocation: { lat: session.latitude, lng: session.longitude },
        lastLocationUpdate: now,
        locationTelemetry: {
          accuracy: session.accuracy,
          heading: session.heading,
          speed: session.speed,
          source: sourceEnum
        }
      }
    });

    if (typeof session.etaSeconds === 'number') {
      await Order.findByIdAndUpdate(order._id, {
        $set: {
          estimatedDeliveryTime: new Date(etaIso),
          routeSummary: {
            distanceMeters: session.distanceRemainingMeters,
            durationSeconds: session.etaSeconds,
            provider: 'OSRM',
            updatedAt: now
          }
        }
      });
    }
  }

  const snapshot = serializeTrackingState(session);
  broadcastOrderEvent('tracking:updated', snapshot, session.orderId);
  broadcastOrderEvent(
    'rider:locationUpdated',
    {
      ...snapshot,
      source: sourceEnum
    },
    session.orderId
  );

  return { locationDoc, snapshot };
}

export async function recordAuthoritativeLocation({
  order,
  rider,
  riderName,
  latitude,
  longitude,
  accuracy = null,
  heading = null,
  speed = null,
  source = 'GPS',
  recordedAt = null,
  clientEtaSeconds = null,
  clientRemainingDistanceMeters = null
}) {
  const orderId = String(order._id);
  const riderId = String(rider._id);
  const trackingMode = source === 'SIMULATED' ? 'SIMULATED' : 'DEVICE_GPS';
  const now = new Date();
  const eventTime = recordedAt ? new Date(recordedAt) : now;

  let session = activeSessions.get(orderId);
  const leg = resolveLegEndpoints(order);

  // Explicit DEVICE_GPS input cancels any active demo simulation so real GPS is never mixed
  if (trackingMode === 'DEVICE_GPS' && session?.simTimer) {
    clearSimulationTimer(session);
    session.simWaypoints = [];
    session.simulationCompleted = false;
  }

  const latestDbLoc = await RiderLocation.findOne({ order: order._id, rider: rider._id })
    .sort({ timestamp: -1 })
    .select('latitude longitude source recordedAt timestamp');

  if (
    recordedAt &&
    latestDbLoc?.recordedAt &&
    eventTime.getTime() < new Date(latestDbLoc.recordedAt).getTime()
  ) {
    return {
      ignored: true,
      reason: 'OUT_OF_ORDER_TIMESTAMP',
      currentLocation: rider.currentLocation,
      lastLocationUpdate: rider.lastLocationUpdate,
      tracking: serializeTrackingState(session)
    };
  }

  const sourceEnum = trackingMode === 'SIMULATED' ? 'SIMULATED' : 'GPS';
  if (
    latestDbLoc &&
    Math.abs(latestDbLoc.latitude - latitude) < 1e-6 &&
    Math.abs(latestDbLoc.longitude - longitude) < 1e-6 &&
    (latestDbLoc.source || 'GPS') === sourceEnum &&
    now.getTime() - new Date(latestDbLoc.timestamp).getTime() < DUP_THROTTLE_MS
  ) {
    return {
      throttled: true,
      currentLocation: rider.currentLocation,
      lastLocationUpdate: rider.lastLocationUpdate,
      tracking: serializeTrackingState(session)
    };
  }

  const prevPos =
    session && typeof session.latitude === 'number'
      ? { lat: session.latitude, lng: session.longitude }
      : null;

  const computedHeading =
    typeof heading === 'number' && Number.isFinite(heading)
      ? Math.round(heading)
      : prevPos && (prevPos.lat !== latitude || prevPos.lng !== longitude)
        ? computeBearing(prevPos, { lat: latitude, lng: longitude })
        : session?.heading ?? null;

  if (!session) {
    session = {
      orderId,
      riderId,
      riderName: riderName || rider.user?.name || 'Delivery Partner',
      ...leg,
      route: null,
      simTimer: null,
      simWaypoints: [],
      simIndex: 0
    };
    activeSessions.set(orderId, session);
  } else {
    Object.assign(session, leg, {
      riderId,
      riderName: riderName || session.riderName
    });
  }

  session.latitude = latitude;
  session.longitude = longitude;
  session.accuracy = accuracy;
  session.heading = computedHeading;
  session.speed = speed;
  session.trackingMode = trackingMode;
  session.timestamp = now.toISOString();
  session.recordedAt = eventTime.toISOString();
  session.simulationCompleted = false;

  await ensureAuthoritativeRoute(session, { lat: latitude, lng: longitude });

  const { locationDoc, snapshot } = await persistAndBroadcastUpdate(session, {
    order,
    rider,
    updateLocationDoc: true
  });

  if (typeof clientEtaSeconds === 'number' && !snapshot.routeAvailable) {
    snapshot.etaSeconds = Math.round(clientEtaSeconds);
    snapshot.distanceRemainingMeters =
      typeof clientRemainingDistanceMeters === 'number'
        ? Math.round(clientRemainingDistanceMeters)
        : snapshot.distanceRemainingMeters;
  }

  return {
    location: locationDoc,
    currentLocation: { lat: latitude, lng: longitude },
    lastLocationUpdate: now,
    telemetry: { accuracy, heading: computedHeading, speed, source: sourceEnum },
    estimatedDeliveryTime: snapshot.estimatedDeliveryTime,
    tracking: snapshot
  };
}

export async function startRouteSimulation({ order, rider, riderName }) {
  const orderId = String(order._id);
  const existing = activeSessions.get(orderId);
  if (existing?.simTimer && existing.trackingMode === 'SIMULATED') {
    return serializeTrackingState(existing);
  }

  if (existing) {
    clearSimulationTimer(existing);
  }

  const leg = resolveLegEndpoints(order);
  const hub = leg.pickupLocation;
  const fallbackApproachOrigin = {
    lat: Number((hub.lat - 0.008).toFixed(6)),
    lng: Number((hub.lng - 0.012).toFixed(6))
  };

  const riderCurrent = isValidCoordinatePair(rider?.currentLocation)
    ? rider.currentLocation
    : null;

  const simOrigin =
    order.status === 'ACCEPTED'
      ? riderCurrent || fallbackApproachOrigin
      : riderCurrent || hub;

  const route = await fetchDrivingRoute({
    origin: simOrigin,
    destination: leg.destinationLocation
  });

  if (!route.available || !Array.isArray(route.geometry) || route.geometry.length < 2) {
    return {
      unavailable: true,
      reason: route.reason || 'Road routing service unavailable for simulation',
      tracking: serializeTrackingState(existing)
    };
  }

  const waypoints = interpolateRoadGeometry(route.geometry, SIM_STEP_METERS);
  const firstPoint = waypoints[0] || {
    lat: simOrigin.lat,
    lng: simOrigin.lng,
    heading: computeBearing(simOrigin, leg.destinationLocation)
  };

  const now = new Date();
  const session = {
    orderId,
    riderId: String(rider._id),
    riderName: riderName || rider.user?.name || 'Delivery Partner',
    ...leg,
    latitude: firstPoint.lat,
    longitude: firstPoint.lng,
    accuracy: null,
    heading: firstPoint.heading,
    speed: SIM_SPEED_MPS,
    trackingMode: 'SIMULATED',
    timestamp: now.toISOString(),
    recordedAt: now.toISOString(),
    route,
    lastRouteOrigin: simOrigin,
    lastRouteDest: leg.destinationLocation,
    lastRouteFetchAt: Date.now(),
    routingError: '',
    simWaypoints: waypoints,
    simIndex: 0,
    simTimer: null,
    simulationCompleted: false
  };

  activeSessions.set(orderId, session);
  const { snapshot } = await persistAndBroadcastUpdate(session, {
    order,
    rider,
    updateLocationDoc: true
  });

  attachSimulationTicker(session);

  return snapshot;
}

export async function stopRouteSimulation(orderId) {
  const cleanId = String(orderId);
  const session = activeSessions.get(cleanId);
  if (!session) return null;
  clearSimulationTimer(session);
  session.trackingMode = 'IDLE';
  const snapshot = serializeTrackingState(session);
  broadcastOrderEvent('tracking:updated', snapshot, cleanId);
  return snapshot;
}

export async function handleOrderPhaseTransition(order) {
  const orderId = String(order._id);
  const session = activeSessions.get(orderId);
  if (!session) return null;

  const leg = resolveLegEndpoints(order);
  Object.assign(session, leg);
  session.lastRouteFetchAt = 0;

  if (session.trackingMode === 'SIMULATED' && order.status === 'PICKED_UP') {
    const wasRunning = Boolean(session.simTimer);
    clearSimulationTimer(session);

    const origin =
      typeof session.latitude === 'number' && typeof session.longitude === 'number'
        ? { lat: session.latitude, lng: session.longitude }
        : leg.pickupLocation;

    const route = await fetchDrivingRoute({ origin, destination: leg.destinationLocation });
    if (route.available && route.geometry?.length >= 2) {
      session.route = route;
      session.routingError = '';
      session.simWaypoints = interpolateRoadGeometry(route.geometry, SIM_STEP_METERS);
      session.simIndex = 0;
      session.simulationCompleted = false;

      if (wasRunning) {
        attachSimulationTicker(session);
      }
    }

    await persistAndBroadcastUpdate(session, {
      order,
      rider: { _id: session.riderId },
      updateLocationDoc: false
    });
  } else if (typeof session.latitude === 'number' && typeof session.longitude === 'number') {
    await ensureAuthoritativeRoute(session, { lat: session.latitude, lng: session.longitude });
    await persistAndBroadcastUpdate(session, {
      order,
      rider: { _id: session.riderId },
      updateLocationDoc: false
    });
  }

  return serializeTrackingState(session);
}

export function stopTrackingOnDelivery({ orderId, riderId }) {
  const cleanId = String(orderId);
  const session = activeSessions.get(cleanId);
  const stoppedAt = new Date().toISOString();

  if (session) {
    clearSimulationTimer(session);
    session.trackingMode = 'IDLE';
    session.simulationCompleted = true;
  }

  broadcastOrderEvent(
    'rider:trackingStopped',
    {
      orderId: cleanId,
      riderId: riderId ? String(riderId) : session?.riderId || null,
      stoppedAt,
      finalLocation: session
        ? { lat: session.latitude, lng: session.longitude, timestamp: session.timestamp }
        : null
    },
    cleanId
  );
}

export async function getOrderTrackingSnapshot(order, { includeRoute = true } = {}) {
  if (!order) return null;
  const orderId = String(order._id);
  const existing = activeSessions.get(orderId);
  if (existing) {
    return serializeTrackingState(existing);
  }

  const leg = resolveLegEndpoints(order);
  const latestLocation = await RiderLocation.findOne({ order: order._id }).sort({ timestamp: -1 });
  const riderLoc = latestLocation
    ? {
        lat: latestLocation.latitude,
        lng: latestLocation.longitude,
        accuracy: latestLocation.accuracy ?? null,
        heading: latestLocation.heading ?? null,
        speed: latestLocation.speed ?? null,
        source: latestLocation.source || 'GPS',
        timestamp: latestLocation.timestamp,
        recordedAt: latestLocation.recordedAt || latestLocation.timestamp
      }
    : isValidCoordinatePair(order.assignedRider?.currentLocation)
      ? {
          lat: order.assignedRider.currentLocation.lat,
          lng: order.assignedRider.currentLocation.lng,
          accuracy: order.assignedRider.locationTelemetry?.accuracy ?? null,
          heading: order.assignedRider.locationTelemetry?.heading ?? null,
          speed: order.assignedRider.locationTelemetry?.speed ?? null,
          source: order.assignedRider.locationTelemetry?.source || 'GPS',
          timestamp: order.assignedRider.lastLocationUpdate,
          recordedAt: order.assignedRider.lastLocationUpdate
        }
      : null;

  let route = null;
  let routingError = '';
  const routeOrigin =
    isValidCoordinatePair(riderLoc)
      ? riderLoc
      : order.status === 'PICKED_UP'
        ? leg.pickupLocation
        : null;

  if (
    includeRoute &&
    order.status !== 'DELIVERED' &&
    isValidCoordinatePair(routeOrigin) &&
    isValidCoordinatePair(leg.destinationLocation)
  ) {
    const res = await fetchDrivingRoute({
      origin: routeOrigin,
      destination: leg.destinationLocation
    });
    if (res.available) route = res;
    else routingError = res.reason || 'Road routing service unavailable';
  }

  const progress = computeAuthoritativeProgress({
    position: riderLoc,
    route
  });

  const isActive = order.status === 'ACCEPTED' || order.status === 'PICKED_UP';
  return {
    orderId,
    riderId: order.assignedRider?._id ? String(order.assignedRider._id) : null,
    riderName: order.assignedRider?.user?.name || 'Delivery Partner',
    latitude: riderLoc?.lat ?? null,
    longitude: riderLoc?.lng ?? null,
    accuracy: riderLoc?.accuracy ?? null,
    heading: riderLoc?.heading ?? null,
    speed: riderLoc?.speed ?? null,
    routeAvailable: Boolean(route?.available),
    routeGeometry: route?.geometry || null,
    routeSteps: route?.steps || [],
    routeProgress: progress.routeProgress,
    distanceRemainingMeters: progress.distanceRemainingMeters,
    etaSeconds: progress.etaSeconds,
    estimatedDeliveryTime: order.estimatedDeliveryTime || null,
    nextInstruction: progress.nextInstruction,
    destinationType: leg.destinationType,
    pickupLocation: leg.pickupLocation,
    destinationLocation: leg.destinationLocation,
    closestIndex: progress.closestIndex,
    timestamp: riderLoc?.timestamp ? new Date(riderLoc.timestamp).toISOString() : null,
    recordedAt: riderLoc?.recordedAt ? new Date(riderLoc.recordedAt).toISOString() : null,
    trackingMode: !isActive || !riderLoc ? 'IDLE' : riderLoc.source === 'SIMULATED' ? 'SIMULATED' : 'DEVICE_GPS',
    source: riderLoc?.source || 'GPS',
    routingError
  };
}

export function clearAllTrackingSessions() {
  for (const session of activeSessions.values()) {
    clearSimulationTimer(session);
  }
  activeSessions.clear();
}
