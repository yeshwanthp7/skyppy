import { apiRequest } from '../lib/api.js';

export function applyAsRider(payload) {
  return apiRequest('/rider/apply', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function fetchRiderDashboard() {
  return apiRequest('/rider/dashboard');
}

export function fetchRiderAssignments() {
  return apiRequest('/rider/assignments');
}

export function fetchRiderAssignmentById(id) {
  return apiRequest(`/rider/assignments/${id}`);
}

export function updateRiderAvailability(availability) {
  return apiRequest('/rider/availability', {
    method: 'PATCH',
    body: JSON.stringify({ availability })
  });
}

export function acceptRiderAssignment(id) {
  return apiRequest(`/rider/assignments/${id}/accept`, {
    method: 'POST'
  });
}

export function rejectRiderAssignment(id) {
  return apiRequest(`/rider/assignments/${id}/reject`, {
    method: 'POST'
  });
}

export function confirmRiderPickup(id) {
  return apiRequest(`/rider/assignments/${id}/pickup`, {
    method: 'POST'
  });
}

export function confirmRiderDelivery(id) {
  return apiRequest(`/rider/assignments/${id}/deliver`, {
    method: 'POST'
  });
}

export function postRiderLocation(payload) {
  return apiRequest('/rider/location', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function startRouteSimulation(orderId) {
  return apiRequest(`/rider/assignments/${orderId}/simulation/start`, {
    method: 'POST'
  });
}

export function stopRouteSimulation(orderId) {
  return apiRequest(`/rider/assignments/${orderId}/simulation/stop`, {
    method: 'POST'
  });
}

export function fetchRiderHistory({ status, search } = {}) {
  const params = new URLSearchParams();
  if (status && status !== 'ALL') params.set('status', status);
  if (search && search.trim()) params.set('search', search.trim());
  const q = params.toString();
  return apiRequest(`/rider/history${q ? `?${q}` : ''}`);
}

export function fetchRiderProfile() {
  return apiRequest('/rider/profile');
}

export function updateRiderProfile(payload) {
  return apiRequest('/rider/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}
