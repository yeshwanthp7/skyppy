import { useCallback, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { createMotorcycleIcon, createPinIcon } from '../../utils/mapIcons.js';
import { computeBearingDegrees, isValidCoord } from '../../utils/navigation.js';
import { StatusState } from '../ui/StatusState.jsx';

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function LiveTrackingMap({
  riderPosition = null,
  riderLabel = 'Delivery Partner',
  riderHeading = null,
  isSimulated = false,
  isStale = false,
  pickupPoint = null,
  destinationPoint = null,
  routeGeometry = null,
  closestIndex = null,
  routingError = '',
  extraRiders = [],
  ariaLabel = 'Live delivery navigation map',
  heightClass = 'h-[380px]'
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const staticLayerRef = useRef(null);
  const riderMarkerRef = useRef(null);
  const animFrameRef = useRef(null);
  const lastRiderCoordRef = useRef(null);
  const hasFitKeyRef = useRef('');

  const validRider = useMemo(
    () => (isValidCoord(riderPosition) ? { lat: riderPosition.lat, lng: riderPosition.lng } : null),
    [riderPosition]
  );
  const validPickup = useMemo(
    () => (isValidCoord(pickupPoint) ? { ...pickupPoint } : null),
    [pickupPoint]
  );
  const validDest = useMemo(
    () => (isValidCoord(destinationPoint) ? { ...destinationPoint } : null),
    [destinationPoint]
  );
  const validRoute = useMemo(
    () => (Array.isArray(routeGeometry) && routeGeometry.length >= 2 ? routeGeometry : null),
    [routeGeometry]
  );

  const validExtraRiders = useMemo(
    () => extraRiders.filter((r) => isValidCoord(r)),
    [extraRiders]
  );

  const hasAnySpatialData = Boolean(
    validRider || validPickup || validDest || validRoute || validExtraRiders.length > 0
  );

  const destroyMap = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
    staticLayerRef.current = null;
    riderMarkerRef.current = null;
    lastRiderCoordRef.current = null;
    hasFitKeyRef.current = '';
  }, []);

  // Initialize Leaflet map instance once when spatial data becomes available
  useEffect(() => {
    if (!containerRef.current || !hasAnySpatialData) {
      destroyMap();
      return undefined;
    }

    if (!mapRef.current) {
      const map = L.map(containerRef.current).setView([20.5937, 78.9629], 14);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);
      mapRef.current = map;
      staticLayerRef.current = L.layerGroup().addTo(map);
    }

    return undefined;
  }, [hasAnySpatialData, destroyMap]);

  // Draw static pins (pickup hub, customer home, extra fleet riders) and road polyline + fit bounds
  useEffect(() => {
    const map = mapRef.current;
    const group = staticLayerRef.current;
    if (!map || !group) return undefined;

    group.clearLayers();
    const bounds = [];

    if (validRoute) {
      const splitIdx =
        typeof closestIndex === 'number' &&
        closestIndex > 0 &&
        closestIndex < validRoute.length - 1
          ? closestIndex
          : 0;

      if (splitIdx > 0) {
        const traveled = validRoute.slice(0, splitIdx + 1);
        const remaining = validRoute.slice(splitIdx);
        L.polyline(traveled, {
          color: '#3F8068',
          weight: 5,
          opacity: 0.45,
          dashArray: '6 6'
        }).addTo(group);
        L.polyline(remaining, {
          color: '#173F35',
          weight: 5,
          opacity: 0.92
        }).addTo(group);
      } else {
        L.polyline(validRoute, {
          color: '#173F35',
          weight: 5,
          opacity: 0.92
        }).addTo(group);
      }
      validRoute.forEach((pt) => bounds.push(pt));
    }

    if (validPickup) {
      L.marker([validPickup.lat, validPickup.lng], {
        icon: createPinIcon({ bg: '#3F8068', label: 'P', title: validPickup.name || 'Pickup Hub' })
      })
        .bindPopup(`<strong>Pickup Hub</strong><br/>${escapeHtml(validPickup.name || validPickup.address)}`)
        .addTo(group);
      bounds.push([validPickup.lat, validPickup.lng]);
    }

    if (validDest) {
      L.marker([validDest.lat, validDest.lng], {
        icon: createPinIcon({ bg: '#B91C1C', label: 'H', title: 'Customer Destination' })
      })
        .bindPopup(`<strong>Customer Destination</strong><br/>${escapeHtml(validDest.label || '')}`)
        .addTo(group);
      bounds.push([validDest.lat, validDest.lng]);
    }

    for (const extra of validExtraRiders) {
      const icon = createMotorcycleIcon({
        heading: extra.heading ?? 0,
        isStale: Boolean(extra.isStale),
        isSimulated: extra.source === 'SIMULATED'
      });
      L.marker([extra.lat, extra.lng], { icon })
        .bindPopup(`<strong>${escapeHtml(extra.label)}</strong><br/>${escapeHtml(extra.sublabel)}`)
        .addTo(group);
      bounds.push([extra.lat, extra.lng]);
    }

    if (validRider) {
      bounds.push([validRider.lat, validRider.lng]);
    }

    const fitKey = [
      validPickup ? `${validPickup.lat.toFixed(3)},${validPickup.lng.toFixed(3)}` : 'np',
      validDest ? `${validDest.lat.toFixed(3)},${validDest.lng.toFixed(3)}` : 'nd',
      validRoute ? `r:${validRoute.length}:${validRoute[0]?.[0]?.toFixed(3)}` : 'nr',
      validExtraRiders.length
    ].join('|');

    if (bounds.length > 0 && fitKey !== hasFitKeyRef.current) {
      hasFitKeyRef.current = fitKey;
      if (bounds.length === 1) {
        map.setView(bounds[0], 15);
      } else {
        map.fitBounds(bounds, { padding: [36, 36] });
      }
    }

    return undefined;
  }, [validPickup, validDest, validRoute, closestIndex, validExtraRiders, validRider]);

  // Smoothly animate single tracked motorcycle marker between GPS updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    if (!validRider) {
      if (riderMarkerRef.current) {
        riderMarkerRef.current.remove();
        riderMarkerRef.current = null;
        lastRiderCoordRef.current = null;
      }
      return undefined;
    }

    const prevCoord = lastRiderCoordRef.current;
    const computedHeading =
      typeof riderHeading === 'number' && Number.isFinite(riderHeading)
        ? riderHeading
        : prevCoord && (prevCoord.lat !== validRider.lat || prevCoord.lng !== validRider.lng)
          ? computeBearingDegrees(prevCoord, validRider)
          : 0;

    const icon = createMotorcycleIcon({
      heading: computedHeading,
      isStale,
      isSimulated
    });

    const popupHtml = `<strong>${escapeHtml(riderLabel)}</strong><br/>${
      isSimulated ? 'DEMO / SIMULATED' : 'Live Device Position'
    }`;

    if (!riderMarkerRef.current) {
      const marker = L.marker([validRider.lat, validRider.lng], { icon, zIndexOffset: 500 })
        .bindPopup(popupHtml)
        .addTo(map);
      riderMarkerRef.current = marker;
      lastRiderCoordRef.current = { lat: validRider.lat, lng: validRider.lng };
      return undefined;
    }

    riderMarkerRef.current.setIcon(icon);
    riderMarkerRef.current.setPopupContent(popupHtml);

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const start = riderMarkerRef.current.getLatLng();
    const fromLat = start.lat;
    const fromLng = start.lng;
    const toLat = validRider.lat;
    const toLng = validRider.lng;

    if (Math.abs(fromLat - toLat) < 1e-7 && Math.abs(fromLng - toLng) < 1e-7) {
      return undefined;
    }

    const startTime = performance.now();
    const duration = 600;

    function animate(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const lat = fromLat + (toLat - fromLat) * eased;
      const lng = fromLng + (toLng - fromLng) * eased;
      riderMarkerRef.current?.setLatLng([lat, lng]);
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        animFrameRef.current = null;
      }
    }

    animFrameRef.current = requestAnimationFrame(animate);
    lastRiderCoordRef.current = { lat: validRider.lat, lng: validRider.lng };

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [validRider, riderHeading, isStale, isSimulated, riderLabel]);

  useEffect(() => destroyMap, [destroyMap]);

  if (!hasAnySpatialData) {
    return (
      <StatusState
        tone="empty"
        title="No live rider GPS coordinates reported yet"
        description="Markers and road navigation appear on OpenStreetMap once coordinates are available."
      />
    );
  }

  return (
    <div className="space-y-2">
      {routingError ? (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          Road routing fallback: {routingError}. Showing live coordinates without road polyline.
        </p>
      ) : null}
      <div
        ref={containerRef}
        aria-label={ariaLabel}
        className={`${heightClass} w-full rounded-2xl border border-border overflow-hidden z-0`}
      />
    </div>
  );
}
