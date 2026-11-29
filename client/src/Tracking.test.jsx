import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';

const socketHandlers = new Map();
const socketEmitSpy = vi.fn();

vi.mock('./services/socket.js', () => {
  const createMockSocket = () => ({
    on: (event, cb) => {
      socketHandlers.set(event, cb);
    },
    emit: socketEmitSpy,
    disconnect: vi.fn()
  });
  return {
    createSocket: createMockSocket,
    createAdminSocket: createMockSocket
  };
});

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  });
}

function renderAt(route) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>
  );
}

describe('Phase H: Real-Time Rider Navigation, OSRM Routing, Telemetry & Live Tracking', () => {
  const origGeo = navigator.geolocation;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    socketHandlers.clear();
    socketEmitSpy.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: origGeo
    });
  });

  it('uses browser watchPosition for real GPS telemetry, stops after delivery, and handles permission denial without faking simulation', async () => {
    const clearWatchSpy = vi.fn();
    let activeWatchSuccess = null;
    let activeWatchError = null;

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: vi.fn((success, error) => {
          activeWatchSuccess = success;
          activeWatchError = error;
          return 77;
        }),
        clearWatch: clearWatchSpy
      }
    });

    const riderOrder = {
      _id: 'ord-gps-1',
      customer: { _id: 'c1', name: 'Customer One', phone: '+9199999' },
      items: [{ product: 'p1', name: 'Chicken Bowl', price: 12, quantity: 1 }],
      deliveryAddress: {
        street: '18 Church Street',
        city: 'Bengaluru',
        postalCode: '560001',
        coordinates: { lat: 12.9752, lng: 77.6046 }
      },
      pickupLocation: {
        name: 'Skyppy Central Hub',
        address: 'Indiranagar',
        lat: 12.9784,
        lng: 77.6408
      },
      totalAmount: 12,
      status: 'ACCEPTED',
      createdAt: '2026-11-29T10:00:00.000Z'
    };

    const postedTelemetry = [];
    const routeRequests = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts = {}) => {
      if (url.endsWith('/auth/me')) {
        return jsonResponse({
          success: true,
          data: { user: { _id: 'r1', name: 'Aarav Rider', email: 'rider1@skyppytrack.com', role: 'RIDER' } }
        });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}`)) {
        return jsonResponse({ success: true, data: { order: riderOrder, riderLocations: [] } });
      }
      if (url.endsWith('/navigation/route')) {
        const reqBody = JSON.parse(opts.body);
        routeRequests.push(reqBody);
        return jsonResponse({
          success: true,
          data: {
            route: {
              available: true,
              provider: 'OSRM',
              distanceMeters: 2200,
              durationSeconds: 360,
              geometry: [
                [reqBody.origin.lat, reqBody.origin.lng],
                [12.977, 77.625],
                [reqBody.destination.lat, reqBody.destination.lng]
              ],
              steps: [
                {
                  instruction: 'Turn right onto 100 Feet Rd',
                  distanceMeters: 800,
                  durationSeconds: 120,
                  maneuverType: 'turn',
                  location: [12.977, 77.625]
                }
              ]
            }
          }
        });
      }
      if (url.endsWith('/rider/location')) {
        const body = JSON.parse(opts.body);
        postedTelemetry.push(body);
        return jsonResponse({
          success: true,
          data: {
            location: body,
            currentLocation: { lat: body.latitude, lng: body.longitude },
            lastLocationUpdate: '2026-11-29T10:05:00.000Z'
          }
        });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}/pickup`)) {
        riderOrder.status = 'PICKED_UP';
        return jsonResponse({ success: true, data: { order: riderOrder } });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}/deliver`)) {
        riderOrder.status = 'DELIVERED';
        return jsonResponse({ success: true, data: { order: riderOrder } });
      }
      return jsonResponse({ success: true, data: {} });
    });

    renderAt(`/rider/assignments/${riderOrder._id}`);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Share Device GPS/i })).toBeInTheDocument();
    });

    // Test permission denied first: must show error and NEVER send simulated coordinates
    fireEvent.click(screen.getByRole('button', { name: /Share Device GPS/i }));
    expect(navigator.geolocation.watchPosition).toHaveBeenCalledTimes(1);

    await act(async () => {
      activeWatchError({ code: 1, message: 'Permission denied' });
    });

    await waitFor(() => {
      expect(screen.getByText(/Device location permission denied/i)).toBeInTheDocument();
    });
    expect(postedTelemetry).toHaveLength(0);

    // Retry with permission granted -> emits real GPS telemetry + requests pickup route + renders motorcycle icon
    fireEvent.click(screen.getByRole('button', { name: /Share Device GPS/i }));
    await act(async () => {
      activeWatchSuccess({
        coords: { latitude: 12.9718, longitude: 77.5951, accuracy: 14, heading: 85, speed: 6.5 },
        timestamp: 1764410700000
      });
    });

    await waitFor(() => {
      expect(postedTelemetry).toHaveLength(1);
      expect(postedTelemetry[0]).toMatchObject({
        source: 'GPS',
        latitude: 12.9718,
        longitude: 77.5951,
        accuracy: 14,
        heading: 85
      });
    });

    // Before pickup: route destination must be Pickup Hub (12.9784, 77.6408)
    await waitFor(() => {
      expect(routeRequests.some((r) => Math.abs(r.destination.lat - 12.9784) < 0.001)).toBe(true);
    });
    expect(document.querySelector('.skyppy-motorcycle-marker')).not.toBeNull();
    expect(screen.getByText(/Turn right onto 100 Feet Rd/i)).toBeInTheDocument();

    // Pickup transitions active target to customer destination (12.9752, 77.6046)
    fireEvent.click(screen.getByRole('button', { name: /2\. Confirm Pickup/i }));
    await waitFor(() => {
      expect(routeRequests.some((r) => Math.abs(r.destination.lat - 12.9752) < 0.001)).toBe(true);
      expect(screen.getByRole('button', { name: /3\. Complete Delivery/i })).toBeEnabled();
    });

    // Complete delivery -> watchPosition cleared cleanly
    fireEvent.click(screen.getByRole('button', { name: /3\. Complete Delivery/i }));
    await waitFor(() => {
      expect(screen.getByText(/Delivery completed — location sharing stopped/i)).toBeInTheDocument();
    });
    expect(clearWatchSpy).toHaveBeenCalledWith(77);
  });

  it('asks customer to pick on map when address fails geocoding and displays live + stale GPS & routing failure fallback on OrderDetails', async () => {
    const now = Date.now();
    const staleIso = new Date(now - 3 * 60 * 1000).toISOString();

    window.localStorage.setItem(
      'skyppy_cart_v1',
      JSON.stringify([
        { productId: 'food-1', name: 'Bowl', price: 12, category: 'FOOD', availability: true, quantity: 1 }
      ])
    );

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (url.endsWith('/auth/me')) {
        return jsonResponse({
          success: true,
          data: {
            user: {
              _id: 'c1',
              name: 'Yeshwanth',
              email: 'c@example.com',
              phone: '+919876543210',
              role: 'CUSTOMER'
            }
          }
        });
      }
      if (url.endsWith('/navigation/geocode')) {
        return jsonResponse({
          success: true,
          data: { found: false, location: null, reason: 'Address could not be matched' }
        });
      }
      if (url.endsWith('/navigation/route')) {
        return jsonResponse(
          { success: false, error: { code: 'ROUTING_UNAVAILABLE', message: 'OSRM down' } },
          503
        );
      }
      if (url.endsWith('/orders/ord-live-9')) {
        return jsonResponse({
          success: true,
          data: {
            order: {
              _id: 'ord-live-9',
              customer: { _id: 'c1', name: 'Yeshwanth' },
              items: [{ name: 'Bowl', price: 12, quantity: 1 }],
              deliveryAddress: {
                street: '18 Church Street',
                city: 'Bengaluru',
                postalCode: '560001',
                coordinates: { lat: 12.9752, lng: 77.6046 }
              },
              pickupLocation: { name: 'Hub', lat: 12.9784, lng: 77.6408 },
              totalAmount: 12,
              status: 'PICKED_UP',
              assignedRider: { user: { name: 'Maya Rider', phone: '+15550100003' } },
              createdAt: '2026-11-29T10:00:00.000Z',
              estimatedDeliveryTime: null
            },
            activityHistory: [],
            latestLocation: {
              latitude: 12.9765,
              longitude: 77.621,
              heading: 120,
              source: 'GPS',
              timestamp: staleIso
            }
          }
        });
      }
      return jsonResponse({ success: true, data: { products: [] } });
    });

    // 1. Verify unresolved address on Checkout prompts customer to pick on map (never uses fake coords)
    const { unmount } = renderAt('/checkout');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Delivery street address/i), {
      target: { value: 'Unknown Mystery Lane' }
    });
    fireEvent.change(screen.getByLabelText(/^City/i), { target: { value: 'Mysuru' } });
    fireEvent.change(screen.getByLabelText(/Postal code/i), { target: { value: '570001' } });
    fireEvent.click(screen.getByRole('button', { name: /Place Order/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Could not accurately resolve coordinates for this address/i)
      ).toBeInTheDocument();
    });
    unmount();

    // 2. Verify OrderDetails handles stale GPS, routing failure ("ETA unavailable"), and live Socket.IO update
    renderAt('/orders/ord-live-9');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Order #D-LIVE-9/i })).toBeInTheDocument();
      expect(screen.getByText(/Road routing fallback/i)).toBeInTheDocument();
    });

    // Routing failure shows ETA unavailable; disconnected shows last update
    expect(screen.getByText(/Disconnected · Last update/i)).toBeInTheDocument();
    expect(screen.getAllByText('ETA unavailable').length).toBeGreaterThanOrEqual(1);

    // Connect socket before new GPS ping -> old timestamp clearly shows Stale status
    await act(async () => {
      socketHandlers.get('connect')?.();
    });
    expect(screen.getByText(/Stale Update · Last update/i)).toBeInTheDocument();

    // Push live fresh update -> switches to Live GPS Active automatically
    await act(async () => {
      socketHandlers.get('rider:locationUpdated')?.({
        orderId: 'ord-live-9',
        riderId: 'r2',
        latitude: 12.9759,
        longitude: 77.6122,
        heading: 260,
        source: 'GPS',
        timestamp: new Date().toISOString()
      });
    });

    await waitFor(() => {
      expect(socketEmitSpy).toHaveBeenCalledWith('join:order', 'ord-live-9');
      expect(screen.getByText('Live GPS Active')).toBeInTheDocument();
    });
  });

  it('updates Admin Live Tracking with live Socket.IO telemetry, road progress, and freshness', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (url.endsWith('/auth/me')) {
        return jsonResponse({
          success: true,
          data: { user: { _id: 'adm1', name: 'Admin', email: 'yeshwanthp949@gmail.com', role: 'ADMIN' } }
        });
      }
      if (url.endsWith('/admin/tracking')) {
        return jsonResponse({
          success: true,
          data: {
            hub: { name: 'Skyppy Hub', lat: 12.9784, lng: 77.6408 },
            riders: [],
            activeOrders: [
              {
                _id: 'ord-adm-1',
                status: 'PICKED_UP',
                customer: { name: 'Yeshwanth', phone: '+91999' },
                deliveryAddress: {
                  street: '18 Church Street',
                  city: 'Bengaluru',
                  postalCode: '560001',
                  coordinates: { lat: 12.9752, lng: 77.6046 }
                },
                pickupLocation: { name: 'Skyppy Hub', lat: 12.9784, lng: 77.6408 },
                assignedRider: {
                  _id: 'rider-1',
                  availability: true,
                  user: { name: 'Aarav Rider' },
                  currentLocation: { lat: 12.977, lng: 77.625 },
                  lastLocationUpdate: new Date().toISOString(),
                  locationTelemetry: { heading: 250, source: 'GPS' }
                }
              }
            ]
          }
        });
      }
      if (url.endsWith('/navigation/route')) {
        return jsonResponse({
          success: true,
          data: {
            route: {
              available: true,
              provider: 'OSRM',
              distanceMeters: 1500,
              durationSeconds: 300,
              geometry: [
                [12.977, 77.625],
                [12.976, 77.615],
                [12.9752, 77.6046]
              ],
              steps: []
            }
          }
        });
      }
      return jsonResponse({ success: true, data: {} });
    });

    renderAt('/admin/tracking');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Live Delivery Monitoring' })).toBeInTheDocument();
      expect(screen.getByText('Aarav Rider')).toBeInTheDocument();
    });

    await act(async () => {
      socketHandlers.get('connect')?.();
      socketHandlers.get('rider:locationUpdated')?.({
        orderId: 'ord-adm-1',
        riderId: 'rider-1',
        latitude: 12.976,
        longitude: 77.615,
        heading: 255,
        source: 'GPS',
        timestamp: new Date().toISOString()
      });
    });

    await waitFor(() => {
      expect(socketEmitSpy).toHaveBeenCalledWith('join:admin');
      expect(screen.getByText(/12\.9760, 77\.6150/)).toBeInTheDocument();
      expect(screen.getByText(/Road Progress & Distance Left/i)).toBeInTheDocument();
    });
  });
});
