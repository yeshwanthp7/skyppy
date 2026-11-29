import { apiRequest } from '../lib/api.js';

export const DEMO_PAYMENT_BANNER_TEXT = 'DEMO PAYMENT — NO REAL MONEY WILL BE CHARGED';

export const UPI_DEMO_OPTIONS = [
  { id: 'GOOGLE_PAY', label: 'Google Pay (Demo)', tag: 'UPI Demo' },
  { id: 'PHONEPE', label: 'PhonePe (Demo)', tag: 'UPI Demo' },
  { id: 'PAYTM', label: 'Paytm (Demo)', tag: 'UPI Demo' }
];

export const CARD_DEMO_OPTIONS = [
  { id: 'DEBIT_CARD', label: 'Debit Card (Demo)', tag: 'Simulated Card' },
  { id: 'CREDIT_CARD', label: 'Credit Card (Demo)', tag: 'Simulated Card' }
];

export function processDemoPayment(payload) {
  return apiRequest('/payments/demo', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function fetchOrderPayments(orderId) {
  return apiRequest(`/payments/${orderId}`);
}

export function collectCodPayment(orderId) {
  return apiRequest(`/payments/${orderId}/collect-cod`, {
    method: 'POST'
  });
}

const PROVIDER_LABELS = {
  GOOGLE_PAY: 'Google Pay',
  PHONEPE: 'PhonePe',
  PAYTM: 'Paytm',
  DEBIT_CARD: 'Debit Card',
  CREDIT_CARD: 'Credit Card',
  CASH_ON_DELIVERY: 'Cash on Delivery'
};

export function formatPaymentMethodLabel(method, providerLabel) {
  const normalizedMethod = method || 'COD';
  const provider = providerLabel ? PROVIDER_LABELS[providerLabel] || providerLabel : '';
  if (normalizedMethod === 'UPI_DEMO') {
    return provider ? `UPI Demo · ${provider}` : 'UPI Demo';
  }
  if (normalizedMethod === 'CARD_DEMO') {
    return provider ? `Card Demo · ${provider}` : 'Card Demo';
  }
  return 'Cash on Delivery';
}

export function getRiderPaymentLabel(order) {
  if (!order) return 'CASH ON DELIVERY';
  const method = order.paymentMethod || 'COD';
  if (method !== 'COD' && order.paymentStatus === 'PAID') {
    return 'PREPAID — DEMO PAYMENT';
  }
  return 'CASH ON DELIVERY';
}
