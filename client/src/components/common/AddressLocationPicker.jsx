import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CheckCircle2, LocateFixed, MapPin, Search } from 'lucide-react';
import { geocodeDeliveryAddress, reverseGeocodeCoordinates } from '../../services/navigationService.js';
import { createPinIcon } from '../../utils/mapIcons.js';
import { isValidCoord } from '../../utils/navigation.js';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { StatusState } from '../ui/StatusState.jsx';

export function AddressLocationPicker({
  street,
  city,
  postalCode,
  coordinates,
  locationConfirmed,
  formattedAddress,
  onChangeLocation,
  onAddressFieldsFill
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [locating, setLocating] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  const onChangeRef = useRef(onChangeLocation);
  const onFillRef = useRef(onAddressFieldsFill);
  useEffect(() => {
    onChangeRef.current = onChangeLocation;
    onFillRef.current = onAddressFieldsFill;
  }, [onChangeLocation, onAddressFieldsFill]);

  const hasCoords = isValidCoord(coordinates);
  const coordLat = hasCoords ? coordinates.lat : null;
  const coordLng = hasCoords ? coordinates.lng : null;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = L.map(containerRef.current).setView([20.5937, 78.9629], 4);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    map.on('click', async (event) => {
      const lat = Number(event.latlng.lat.toFixed(6));
      const lng = Number(event.latlng.lng.toFixed(6));
      setError('');
      setStatusMessage('Map pin selected. Confirm location below.');
      onChangeRef.current?.({
        coordinates: { lat, lng },
        formattedAddress: '',
        locationConfirmed: true
      });
      try {
        const rev = await reverseGeocodeCoordinates(lat, lng);
        if (rev?.found && rev.location) {
          onChangeRef.current?.({
            coordinates: { lat, lng },
            formattedAddress: rev.location.displayName || '',
            locationConfirmed: true
          });
          onFillRef.current?.(rev.location);
        }
      } catch {
        // Optional reverse-geocode enrichment failed; keep user's clicked coordinates intact
      }
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (coordLat === null || coordLng === null) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    const pos = [coordLat, coordLng];
    if (!markerRef.current) {
      const marker = L.marker(pos, {
        draggable: true,
        icon: createPinIcon({ bg: '#173F35', label: 'H', title: 'Delivery Destination' })
      }).addTo(map);

      marker.on('dragend', async () => {
        const next = marker.getLatLng();
        const lat = Number(next.lat.toFixed(6));
        const lng = Number(next.lng.toFixed(6));
        setError('');
        setStatusMessage('Updated pin position.');
        onChangeRef.current?.({
          coordinates: { lat, lng },
          formattedAddress: '',
          locationConfirmed: true
        });
      });

      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(pos);
    }

    map.setView(pos, Math.max(map.getZoom(), 15), { animate: true });
  }, [coordLat, coordLng]);

  async function handleGeocode() {
    setError('');
    setStatusMessage('');
    if (!street?.trim() && !city?.trim() && !postalCode?.trim()) {
      setError('Enter street, city, or postal code first, or click directly on the map.');
      return;
    }

    setLocating(true);
    try {
      const res = await geocodeDeliveryAddress({ street, city, postalCode });
      if (res?.found && isValidCoord(res.location)) {
        onChangeLocation({
          coordinates: { lat: res.location.lat, lng: res.location.lng },
          formattedAddress: res.location.displayName || '',
          locationConfirmed: false
        });
        setStatusMessage('Address located on map. Review the pin and confirm location.');
      } else {
        setError(
          res?.reason ||
            'Could not accurately resolve this address. Please click on the map to select your delivery location.'
        );
      }
    } catch (err) {
      setError(
        err.message ||
          'Geocoding unavailable. Please click directly on the map to select your delivery pin.'
      );
    } finally {
      setLocating(false);
    }
  }

  function handleUseCurrentLocation() {
    setError('');
    setStatusMessage('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Browser geolocation is not available. Please click on the map to set your pin.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onChangeLocation({
          coordinates: { lat, lng },
          formattedAddress: '',
          locationConfirmed: true
        });
        setStatusMessage('Captured current GPS location and confirmed pin.');
        try {
          const rev = await reverseGeocodeCoordinates(lat, lng);
          if (rev?.found && rev.location) {
            onChangeLocation({
              coordinates: { lat, lng },
              formattedAddress: rev.location.displayName || '',
              locationConfirmed: true
            });
            onAddressFieldsFill?.(rev.location);
          }
        } catch {
          // Keep device coordinates even if reverse lookup is unavailable
        } finally {
          setLocating(false);
        }
      },
      (geoErr) => {
        setLocating(false);
        setError(
          geoErr.code === 1
            ? 'Location permission denied. Please click directly on the map to choose your delivery pin.'
            : geoErr.message || 'Unable to read device location.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  }

  function handleConfirmPin() {
    if (!hasCoords) return;
    onChangeLocation({
      coordinates,
      formattedAddress: formattedAddress || '',
      locationConfirmed: true
    });
    setStatusMessage('Delivery coordinates confirmed.');
    setError('');
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-ivory/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-forest flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-pine" /> Delivery Pin Location *
          </h3>
          <p className="text-xs text-ink/70">
            Locate your address or click directly on the map to lock exact delivery coordinates.
          </p>
        </div>

        {hasCoords ? (
          <Badge variant={locationConfirmed ? 'sage' : 'warning'}>
            {locationConfirmed ? 'Location Confirmed' : 'Review & Confirm Pin'}
          </Badge>
        ) : (
          <Badge variant="neutral">Pin Not Set</Badge>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={handleGeocode} disabled={locating}>
          <Search className="w-3.5 h-3.5" />
          {locating ? 'Locating...' : 'Find Address on Map'}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleUseCurrentLocation}
          disabled={locating}
        >
          <LocateFixed className="w-3.5 h-3.5" />
          Use My Location
        </Button>

        {hasCoords && !locationConfirmed ? (
          <Button type="button" variant="secondary" size="sm" onClick={handleConfirmPin}>
            <CheckCircle2 className="w-3.5 h-3.5" />
            Confirm Map Location
          </Button>
        ) : null}
      </div>

      {error ? <StatusState tone="error" title="Map location needed" description={error} /> : null}
      {statusMessage && !error ? <p className="text-xs text-pine font-medium">{statusMessage}</p> : null}

      <div
        ref={containerRef}
        aria-label="Delivery destination picker map"
        className="h-[240px] w-full rounded-xl border border-border overflow-hidden z-0 bg-surface"
      />

      {hasCoords ? (
        <div className="text-xs text-ink/75 space-y-0.5">
          <p className="font-mono">
            Saved coordinates: {coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}
          </p>
          {formattedAddress ? <p className="truncate text-ink/65">{formattedAddress}</p> : null}
        </div>
      ) : (
        <p className="text-xs text-ink/65">
          Tip: Click anywhere on the map to place your delivery marker manually if needed.
        </p>
      )}
    </div>
  );
}
