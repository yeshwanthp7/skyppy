import { describe, expect, it } from 'vitest';
import {
  ALLOWED_STATUS_TRANSITIONS,
  assertValidStatusTransition,
  isValidStatusTransition
} from '../src/services/orderWorkflow.service.js';

describe('Order Status Transition Workflow', () => {
  it('allows strictly valid sequential forward transitions', () => {
    expect(isValidStatusTransition('PLACED', 'ACCEPTED')).toBe(true);
    expect(isValidStatusTransition('ACCEPTED', 'PICKED_UP')).toBe(true);
    expect(isValidStatusTransition('PICKED_UP', 'DELIVERED')).toBe(true);

    expect(() => assertValidStatusTransition('PLACED', 'ACCEPTED')).not.toThrow();
    expect(() => assertValidStatusTransition('ACCEPTED', 'PICKED_UP')).not.toThrow();
    expect(() => assertValidStatusTransition('PICKED_UP', 'DELIVERED')).not.toThrow();
  });

  it('rejects skipping intermediate delivery stages', () => {
    const skipped = [
      ['PLACED', 'PICKED_UP'],
      ['PLACED', 'DELIVERED'],
      ['ACCEPTED', 'DELIVERED']
    ];

    for (const [from, to] of skipped) {
      expect(isValidStatusTransition(from, to)).toBe(false);
      expect(() => assertValidStatusTransition(from, to)).toThrowError(/Invalid order status transition/);
    }
  });

  it('rejects backwards transitions to earlier stages', () => {
    const backwards = [
      ['ACCEPTED', 'PLACED'],
      ['PICKED_UP', 'ACCEPTED'],
      ['PICKED_UP', 'PLACED']
    ];

    for (const [from, to] of backwards) {
      expect(isValidStatusTransition(from, to)).toBe(false);
      try {
        assertValidStatusTransition(from, to);
        expect.unreachable('Expected backwards transition to throw AppError');
      } catch (err) {
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('INVALID_STATUS_TRANSITION');
      }
    }
  });

  it('blocks self-transitions within the same order status', () => {
    for (const status of ['PLACED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED']) {
      expect(isValidStatusTransition(status, status)).toBe(false);
      expect(() => assertValidStatusTransition(status, status)).toThrowError(/Invalid order status transition/);
    }
  });

  it('enforces DELIVERED as a strict terminal status with zero allowed transitions', () => {
    expect(ALLOWED_STATUS_TRANSITIONS.DELIVERED).toEqual([]);
    for (const next of ['PLACED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED', 'CANCELLED']) {
      expect(isValidStatusTransition('DELIVERED', next)).toBe(false);
      try {
        assertValidStatusTransition('DELIVERED', next);
        expect.unreachable('Expected terminal transition to throw AppError');
      } catch (err) {
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('INVALID_STATUS_TRANSITION');
        expect(err.message).toMatch(/none \(terminal status\)/i);
      }
    }
  });

  it('rejects unknown, null, and malformed status values cleanly', () => {
    const invalidInputs = [
      ['UNKNOWN', 'ACCEPTED'],
      ['PLACED', 'UNKNOWN'],
      [null, 'ACCEPTED'],
      [undefined, 'ACCEPTED'],
      ['placed', 'accepted']
    ];

    for (const [from, to] of invalidInputs) {
      expect(isValidStatusTransition(from, to)).toBe(false);
      expect(() => assertValidStatusTransition(from, to)).toThrowError(/Invalid order status transition/);
    }
  });
});
