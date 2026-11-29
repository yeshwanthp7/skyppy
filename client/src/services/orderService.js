import { apiRequest } from '../lib/api.js';

export function placeOrder(payload) {
  return apiRequest('/orders', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function fetchOrders() {
  return apiRequest('/orders');
}

export function fetchOrderById(id) {
  return apiRequest(`/orders/${id}`);
}
