const GEOCODE_TTL_MS = 15 * 60 * 1000;
const ROUTE_TTL_MS = 30 * 1000;
const MAX_CACHE_ENTRIES = 300;
const PROVIDER_TIMEOUT_MS = 6000;
const USER_AGENT = process.env.GEOCODE_USER_AGENT || 'SkyppyTrack/1.0 (delivery-navigation-app)';

const geocodeCache = new Map();
const routeCache = new Map();

function readCache(cache, key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function writeCache(cache, key, value, ttlMs) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function clearNavigationCaches() {
  geocodeCache.clear();
  routeCache.clear();
}

export function isValidCoordinatePair(point) {
  return (
    point &&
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

function formatManeuverInstruction(step) {
  const type = step?.maneuver?.type || 'continue';
  const modifier = step?.maneuver?.modifier ? step.maneuver.modifier.replace(/_/g, ' ') : '';
  const roadName = typeof step?.name === 'string' && step.name.trim() ? ` onto ${step.name.trim()}` : '';

  if (type === 'depart') return `Head ${modifier || 'straight'}${roadName}`.trim();
  if (type === 'arrive') return 'Arrive at destination';
  if (type === 'roundabout' || type === 'rotary') {
    const exit = step?.maneuver?.exit ? ` (take exit ${step.maneuver.exit})` : '';
    return `Enter roundabout${exit}${roadName}`.trim();
  }
  if (type === 'turn' || type === 'end of road' || type === 'fork' || type === 'merge') {
    const action = modifier ? `Turn ${modifier}` : 'Continue';
    return `${action}${roadName}`.trim();
  }
  return `${modifier ? `Keep ${modifier}` : 'Continue'}${roadName}`.trim();
}

export async function geocodeAddress({ query, street, city, postalCode }) {
  const parts = query
    ? [String(query).trim()]
    : [street, city, postalCode].map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean);
  const fullQuery = parts.join(', ');
  if (fullQuery.length < 3) {
    return { found: false, unavailable: false, location: null, reason: 'Address query too short' };
  }

  const cacheKey = `geo:${fullQuery.toLowerCase()}`;
  const cached = readCache(geocodeCache, cacheKey);
  if (cached) return cached;

  const baseUrl = (process.env.NOMINATIM_BASE_URL || 'https://nominatim.openstreetmap.org').replace(/\/+$/, '');
  const url = `${baseUrl}/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(fullQuery)}`;

  try {
    const res = await globalThis.fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT
      },
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
    });

    if (!res.ok) {
      return {
        found: false,
        unavailable: true,
        location: null,
        reason: `Geocoding provider returned status ${res.status}`
      };
    }

    const results = await res.json();
    const match = Array.isArray(results) ? results[0] : null;
    const lat = Number(match?.lat);
    const lng = Number(match?.lon);

    if (!match || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      const notFound = {
        found: false,
        unavailable: false,
        location: null,
        reason: 'Address could not be matched to exact map coordinates'
      };
      writeCache(geocodeCache, cacheKey, notFound, GEOCODE_TTL_MS);
      return notFound;
    }

    const result = {
      found: true,
      unavailable: false,
      provider: 'Nominatim',
      location: {
        lat,
        lng,
        displayName: match.display_name || fullQuery
      }
    };
    writeCache(geocodeCache, cacheKey, result, GEOCODE_TTL_MS);
    return result;
  } catch (err) {
    return {
      found: false,
      unavailable: true,
      location: null,
      reason: err?.message || 'Geocoding service unavailable'
    };
  }
}

export async function reverseGeocodePoint({ lat, lng }) {
  if (!isValidCoordinatePair({ lat, lng })) {
    return { found: false, unavailable: false, location: null, reason: 'Invalid coordinates' };
  }

  const cacheKey = `rev:${lat.toFixed(5)},${lng.toFixed(5)}`;
  const cached = readCache(geocodeCache, cacheKey);
  if (cached) return cached;

  const baseUrl = (process.env.NOMINATIM_BASE_URL || 'https://nominatim.openstreetmap.org').replace(/\/+$/, '');
  const url = `${baseUrl}/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;

  try {
    const res = await globalThis.fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT
      },
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
    });

    if (!res.ok) {
      return {
        found: false,
        unavailable: true,
        location: null,
        reason: `Reverse geocoding returned status ${res.status}`
      };
    }

    const data = await res.json();
    if (!data || data.error) {
      return { found: false, unavailable: false, location: null, reason: data?.error || 'Location not resolved' };
    }

    const addr = data.address || {};
    const streetParts = [addr.house_number, addr.road || addr.neighbourhood || addr.suburb].filter(Boolean);
    const result = {
      found: true,
      unavailable: false,
      provider: 'Nominatim',
      location: {
        lat,
        lng,
        displayName: data.display_name || '',
        street: streetParts.join(' '),
        city: addr.city || addr.town || addr.village || addr.state_district || '',
        postalCode: addr.postcode || ''
      }
    };
    writeCache(geocodeCache, cacheKey, result, GEOCODE_TTL_MS);
    return result;
  } catch (err) {
    return {
      found: false,
      unavailable: true,
      location: null,
      reason: err?.message || 'Reverse geocoding service unavailable'
    };
  }
}

export async function fetchDrivingRoute({ origin, destination }) {
  if (!isValidCoordinatePair(origin) || !isValidCoordinatePair(destination)) {
    return {
      available: false,
      provider: 'OSRM',
      reason: 'Valid origin and destination coordinates are required'
    };
  }

  const cacheKey = `route:${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}->${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
  const cached = readCache(routeCache, cacheKey);
  if (cached) return cached;

  const baseUrl = (process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(/\/+$/, '');
  const coordsPath = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const url = `${baseUrl}/route/v1/driving/${coordsPath}?overview=full&geometries=geojson&steps=true`;

  try {
    const res = await globalThis.fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT
      },
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
    });

    if (!res.ok) {
      return {
        available: false,
        provider: 'OSRM',
        reason: `Routing service returned status ${res.status}`
      };
    }

    const payload = await res.json();
    const route = Array.isArray(payload?.routes) ? payload.routes[0] : null;
    const rawCoords = route?.geometry?.coordinates;
    if (payload?.code !== 'Ok' || !route || !Array.isArray(rawCoords) || rawCoords.length < 2) {
      return {
        available: false,
        provider: 'OSRM',
        reason: payload?.message || 'No drivable road route found between these coordinates'
      };
    }

    const geometry = rawCoords
      .filter((pair) => Array.isArray(pair) && pair.length >= 2)
      .map(([lng, lat]) => [Number(lat), Number(lng)]);

    const rawSteps = Array.isArray(route.legs)
      ? route.legs.flatMap((leg) => (Array.isArray(leg.steps) ? leg.steps : []))
      : [];

    const steps = rawSteps.map((step) => ({
      instruction: formatManeuverInstruction(step),
      distanceMeters: Math.round(Number(step.distance) || 0),
      durationSeconds: Math.round(Number(step.duration) || 0),
      name: step.name || '',
      maneuverType: step?.maneuver?.type || 'continue',
      maneuverModifier: step?.maneuver?.modifier || '',
      location: Array.isArray(step?.maneuver?.location)
        ? [Number(step.maneuver.location[1]), Number(step.maneuver.location[0])]
        : null
    }));

    const result = {
      available: true,
      provider: 'OSRM',
      distanceMeters: Math.round(Number(route.distance) || 0),
      durationSeconds: Math.round(Number(route.duration) || 0),
      geometry,
      steps,
      fetchedAt: new Date().toISOString()
    };

    writeCache(routeCache, cacheKey, result, ROUTE_TTL_MS);
    return result;
  } catch (err) {
    return {
      available: false,
      provider: 'OSRM',
      reason: err?.message || 'Routing service unavailable'
    };
  }
}
