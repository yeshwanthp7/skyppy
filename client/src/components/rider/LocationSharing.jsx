import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Compass, LocateFixed, Play, Square } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  postRiderLocation,
  startRouteSimulation,
  stopRouteSimulation
} from '../../services/riderService.js';
import { formatDateTime } from '../../utils/format.js';
import { haversineMeters } from '../../utils/navigation.js';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { StatusState } from '../ui/StatusState.jsx';

const MIN_POST_INTERVAL_MS = 1500;
const MIN_GPS_DELTA_METERS = 5;

export function LocationSharing({
  orderId,
  orderStatus,
  authoritativeTracking,
  routeProgress,
  onLocationUpdate,
  onTrackingUpdate
}) {
  const { isAuthenticated } = useAuth();
  const isTrackable =
    isAuthenticated && (orderStatus === 'ACCEPTED' || orderStatus === 'PICKED_UP');

  const [gpsActive, setGpsActive] = useState(false);
  const [permissionState, setPermissionState] = useState('prompt'); // prompt | granted | denied
  const [lastUpdate, setLastUpdate] = useState(null);
  const [localTelemetry, setLocalTelemetry] = useState(null);
  const [error, setError] = useState('');
  const [simBusy, setSimBusy] = useState(false);

  const watchIdRef = useRef(null);
  const lastPostedRef = useRef({ orderId: null, lat: null, lng: null, time: 0 });
  const etaRef = useRef(routeProgress);

  useEffect(() => {
    etaRef.current = routeProgress;
  }, [routeProgress]);

  const clearDeviceWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsActive(false);
  }, []);

  // Automatically stop watching GPS when delivery is completed, rider logs out, or unmounts
  useEffect(() => {
    if (!isTrackable) {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    }
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isTrackable]);

  const simActive = isTrackable && authoritativeTracking?.trackingMode === 'SIMULATED';
  const activeMode = !isTrackable ? 'IDLE' : gpsActive ? 'GPS' : simActive ? 'SIMULATED' : 'IDLE';

  const sendDeviceCoordinates = useCallback(
    async ({ latitude, longitude, accuracy = null, heading = null, speed = null, recordedAt }) => {
      const nowMs = Date.now();
      const prev = lastPostedRef.current;
      const movedMeters =
        prev.orderId === orderId && typeof prev.lat === 'number' && typeof prev.lng === 'number'
          ? haversineMeters({ lat: prev.lat, lng: prev.lng }, { lat: latitude, lng: longitude })
          : Infinity;

      if (
        prev.orderId === orderId &&
        nowMs - prev.time < MIN_POST_INTERVAL_MS &&
        movedMeters < MIN_GPS_DELTA_METERS
      ) {
        return;
      }

      lastPostedRef.current = { orderId, lat: latitude, lng: longitude, time: nowMs };

      const normalizedHeading =
        typeof heading === 'number' && Number.isFinite(heading) && heading >= 0 && heading <= 360
          ? Math.round(heading)
          : null;
      const normalizedAccuracy =
        typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0
          ? Math.round(accuracy)
          : null;
      const normalizedSpeed =
        typeof speed === 'number' && Number.isFinite(speed) && speed >= 0
          ? Number(speed.toFixed(2))
          : null;

      try {
        const currentProgress = etaRef.current;
        const res = await postRiderLocation({
          orderId,
          latitude,
          longitude,
          accuracy: normalizedAccuracy,
          heading: normalizedHeading,
          speed: normalizedSpeed,
          source: 'GPS',
          recordedAt: recordedAt || new Date(nowMs).toISOString(),
          ...(typeof currentProgress?.remainingDurationSeconds === 'number'
            ? {
                etaSeconds: currentProgress.remainingDurationSeconds,
                remainingDistanceMeters: currentProgress.remainingDistanceMeters
              }
            : {})
        });

        if (res?.ignored || res?.throttled) return;

        const pointState = {
          lat: latitude,
          lng: longitude,
          accuracy: normalizedAccuracy,
          heading: res.telemetry?.heading ?? normalizedHeading,
          speed: normalizedSpeed,
          source: 'GPS',
          timestamp: res.lastLocationUpdate || new Date(nowMs).toISOString()
        };
        setLocalTelemetry(pointState);
        setLastUpdate(pointState.timestamp);
        setError('');
        if (res.tracking) onTrackingUpdate?.(res.tracking);
        onLocationUpdate?.(pointState);
      } catch (err) {
        setError(err.message || 'Network error while transmitting device GPS');
        if (err.code === 'DELIVERY_ALREADY_COMPLETED') {
          clearDeviceWatch();
        }
      }
    },
    [orderId, onLocationUpdate, onTrackingUpdate, clearDeviceWatch]
  );

  async function handleStartSimulation() {
    if (!isTrackable || simBusy) return;
    clearDeviceWatch();
    setError('');
    setSimBusy(true);
    try {
      const res = await startRouteSimulation(orderId);
      if (res?.tracking) {
        onTrackingUpdate?.(res.tracking);
        setLastUpdate(res.tracking.timestamp);
        if (typeof res.tracking.latitude === 'number') {
          onLocationUpdate?.({
            lat: res.tracking.latitude,
            lng: res.tracking.longitude,
            heading: res.tracking.heading,
            speed: res.tracking.speed,
            accuracy: null,
            source: 'SIMULATED',
            timestamp: res.tracking.timestamp
          });
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to start server road simulation');
    } finally {
      setSimBusy(false);
    }
  }

  async function handleStopSimulation() {
    setSimBusy(true);
    try {
      const res = await stopRouteSimulation(orderId);
      if (res?.tracking) onTrackingUpdate?.(res.tracking);
    } catch (err) {
      setError(err.message || 'Could not stop route simulation');
    } finally {
      setSimBusy(false);
    }
  }

  function startBrowserGps() {
    if (!isTrackable) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Browser geolocation is not supported on this device. Real device GPS is unavailable.');
      return;
    }

    clearDeviceWatch();
    if (simActive) {
      stopRouteSimulation(orderId).catch(() => {});
    }
    setError('');
    setGpsActive(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setPermissionState('granted');
        sendDeviceCoordinates({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          recordedAt: pos.timestamp ? new Date(pos.timestamp).toISOString() : new Date().toISOString()
        });
      },
      (geoErr) => {
        if (geoErr.code === 1) {
          setPermissionState('denied');
          setError(
            'Device location permission denied. Allow location access in your browser settings for real GPS tracking, or explicitly select Demo Route Simulation below.'
          );
        } else if (geoErr.code === 2) {
          setError('Device GPS position is currently unavailable.');
        } else if (geoErr.code === 3) {
          setError('Device GPS lookup timed out. Check GPS signal and retry.');
        } else {
          setError(geoErr.message || 'Unable to read device GPS.');
        }
        clearDeviceWatch();
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  }

  const displayTelemetry =
    typeof authoritativeTracking?.latitude === 'number'
      ? {
          lat: authoritativeTracking.latitude,
          lng: authoritativeTracking.longitude,
          accuracy: authoritativeTracking.accuracy ?? null,
          heading: authoritativeTracking.heading ?? null,
          speed: authoritativeTracking.speed ?? null,
          source: authoritativeTracking.source || 'GPS',
          timestamp: authoritativeTracking.timestamp
        }
      : localTelemetry;

  const displayLastUpdate = displayTelemetry?.timestamp || lastUpdate;

  return (
    <Card padding="p-5" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-forest">Navigation &amp; Location Sharing</h2>
          <p className="text-xs text-ink/70">
            Start continuous OSRM demo tracking once, or use live device GPS (`watchPosition`) for real deliveries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeMode === 'SIMULATED' ? (
            <Badge variant="warning">DEMO / SIMULATED</Badge>
          ) : activeMode === 'GPS' ? (
            <Badge variant="forest">Live Device GPS</Badge>
          ) : (
            <Badge variant="neutral">Tracking Paused</Badge>
          )}
        </div>
      </div>

      {activeMode === 'SIMULATED' ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            <strong>DEMO / SIMULATED MODE ACTIVE:</strong> Server tracking engine is automatically advancing along the OSRM road route across all connected portals.
            {authoritativeTracking?.simulationCompleted
              ? ' Reached destination — confirm delivery when handed over.'
              : ''}
          </span>
        </div>
      ) : null}

      {error ? <StatusState tone="error" title="Location sharing notice" description={error} /> : null}

      {!isTrackable ? (
        <StatusState
          tone="empty"
          title={
            orderStatus === 'DELIVERED'
              ? 'Delivery completed — location sharing stopped'
              : 'Accept assignment first to enable location sharing'
          }
        />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-3">
          {activeMode === 'GPS' ? (
            <Button variant="outline" size="md" onClick={clearDeviceWatch} className="w-full">
              <Square className="w-4 h-4" /> Stop Device GPS
            </Button>
          ) : (
            <Button variant="primary" size="md" onClick={startBrowserGps} className="w-full">
              <LocateFixed className="w-4 h-4" /> Share Device GPS
            </Button>
          )}

          {activeMode === 'SIMULATED' ? (
            <Button
              variant="outline"
              size="md"
              onClick={handleStopSimulation}
              disabled={simBusy}
              className="w-full"
            >
              <Square className="w-4 h-4" /> Stop Demo Simulation
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="md"
              onClick={handleStartSimulation}
              disabled={simBusy}
              className="w-full"
            >
              <Play className="w-4 h-4" />
              {simBusy ? 'Starting Route...' : 'Start Route Simulation (Demo)'}
            </Button>
          )}

          <div className="rounded-xl bg-ivory border border-border px-3 py-2 text-xs flex flex-col justify-center">
            <span className="text-ink/60">
              GPS permission: <strong className="text-forest">{permissionState}</strong>
            </span>
            <span className="font-medium text-forest mt-0.5">
              {displayLastUpdate ? `Updated ${formatDateTime(displayLastUpdate)}` : 'No position sent yet'}
            </span>
          </div>
        </div>
      )}

      {displayTelemetry ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/80 font-mono bg-ivory/70 border border-border rounded-xl px-3 py-2">
          <span>
            [{displayTelemetry.source === 'SIMULATED' ? 'DEMO / SIMULATED' : 'DEVICE GPS'}]{' '}
            {displayTelemetry.lat.toFixed(5)}, {displayTelemetry.lng.toFixed(5)}
          </span>
          {displayTelemetry.accuracy !== null ? <span>Accuracy: ±{displayTelemetry.accuracy} m</span> : null}
          {displayTelemetry.heading !== null ? (
            <span className="inline-flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-pine" /> Heading: {displayTelemetry.heading}°
            </span>
          ) : null}
          {displayTelemetry.speed !== null ? (
            <span>Speed: {Math.round(displayTelemetry.speed * 3.6)} km/h</span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
