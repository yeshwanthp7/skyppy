import { apiRequest } from '../lib/api.js';

export function fetchPickupHub() {
  return apiRequest('/navigation/hub');
}

export function geocodeDeliveryAddress(payload) {
  return apiRequest('/navigation/geocode', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function reverseGeocodeCoordinates(lat, lng) {
  return apiRequest('/navigation/reverse', {
    method: 'POST',
    body: JSON.stringify({ lat, lng })
  });
}

export function fetchRoadRoute(origin, destination) {
  return apiRequest('/navigation/route', {
    method: 'POST',
    body: JSON.stringify({ origin, destination })
  });
}
