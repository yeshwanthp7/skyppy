import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';

vi.mock('./services/socket.js', () => {
  const mockSocket = () => ({
    on: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn()
  });
  return {
    createSocket: mockSocket,
    createAdminSocket: mockSocket
  };
});

describe('Phase 10 Frontend: Demo Payment Flows (Customer, Admin, Rider)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function installFetchMock(handlers) {
    const fetchMock = vi.fn(async (url, options = {}) => {
      const target = String(url);
      const method = (options.method || 'GET').toUpperCase();
      for (const h of handlers) {
        if (h.match(target, method)) {
          const out = h.handle(target, method, options);
          return new Response(JSON.stringify(out.body), {
            status: out.status || 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      }
      return new Response(
        JSON.stringify({ success: false, error: { message: `Unhandled ${method} ${target}` } }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('supports Checkout UPI Demo failure -> retry -> success receipt without card inputs', async () => {
    window.localStorage.setItem(
      'skyppy_cart_v1',
      JSON.stringify([
        {
          productId: 'prod-1',
          name: 'Paracetamol 500mg',
          price: 10,
          category: 'MEDICINE',
          availability: true,
          quantity: 2
        }
      ])
    );

    const createdOrder = {
      _id: 'ord-demo-1001',
      status: 'PLACED',
      paymentMethod: 'UPI_DEMO',
      paymentStatus: 'PENDING',
      totalAmount: 20,
      createdAt: new Date().toISOString(),
      items: [{ name: 'Paracetamol 500mg', price: 10, quantity: 2 }],
      deliveryAddress: {
        street: '100 Residency Rd',
        city: 'Bengaluru',
        postalCode: '560025',
        coordinates: { lat: 12.97, lng: 77.6 }
      }
    };

    let currentOrder = { ...createdOrder };
    let attempts = [];

    const fetchMock = installFetchMock([
      {
        match: (u) => u.endsWith('/api/auth/me'),
        handle: () => ({
          body: {
            success: true,
            data: {
              user: {
                _id: 'cust-1',
                name: 'Ananya Rao',
                email: 'customer@skyppy.dev',
                phone: '+91 90000 00001',
                role: 'CUSTOMER'
              }
            }
          }
        })
      },
      {
        match: (u, m) => u.endsWith('/api/auth/me/address') && m === 'PATCH',
        handle: () => ({ body: { success: true, data: { savedAddress: {} } } })
      },
      {
        match: (u) => u.includes('/api/navigation/geocode'),
        handle: () => ({
          body: {
            success: true,
            data: { found: true, location: { lat: 12.97, lng: 77.6, displayName: 'Residency Rd' } }
          }
        })
      },
      {
        match: (u, m) => u.endsWith('/api/orders') && m === 'POST',
        handle: () => ({
          status: 201,
          body: { success: true, data: { order: currentOrder, activityHistory: [] } }
        })
      },
      {
        match: (u, m) => u.endsWith('/api/payments/demo') && m === 'POST',
        handle: (_u, _m, opts) => {
          const payload = JSON.parse(opts.body);
          if (payload.outcome === 'FAILED') {
            const failPayment = {
              _id: 'pay-fail-1',
              method: payload.method,
              providerLabel: payload.subMethod,
              status: 'FAILED',
              amount: 20,
              transactionId: 'DEMO-FAIL-1111',
              failureReason: 'Simulated demo payment declined',
              processedAt: new Date().toISOString()
            };
            currentOrder = {
              ...currentOrder,
              paymentMethod: payload.method,
              paymentStatus: 'FAILED',
              paymentTransactionId: failPayment.transactionId
            };
            attempts = [failPayment, ...attempts];
            return { status: 201, body: { success: true, data: { payment: failPayment, order: currentOrder } } };
          }

          const successPayment = {
            _id: 'pay-ok-2',
            method: payload.method,
            providerLabel: payload.subMethod,
            status: 'SUCCESS',
            amount: 20,
            transactionId: 'DEMO-OK-2222',
            processedAt: new Date().toISOString()
          };
          currentOrder = {
            ...currentOrder,
            paymentMethod: payload.method,
            paymentStatus: 'PAID',
            paymentTransactionId: successPayment.transactionId,
            paidAt: successPayment.processedAt
          };
          attempts = [successPayment, ...attempts];
          return {
            status: 201,
            body: { success: true, data: { payment: successPayment, order: currentOrder } }
          };
        }
      },
      {
        match: (u) => u.includes('/api/orders/ord-demo-1001'),
        handle: () => ({
          body: {
            success: true,
            data: { order: currentOrder, activityHistory: [], payments: attempts, tracking: null }
          }
        })
      }
    ]);

    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('DEMO PAYMENT — NO REAL MONEY WILL BE CHARGED')).toBeInTheDocument();
    });

    // Switch from default COD to Card Demo (verifying no card inputs) and then UPI Demo -> PhonePe
    fireEvent.click(screen.getByRole('button', { name: /Card Demo/i }));
    expect(screen.getByText(/real card numbers, CVV codes, and expiry dates are never collected/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /UPI Demo/i }));
    fireEvent.click(screen.getByRole('button', { name: /PhonePe \(Demo\)/i }));

    fireEvent.change(screen.getByLabelText(/Delivery street address/i), {
      target: { value: '100 Residency Rd' }
    });
    fireEvent.change(screen.getByLabelText(/City/i), { target: { value: 'Bengaluru' } });
    fireEvent.change(screen.getByLabelText(/Postal code/i), { target: { value: '560025' } });

    fireEvent.click(screen.getByRole('button', { name: /Place Order/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Complete Demo Payment' })).toBeInTheDocument();
    });

    // Simulate payment failure first
    fireEvent.click(screen.getByRole('button', { name: /Simulate Payment Failure/i }));
    await waitFor(() => {
      expect(screen.getByText(/Demo Payment Failed/i)).toBeInTheDocument();
      expect(screen.getByText(/DEMO-FAIL-1111/)).toBeInTheDocument();
    });

    // Retry and simulate success
    fireEvent.click(screen.getByRole('button', { name: /Simulate Payment Success/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Order Confirmed' })).toBeInTheDocument();
      expect(screen.getByText(/DEMO-OK-2222/)).toBeInTheDocument();
      expect(screen.getByText('Paid (Demo)')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalled();
  });

  it('shows simulated payment KPIs in Admin Dashboard and PREPAID vs COD tags in Rider Portal', async () => {
    installFetchMock([
      {
        match: (u) => u.endsWith('/api/auth/me'),
        handle: () => ({
          body: {
            success: true,
            data: { user: { _id: 'adm-1', name: 'Admin', email: 'admin@skyppy.dev', role: 'ADMIN' } }
          }
        })
      },
      {
        match: (u) => u.endsWith('/api/admin/dashboard'),
        handle: () => ({
          body: {
            success: true,
            data: {
              stats: {
                totalOrders: 3,
                ordersPlacedToday: 3,
                pendingOrders: 1,
                acceptedOrders: 1,
                pickedUpOrders: 0,
                deliveredOrders: 1,
                activeDeliveries: 1,
                totalCustomers: 2,
                availableRiders: 1,
                totalRiders: 1,
                totalSales: 65,
                completionRate: 33.3,
                successfulDemoPaymentsCount: 1,
                successfulDemoPaymentsTotal: 25,
                pendingCodPaymentsCount: 1,
                pendingCodPaymentsTotal: 30,
                failedDemoPaymentsCount: 2,
                failedDemoPaymentsTotal: 20
              },
              statusDistribution: [],
              recentOrders: [
                {
                  _id: 'ord-adm-1',
                  status: 'ACCEPTED',
                  paymentMethod: 'UPI_DEMO',
                  paymentStatus: 'PAID',
                  totalAmount: 25,
                  createdAt: new Date().toISOString(),
                  items: [{ name: 'Bowl', quantity: 2 }],
                  customer: { name: 'Customer A' },
                  deliveryAddress: { street: '1 MG Rd', city: 'Bengaluru' }
                }
              ],
              recentActivities: []
            }
          }
        })
      },
      {
        match: (u) => u.endsWith('/api/rider/assignments'),
        handle: () => ({
          body: {
            success: true,
            data: {
              availability: true,
              assignedOrders: [
                {
                  _id: 'ord-r-prepaid',
                  status: 'ACCEPTED',
                  paymentMethod: 'UPI_DEMO',
                  paymentStatus: 'PAID',
                  totalAmount: 25,
                  createdAt: new Date().toISOString(),
                  items: [{ name: 'Bowl', quantity: 2 }],
                  deliveryAddress: { street: '1 MG Rd', city: 'Bengaluru', postalCode: '560001' }
                }
              ],
              openRequests: [
                {
                  _id: 'ord-r-cod',
                  status: 'PLACED',
                  paymentMethod: 'COD',
                  paymentStatus: 'PENDING',
                  totalAmount: 30,
                  createdAt: new Date().toISOString(),
                  items: [{ name: 'Med', quantity: 1 }],
                  deliveryAddress: { street: '2 MG Rd', city: 'Bengaluru', postalCode: '560001' }
                }
              ]
            }
          }
        })
      }
    ]);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Successful Demo Payments')).toBeInTheDocument();
      expect(screen.getByText('Pending COD Payments')).toBeInTheDocument();
      expect(screen.getByText('Failed Demo Payments')).toBeInTheDocument();
      expect(screen.getByText(/Paid \(Demo\)/i)).toBeInTheDocument();
    });

    unmount();

    // Verify Rider assignments view shows PREPAID and COD badges
    installFetchMock([
      {
        match: (u) => u.endsWith('/api/auth/me'),
        handle: () => ({
          body: {
            success: true,
            data: { user: { _id: 'rid-1', name: 'Vikram', email: 'rider@skyppy.dev', role: 'RIDER' } }
          }
        })
      },
      {
        match: (u) => u.endsWith('/api/rider/assignments'),
        handle: () => ({
          body: {
            success: true,
            data: {
              availability: true,
              assignedOrders: [
                {
                  _id: 'ord-r-prepaid',
                  status: 'ACCEPTED',
                  paymentMethod: 'UPI_DEMO',
                  paymentStatus: 'PAID',
                  totalAmount: 25,
                  createdAt: new Date().toISOString(),
                  items: [{ name: 'Bowl', quantity: 2 }],
                  deliveryAddress: { street: '1 MG Rd', city: 'Bengaluru', postalCode: '560001' }
                }
              ],
              openRequests: [
                {
                  _id: 'ord-r-cod',
                  status: 'PLACED',
                  paymentMethod: 'COD',
                  paymentStatus: 'PENDING',
                  totalAmount: 30,
                  createdAt: new Date().toISOString(),
                  items: [{ name: 'Med', quantity: 1 }],
                  deliveryAddress: { street: '2 MG Rd', city: 'Bengaluru', postalCode: '560001' }
                }
              ]
            }
          }
        })
      }
    ]);

    render(
      <MemoryRouter initialEntries={['/rider/assignments']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('PREPAID — DEMO PAYMENT')).toBeInTheDocument();
      expect(screen.getByText('CASH ON DELIVERY')).toBeInTheDocument();
    });
  });
});
