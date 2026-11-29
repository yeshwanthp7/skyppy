import { AppError } from '../utils/apiResponse.js';

export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  PLACED: ['ACCEPTED'],
  ACCEPTED: ['PICKED_UP'],
  PICKED_UP: ['DELIVERED'],
  DELIVERED: []
});

export function isValidStatusTransition(currentStatus, nextStatus) {
  const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatus];
  if (!allowedNext) {
    return false;
  }
  return allowedNext.includes(nextStatus);
}

export function assertValidStatusTransition(currentStatus, nextStatus) {
  if (!isValidStatusTransition(currentStatus, nextStatus)) {
    const allowed = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
    const allowedMsg = allowed.length > 0 ? allowed.join(', ') : 'none (terminal status)';
    throw new AppError(
      `Invalid order status transition from ${currentStatus} to ${nextStatus}. Allowed next status: ${allowedMsg}`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }
}
