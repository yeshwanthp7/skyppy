import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchRoadRoute } from '../services/navigationService.js';
import { computeRouteProgress, haversineMeters, isValidCoord } from '../utils/navigation.js';

const RECALC_DISTANCE_METERS = 60;
const RECALC_MIN_INTERVAL_MS = 5000;

export function useRoadRoute({ origin, destination, active = true }) {
  const [routeState, setRouteState] = useState({
    route: null,
    loading: false,
    error: '',
    key: ''
  });

  const lastFetchRef = useRef({ origin: null, destination: null, timestamp: 0 });
  const abortKeyRef = useRef(0);
  const hasRouteRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const originLat = isValidCoord(origin) ? origin.lat : null;
  const originLng = isValidCoord(origin) ? origin.lng : null;
  const destLat = isValidCoord(destination) ? destination.lat : null;
  const destLng = isValidCoord(destination) ? destination.lng : null;

  useEffect(() => {
    if (!active || originLat === null || originLng === null || destLat === null || destLng === null) {
      hasRouteRef.current = false;
      return undefined;
    }

    const validOrigin = { lat: originLat, lng: originLng };
    const validDest = { lat: destLat, lng: destLng };
    const now = Date.now();
    const prev = lastFetchRef.current;
    const destChanged = !prev.destination || haversineMeters(prev.destination, validDest) > 15;
    const originMoved = !prev.origin || haversineMeters(prev.origin, validOrigin) > RECALC_DISTANCE_METERS;
    const enoughTimeElapsed = now - prev.timestamp >= RECALC_MIN_INTERVAL_MS;

    const shouldFetch = destChanged || (!hasRouteRef.current && enoughTimeElapsed) || (originMoved && enoughTimeElapsed);
    if (!shouldFetch) {
      return undefined;
    }

    lastFetchRef.current = {
      origin: validOrigin,
      destination: validDest,
      timestamp: now
    };

    const reqId = ++abortKeyRef.current;
    setRouteState((prevState) => ({ ...prevState, loading: true, error: '' }));

    fetchRoadRoute(validOrigin, validDest)
      .then((res) => {
        if (!isMountedRef.current || reqId !== abortKeyRef.current) return;
        if (res?.route?.available) {
          hasRouteRef.current = true;
          setRouteState({
            route: res.route,
            loading: false,
            error: '',
            key: `${originLat.toFixed(4)},${originLng.toFixed(4)}->${destLat.toFixed(4)},${destLng.toFixed(4)}`
          });
        } else {
          hasRouteRef.current = false;
          setRouteState({
            route: null,
            loading: false,
            error: 'Road routing service unavailable',
            key: ''
          });
        }
      })
      .catch((err) => {
        if (!isMountedRef.current || reqId !== abortKeyRef.current) return;
        hasRouteRef.current = false;
        setRouteState({
          route: null,
          loading: false,
          error: err.message || 'Road routing service unavailable',
          key: ''
        });
      });

    return undefined;
  }, [active, originLat, originLng, destLat, destLng]);

  const hasValidEndpoints =
    active && originLat !== null && originLng !== null && destLat !== null && destLng !== null;
  const activeRoute = hasValidEndpoints ? routeState.route : null;
  const routingError = hasValidEndpoints ? routeState.error : '';

  const progress = useMemo(
    () =>
      computeRouteProgress(
        originLat !== null && originLng !== null ? { lat: originLat, lng: originLng } : null,
        activeRoute
      ),
    [originLat, originLng, activeRoute]
  );

  return {
    route: activeRoute,
    loading: active && routeState.loading,
    routingError,
    progress
  };
}
