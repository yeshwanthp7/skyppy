import { apiRequest } from '../lib/api.js';

export function fetchAdminDashboard() {
  return apiRequest('/admin/dashboard');
}

export function fetchAdminOrders({ page = 1, limit = 10, status, search, date, sort } = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (status && status !== 'ALL') params.set('status', status);
  if (search && search.trim()) params.set('search', search.trim());
  if (date) params.set('date', date);
  if (sort) params.set('sort', sort);
  return apiRequest(`/admin/orders?${params.toString()}`);
}

export function fetchAdminOrderById(id) {
  return apiRequest(`/admin/orders/${id}`);
}

export function updateAdminOrderStatus(id, status, description) {
  return apiRequest(`/orders/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, ...(description ? { description } : {}) })
  });
}

export function assignOrderRider(orderId, riderId) {
  return apiRequest(`/admin/orders/${orderId}/assign-rider`, {
    method: 'POST',
    body: JSON.stringify({ riderId })
  });
}

export function fetchAdminRiders({ search, availability } = {}) {
  const params = new URLSearchParams();
  if (search && search.trim()) params.set('search', search.trim());
  if (availability !== undefined && availability !== 'ALL') {
    params.set('availability', String(availability));
  }
  const q = params.toString();
  return apiRequest(`/admin/riders${q ? `?${q}` : ''}`);
}

export function fetchAdminRiderById(id) {
  return apiRequest(`/admin/riders/${id}`);
}

export function fetchAdminActivities({ page = 1, limit = 15, status, orderId } = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (status && status !== 'ALL') params.set('status', status);
  if (orderId && orderId.trim()) params.set('orderId', orderId.trim());
  return apiRequest(`/admin/activities?${params.toString()}`);
}

export function fetchAdminTracking() {
  return apiRequest('/admin/tracking');
}

export function createAdminProduct(payload) {
  return apiRequest('/products', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateAdminProduct(id, payload) {
  return apiRequest(`/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function deleteAdminProduct(id) {
  return apiRequest(`/products/${id}`, {
    method: 'DELETE'
  });
}

export function fetchRiderApplications({ status } = {}) {
  const params = new URLSearchParams();
  if (status && status !== 'ALL') params.set('status', status);
  const q = params.toString();
  return apiRequest(`/admin/rider-applications${q ? `?${q}` : ''}`);
}

export function fetchRiderApplicationById(id) {
  return apiRequest(`/admin/rider-applications/${id}`);
}

export function approveRiderApplication(id) {
  return apiRequest(`/admin/rider-applications/${id}/approve`, {
    method: 'PATCH'
  });
}

export function rejectRiderApplication(id, rejectionReason = '') {
  return apiRequest(`/admin/rider-applications/${id}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({ rejectionReason })
  });
}
