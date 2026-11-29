import { apiRequest } from '../lib/api.js';

export function registerCustomer(payload) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function loginUser(payload) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function loginAdminWithGoogle(credential) {
  return apiRequest('/auth/admin/google', {
    method: 'POST',
    body: JSON.stringify({ credential })
  });
}

export function logoutUser() {
  return apiRequest('/auth/logout', {
    method: 'POST'
  });
}

export function fetchCurrentUser() {
  return apiRequest('/auth/me');
}

export function updateSavedAddress(payload) {
  return apiRequest('/auth/me/address', {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}
