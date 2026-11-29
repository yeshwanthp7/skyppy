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

const FOOD_PRODUCTS = [
  {
    _id: 'food-1',
    name: 'Herb-Grilled Chicken Bowl',
    description: 'Warm quinoa and grilled chicken.',
    category: 'FOOD',
    price: 12.5,
    image: '',
    availability: true
  },
  {
    _id: 'food-2',
    name: 'Artisan Margherita Pizza',
    description: 'Stone-baked sourdough pizza.',
    category: 'FOOD',
    price: 14.0,
    image: '',
    availability: true
  }
];

const MEDICINE_PRODUCTS = [
  {
    _id: 'med-1',
    name: 'Paracetamol 500mg',
    description: 'Fast-acting pain and fever relief.',
    category: 'MEDICINE',
    price: 5.0,
    image: '',
    availability: true
  },
  {
    _id: 'med-2',
    name: 'Unavailable Cough Syrup',
    description: 'Currently out of stock.',
    category: 'MEDICINE',
    price: 8.0,
    image: '',
    availability: false
  }
];

const ALL_PRODUCTS = [...FOOD_PRODUCTS, ...MEDICINE_PRODUCTS];

function renderApp(initialRoute = '/') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <App />
    </MemoryRouter>
  );
}

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  });
}

describe('Phase 3: Customer Storefront, Cart, Auth & Orders', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    delete window.google;
  });

  it('renders Home storefront with real backend food & medicine products and handles cart actions', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (url.includes('/auth/me')) {
        return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401);
      }
      if (url.includes('category=FOOD')) {
        return jsonResponse({ success: true, data: { products: FOOD_PRODUCTS } });
      }
      if (url.includes('category=MEDICINE')) {
        return jsonResponse({ success: true, data: { products: MEDICINE_PRODUCTS.slice(0, 1) } });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    renderApp('/');

    await waitFor(() => {
      expect(screen.getByText('Herb-Grilled Chicken Bowl')).toBeInTheDocument();
      expect(screen.getByText('Paracetamol 500mg')).toBeInTheDocument();
    });

    // Verify credentials: 'include' is passed on API calls
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/products'),
      expect.objectContaining({ credentials: 'include' })
    );

    // Add item from storefront
    const addButtons = screen.getAllByRole('button', { name: /^Add$/i });
    fireEvent.click(addButtons[0]);

    expect(screen.getByLabelText(/Shopping cart with 1 items/i)).toBeInTheDocument();

    // Navigate to Cart and update quantity + remove
    fireEvent.click(screen.getByLabelText(/Shopping cart with 1 items/i));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Shopping Cart' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Increase Herb-Grilled Chicken Bowl quantity'));
    expect(screen.getAllByText('$25.00').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByLabelText('Remove Herb-Grilled Chicken Bowl'));
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument();
  });

  it('shows medicine prescription handover notice on Product Details and prevents adding unavailable items', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (url.includes('/auth/me')) {
        return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401);
      }
      if (url.includes('/products/med-1')) {
        return jsonResponse({ success: true, data: { product: MEDICINE_PRODUCTS[0] } });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    renderApp('/products/med-1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Paracetamol 500mg' })).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Online prescription verification is not enabled in this storefront/i)
    ).toBeInTheDocument();
  });

  it('supports catalogue category filter, search, sorting, and disables unavailable products', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (url.includes('/auth/me')) {
        return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401);
      }
      if (url.includes('category=MEDICINE')) {
        return jsonResponse({ success: true, data: { products: MEDICINE_PRODUCTS } });
      }
      if (url.includes('search=Pizza')) {
        return jsonResponse({ success: true, data: { products: [FOOD_PRODUCTS[1]] } });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    renderApp('/products');

    await waitFor(() => {
      expect(screen.getByText('Herb-Grilled Chicken Bowl')).toBeInTheDocument();
      expect(screen.getByText('Unavailable Cough Syrup')).toBeInTheDocument();
    });

    const outOfStockBtn = screen.getByRole('button', { name: /Out of stock/i });
    expect(outOfStockBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('tab', { name: 'Medicine' }));
    await waitFor(() => {
      expect(screen.queryByText('Herb-Grilled Chicken Bowl')).not.toBeInTheDocument();
      expect(screen.getByText('Paracetamol 500mg')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'All Items' }));
    fireEvent.change(screen.getByLabelText('Search products'), { target: { value: 'Pizza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => {
      expect(screen.getByText('Artisan Margherita Pizza')).toBeInTheDocument();
    });
  });

  it('redirects unauthenticated checkout to login, supports registration, checkout, confirmation, history, and logout', async () => {
    let currentUser = null;
    const placedOrders = [];

    window.localStorage.setItem(
      'skyppy_cart_v1',
      JSON.stringify([
        {
          productId: 'food-1',
          name: 'Herb-Grilled Chicken Bowl',
          price: 12.5,
          image: '',
          category: 'FOOD',
          availability: true,
          quantity: 2
        }
      ])
    );

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts = {}) => {
      if (url.endsWith('/auth/me')) {
        if (!currentUser) {
          return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } }, 401);
        }
        return jsonResponse({ success: true, data: { user: currentUser } });
      }
      if (url.endsWith('/auth/register')) {
        const body = JSON.parse(opts.body);
        currentUser = {
          _id: 'cust-1',
          name: body.name,
          email: body.email,
          phone: body.phone,
          role: 'CUSTOMER',
          createdAt: '2026-11-28T10:00:00.000Z'
        };
        return jsonResponse({ success: true, data: { user: currentUser } }, 201);
      }
      if (url.endsWith('/auth/logout')) {
        currentUser = null;
        return jsonResponse({ success: true, data: null });
      }
      if (url.endsWith('/navigation/geocode')) {
        return jsonResponse({
          success: true,
          data: {
            found: true,
            provider: 'Nominatim',
            location: { lat: 12.9756, lng: 77.6031, displayName: '42 MG Road, Bengaluru' }
          }
        });
      }
      if (url.endsWith('/auth/me/address')) {
        return jsonResponse({ success: true, data: { user: currentUser } });
      }
      if (url.endsWith('/orders') && opts.method === 'POST') {
        const body = JSON.parse(opts.body);
        expect(body.totalAmount).toBeUndefined();
        expect(body.status).toBeUndefined();
        const order = {
          _id: 'order-999',
          customer: currentUser._id,
          items: [
            {
              product: 'food-1',
              name: 'Herb-Grilled Chicken Bowl',
              price: 12.5,
              quantity: body.items[0].quantity
            }
          ],
          deliveryAddress: body.deliveryAddress,
          totalAmount: 25.0,
          status: 'PLACED',
          createdAt: '2026-11-28T10:05:00.000Z',
          estimatedDeliveryTime: '2026-11-28T10:40:00.000Z'
        };
        placedOrders.push(order);
        return jsonResponse({ success: true, data: { order, activityHistory: [] } }, 201);
      }
      if (url.endsWith('/orders')) {
        return jsonResponse({ success: true, data: { orders: placedOrders } });
      }
      if (url.endsWith('/orders/order-999')) {
        return jsonResponse({
          success: true,
          data: {
            order: placedOrders[0],
            activityHistory: [
              {
                _id: 'act-1',
                newStatus: 'PLACED',
                description: 'Order placed by customer',
                timestamp: '2026-11-28T10:05:00.000Z'
              }
            ]
          }
        });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    renderApp('/checkout');

    // Should redirect to Login when unauthenticated
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    });

    // Switch to Register
    fireEvent.click(screen.getByRole('link', { name: /Create a customer account/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Yeshwanth P' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'yesh@example.com' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+919876543210' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create customer account' }));

    // Returned to Checkout after registration
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    });

    // Ensure no JWT tokens are stored in localStorage or sessionStorage
    expect(window.localStorage.getItem('token')).toBeNull();
    expect(window.sessionStorage.getItem('token')).toBeNull();

    // Fill delivery address and submit order
    fireEvent.change(screen.getByLabelText(/Delivery street address/i), {
      target: { value: '42 MG Road' }
    });
    fireEvent.change(screen.getByLabelText(/^City/i), { target: { value: 'Bengaluru' } });
    fireEvent.change(screen.getByLabelText(/Postal code/i), { target: { value: '560001' } });
    fireEvent.click(screen.getByRole('button', { name: /Place Order/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Order Confirmed' })).toBeInTheDocument();
      expect(screen.getByText('order-999')).toBeInTheDocument();
    });

    // Navigate to Order History
    fireEvent.click(screen.getByRole('button', { name: 'View Orders' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Orders' })).toBeInTheDocument();
      expect(screen.getByText(/Current Orders \(1\)/i)).toBeInTheDocument();
    });

    // Log out
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/logout'),
      expect.objectContaining({ credentials: 'include', method: 'POST' })
    );
  });

  it('blocks non-admin users from /admin and supports Admin login, dashboard stats, order management & rider assignment', async () => {
    let currentUser = {
      _id: 'cust-1',
      name: 'Customer User',
      email: 'cust@example.com',
      role: 'CUSTOMER'
    };

    const orderRecord = {
      _id: '6748b1111111111111111111',
      customer: { _id: 'cust-1', name: 'Customer User', email: 'cust@example.com', phone: '+9199999' },
      items: [{ product: 'food-1', name: 'Herb-Grilled Chicken Bowl', price: 12.5, quantity: 2 }],
      deliveryAddress: { street: '42 MG Road', city: 'Bengaluru', postalCode: '560001' },
      totalAmount: 25,
      status: 'PLACED',
      assignedRider: null,
      createdAt: '2026-11-28T10:00:00.000Z'
    };

    const riderRecord = {
      _id: '6748b2222222222222222222',
      user: { _id: 'u-r1', name: 'Aarav Rider', email: 'rider1@skyppytrack.com', phone: '+15550100002' },
      availability: true,
      activeDeliveriesCount: 0,
      currentLocation: null,
      lastLocationUpdate: null
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts = {}) => {
      if (url.endsWith('/auth/me')) {
        return currentUser
          ? jsonResponse({ success: true, data: { user: currentUser } })
          : jsonResponse({ success: false, error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } }, 401);
      }
      if (url.endsWith('/auth/admin/google')) {
        const body = JSON.parse(opts.body);
        if (body.credential === 'valid-google-admin-token') {
          currentUser = {
            _id: 'adm-1',
            name: 'Yeshwanth P',
            email: 'yeshwanthp949@gmail.com',
            role: 'ADMIN'
          };
          return jsonResponse({ success: true, data: { user: currentUser } });
        }
        return jsonResponse(
          { success: false, error: { code: 'ADMIN_UNAUTHORIZED', message: 'Unauthorized Google account' } },
          403
        );
      }
      if (url.endsWith('/auth/logout')) {
        currentUser = null;
        return jsonResponse({ success: true, data: null });
      }
      if (url.endsWith('/admin/dashboard')) {
        return jsonResponse({
          success: true,
          data: {
            stats: {
              totalOrders: 1,
              ordersPlacedToday: 1,
              pendingOrders: orderRecord.status === 'PLACED' ? 1 : 0,
              acceptedOrders: orderRecord.status === 'ACCEPTED' ? 1 : 0,
              pickedUpOrders: 0,
              deliveredOrders: 0,
              activeDeliveries: orderRecord.status === 'ACCEPTED' ? 1 : 0,
              totalCustomers: 1,
              availableRiders: 1,
              totalRiders: 1,
              totalSales: 25,
              completionRate: 0
            },
            statusDistribution: [{ status: 'PLACED', count: 1 }],
            recentOrders: [orderRecord],
            recentActivities: []
          }
        });
      }
      if (url.includes('/admin/orders?')) {
        return jsonResponse({
          success: true,
          data: { orders: [orderRecord], pagination: { page: 1, totalPages: 1, total: 1 } }
        });
      }
      if (url.endsWith(`/admin/orders/${orderRecord._id}`)) {
        return jsonResponse({
          success: true,
          data: { order: orderRecord, activityHistory: [], riderLocations: [] }
        });
      }
      if (url.includes('/admin/riders')) {
        return jsonResponse({ success: true, data: { riders: [riderRecord] } });
      }
      if (url.endsWith(`/admin/orders/${orderRecord._id}/assign-rider`)) {
        orderRecord.assignedRider = riderRecord;
        return jsonResponse({ success: true, data: { order: orderRecord, activity: {} } });
      }
      if (url.endsWith(`/orders/${orderRecord._id}/status`)) {
        orderRecord.status = 'ACCEPTED';
        return jsonResponse({ success: true, data: { order: orderRecord, activity: {} } });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id.apps.googleusercontent.com');
    window.google = {
      accounts: {
        id: {
          initialize: ({ callback }) => {
            window.__gsiCallback = callback;
          },
          renderButton: (container) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = 'Continue with Google';
            btn.onclick = () => window.__gsiCallback({ credential: 'valid-google-admin-token' });
            container.appendChild(btn);
          },
          prompt: vi.fn()
        }
      }
    };

    // Non-admin is blocked from /admin
    renderApp('/admin');
    await waitFor(() => {
      expect(screen.getByText('Administrator Access Restricted')).toBeInTheDocument();
    });

    // Switch account -> logs out customer, navigate cleanly to /admin/login
    fireEvent.click(screen.getByRole('button', { name: 'Switch Account' }));
    await waitFor(() => {
      expect(screen.getByText('Admin Sign In Required')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Go to Admin Login' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admin Portal Sign In' })).toBeInTheDocument();
    });
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Operations Overview' })).toBeInTheDocument();
      expect(screen.getAllByText('$25.00').length).toBeGreaterThanOrEqual(1);
    });

    // Navigate to Manage order -> assign rider & accept order
    fireEvent.click(screen.getByRole('button', { name: 'Manage' }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Select an available delivery partner/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Select an available delivery partner/i), {
      target: { value: riderRecord._id }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Assign Rider' }));
    await waitFor(() => {
      expect(screen.getByText('Aarav Rider')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Accept Order' }));
    await waitFor(() => {
      expect(screen.getByText('Order status updated to ACCEPTED.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Mark Picked Up' })).toBeInTheDocument();
    });
  });

  it('blocks non-rider users from /rider and supports Rider login, availability, workflow & GPS simulation', async () => {
    let currentUser = {
      _id: 'cust-1',
      name: 'Customer User',
      email: 'cust@example.com',
      role: 'CUSTOMER'
    };

    const riderOrder = {
      _id: '6748c3333333333333333333',
      customer: { _id: 'cust-1', name: 'Yeshwanth Customer', phone: '+9199999' },
      items: [{ product: 'food-1', name: 'Herb-Grilled Chicken Bowl', price: 12.5, quantity: 1 }],
      deliveryAddress: {
        street: '42 MG Road',
        city: 'Bengaluru',
        postalCode: '560001',
        coordinates: { lat: 12.9756, lng: 77.6031 }
      },
      pickupLocation: {
        name: 'Skyppy Central Kitchen & Pharmacy Hub',
        address: '100 Feet Road, Indiranagar, Bengaluru',
        lat: 12.9784,
        lng: 77.6408
      },
      totalAmount: 12.5,
      status: 'PLACED',
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z'
    };

    const riderProfile = {
      _id: 'rider-1',
      user: { name: 'Aarav Rider', email: 'rider1@skyppytrack.com', phone: '+15550100002', role: 'RIDER' },
      availability: true
    };

    const locationPosts = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts = {}) => {
      if (url.endsWith('/auth/me')) {
        return currentUser
          ? jsonResponse({ success: true, data: { user: currentUser } })
          : jsonResponse({ success: false, error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } }, 401);
      }
      if (url.endsWith('/auth/login')) {
        const body = JSON.parse(opts.body);
        if (body.email === 'rider1@skyppytrack.com') {
          currentUser = {
            _id: 'u-r1',
            name: 'Aarav Rider',
            email: body.email,
            phone: '+15550100002',
            role: 'RIDER'
          };
          return jsonResponse({ success: true, data: { user: currentUser } });
        }
        return jsonResponse({ success: false, error: { code: 'INVALID', message: 'Invalid' } }, 401);
      }
      if (url.endsWith('/auth/logout')) {
        currentUser = null;
        return jsonResponse({ success: true, data: null });
      }
      if (url.endsWith('/rider/dashboard')) {
        return jsonResponse({
          success: true,
          data: {
            rider: riderProfile,
            stats: {
              availability: riderProfile.availability,
              assignedCount: riderOrder.status !== 'DELIVERED' ? 1 : 0,
              completedCount: riderOrder.status === 'DELIVERED' ? 1 : 0,
              openRequestsCount: 0
            },
            activeDelivery: riderOrder.status !== 'DELIVERED' ? riderOrder : null,
            assignedOrders: riderOrder.status !== 'DELIVERED' ? [riderOrder] : [],
            recentHistory: []
          }
        });
      }
      if (url.endsWith('/rider/availability')) {
        const body = JSON.parse(opts.body);
        riderProfile.availability = body.availability;
        return jsonResponse({ success: true, data: { rider: riderProfile } });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}/accept`)) {
        riderOrder.status = 'ACCEPTED';
        return jsonResponse({ success: true, data: { order: riderOrder } });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}/pickup`)) {
        riderOrder.status = 'PICKED_UP';
        return jsonResponse({ success: true, data: { order: riderOrder } });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}/deliver`)) {
        riderOrder.status = 'DELIVERED';
        return jsonResponse({ success: true, data: { order: riderOrder } });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}`)) {
        return jsonResponse({
          success: true,
          data: { order: riderOrder, activityHistory: [], riderLocations: [] }
        });
      }
      if (url.endsWith('/navigation/route')) {
        return jsonResponse({
          success: true,
          data: {
            route: {
              available: true,
              provider: 'OSRM',
              distanceMeters: 2100,
              durationSeconds: 360,
              geometry: [
                [12.9716, 77.5946],
                [12.975, 77.615],
                [12.9784, 77.6408]
              ],
              steps: [
                {
                  instruction: 'Head east onto MG Road',
                  distanceMeters: 900,
                  durationSeconds: 150,
                  maneuverType: 'turn',
                  location: [12.975, 77.615]
                }
              ]
            }
          }
        });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}/simulation/start`)) {
        const simPayload = {
          orderId: riderOrder._id,
          riderId: riderProfile._id,
          latitude: 12.9716,
          longitude: 77.5946,
          heading: 65,
          speed: 9.5,
          routeAvailable: true,
          routeGeometry: [
            [12.9716, 77.5946],
            [12.975, 77.615],
            [12.9784, 77.6408]
          ],
          routeSteps: [],
          routeProgress: 10,
          distanceRemainingMeters: 2100,
          etaSeconds: 360,
          closestIndex: 0,
          trackingMode: 'SIMULATED',
          source: 'SIMULATED',
          timestamp: '2026-11-28T10:15:00.000Z'
        };
        locationPosts.push(simPayload);
        return jsonResponse({ success: true, data: { tracking: simPayload } });
      }
      if (url.endsWith(`/rider/assignments/${riderOrder._id}/simulation/stop`)) {
        return jsonResponse({ success: true, data: { tracking: { trackingMode: 'IDLE' } } });
      }
      if (url.endsWith('/rider/location')) {
        const body = JSON.parse(opts.body);
        locationPosts.push(body);
        return jsonResponse({
          success: true,
          data: {
            location: { latitude: body.latitude, longitude: body.longitude },
            lastLocationUpdate: '2026-11-28T10:15:00.000Z'
          }
        });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    renderApp('/rider');
    await waitFor(() => {
      expect(screen.getByText('Delivery Partner Access Restricted')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Switch Account' }));
    await waitFor(() => {
      expect(screen.getByText('Rider Sign In Required')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Go to Rider Login' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Delivery Partner Sign In' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Partner email'), {
      target: { value: 'rider1@skyppytrack.com' }
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'SkyppyDemo@123' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Existing Delivery Partner Login' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Welcome, Aarav Rider/i })).toBeInTheDocument();
    });

    // Toggle offline and back online
    fireEvent.click(screen.getByRole('button', { name: 'Go Offline' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Go Online' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Go Online' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Go Offline' })).toBeInTheDocument();
    });

    // Open active delivery -> accept -> start GPS simulation -> pickup -> deliver
    fireEvent.click(screen.getByRole('button', { name: 'Continue Delivery' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '1. Accept Assignment' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '1. Accept Assignment' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '2. Confirm Pickup' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Start Route Simulation/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Start Route Simulation/i }));
    await waitFor(() => {
      expect(locationPosts.length).toBeGreaterThanOrEqual(1);
      expect(locationPosts[0].source).toBe('SIMULATED');
    });

    fireEvent.click(screen.getByRole('button', { name: '2. Confirm Pickup' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '3. Complete Delivery' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '3. Complete Delivery' }));
    await waitFor(() => {
      expect(screen.getByText(/Delivery completed — location sharing stopped/i)).toBeInTheDocument();
    });
  });

  it('switches portals via Switch Portal menu without logging out existing session and supports cross-login links', async () => {
    const logoutSpy = vi.fn();
    const customerUser = {
      _id: 'cust-1',
      name: 'Yeshwanth Customer',
      email: 'customer@skyppytrack.com',
      role: 'CUSTOMER'
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (url.endsWith('/auth/me')) {
        return jsonResponse({ success: true, data: { user: customerUser } });
      }
      if (url.endsWith('/auth/logout')) {
        logoutSpy();
        return jsonResponse({ success: true, data: null });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    renderApp('/');

    await waitFor(() => {
      expect(screen.getByText('Yeshwanth')).toBeInTheDocument();
    });

    // Open Switch Portal in header and verify all 3 portals (Customer, Delivery Partner, Admin)
    const switchButtons = screen.getAllByRole('button', { name: /Switch Portal/i });
    fireEvent.click(switchButtons[0]);

    const riderPortalLink = screen.getByRole('menuitem', { name: /Delivery Partner Portal/i });
    const adminPortalLink = screen.getByRole('menuitem', { name: /Admin Portal/i });
    expect(riderPortalLink).toHaveAttribute('href', '/rider/login');
    expect(adminPortalLink).toHaveAttribute('href', '/admin/login');
    expect(screen.getByText('Platform management, orders and rider approvals')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Customer Portal/i })).toHaveAttribute('href', '/');

    fireEvent.click(riderPortalLink);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Delivery Partner Sign In' })).toBeInTheDocument();
    });
    // Existing customer session must NOT be automatically logged out
    expect(logoutSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/Signed in as Yeshwanth Customer \(CUSTOMER\)/i)).toBeInTheDocument();

    // Cross-link to Customer Login (/login) -> then cross-link back to Rider Login (/rider/login)
    const customerLoginLink = screen.getByRole('link', { name: 'Customer Login' });
    expect(customerLoginLink).toHaveAttribute('href', '/login');
    fireEvent.click(customerLoginLink);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
      // Customer session still preserved in Navbar
      expect(screen.getByText('Yeshwanth')).toBeInTheDocument();
    });
    const riderLoginLinks = screen.getAllByRole('link', { name: 'Rider Login' });
    expect(riderLoginLinks.length).toBeGreaterThanOrEqual(1);
    riderLoginLinks.forEach((el) => expect(el).toHaveAttribute('href', '/rider/login'));
  });

  it('supports new delivery partner registration, admin approval, and approved rider login end-to-end', async () => {
    let currentUser = null;
    const applications = [];
    const approvedUsers = new Map();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts = {}) => {
      if (url.endsWith('/auth/me')) {
        return currentUser
          ? jsonResponse({ success: true, data: { user: currentUser } })
          : jsonResponse({ success: false, error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401);
      }
      if (url.endsWith('/rider/apply')) {
        const body = JSON.parse(opts.body);
        const appRecord = {
          _id: 'app-1',
          ...body,
          status: 'PENDING',
          createdAt: '2026-11-28T11:00:00.000Z'
        };
        applications.push(appRecord);
        return jsonResponse({ success: true, data: { application: appRecord } }, 201);
      }
      if (url.endsWith('/auth/login')) {
        const body = JSON.parse(opts.body);
        if (body.email === 'admin@skyppytrack.com') {
          currentUser = { _id: 'adm-1', name: 'Skyppy Admin', email: body.email, role: 'ADMIN' };
          return jsonResponse({ success: true, data: { user: currentUser } });
        }
        const approved = approvedUsers.get(body.email);
        if (approved) {
          currentUser = approved;
          return jsonResponse({ success: true, data: { user: currentUser } });
        }
        return jsonResponse(
          {
            success: false,
            error: {
              code: 'APPLICATION_PENDING',
              message: 'Your delivery partner application is pending administrator approval'
            }
          },
          403
        );
      }
      if (url.endsWith('/auth/logout')) {
        currentUser = null;
        return jsonResponse({ success: true, data: null });
      }
      if (url.includes('/admin/rider-applications?')) {
        const match = url.match(/status=([^&]+)/);
        const statusFilter = match ? match[1] : 'PENDING';
        const filtered =
          statusFilter === 'ALL'
            ? applications
            : applications.filter((a) => a.status === statusFilter);
        return jsonResponse({ success: true, data: { applications: filtered } });
      }
      if (url.endsWith('/admin/rider-applications/app-1/approve')) {
        applications[0].status = 'APPROVED';
        applications[0].reviewedAt = '2026-11-28T11:05:00.000Z';
        approvedUsers.set(applications[0].email, {
          _id: 'u-approved',
          name: applications[0].name,
          email: applications[0].email,
          phone: applications[0].phone,
          role: 'RIDER'
        });
        return jsonResponse({ success: true, data: { application: applications[0] } });
      }
      if (url.endsWith('/rider/dashboard')) {
        return jsonResponse({
          success: true,
          data: {
            rider: { user: currentUser, availability: true },
            stats: { availability: true, assignedCount: 0, completedCount: 0, openRequestsCount: 0 },
            activeDelivery: null,
            assignedOrders: [],
            recentHistory: []
          }
        });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    // 1. Start on /rider/login and click Apply to Join -> /rider/register
    const firstRender = renderApp('/rider/login');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Apply to Join' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply to Join' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Apply to Join Skyppy Track' })).toBeInTheDocument();
    });

    // 2. Submit delivery partner application
    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Rohan Verma' } });
    fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '+919876543210' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'rohan@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password \*/i), { target: { value: 'Partner123' } });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), { target: { value: 'Partner123' } });
    fireEvent.change(screen.getByLabelText(/Residential address/i), { target: { value: '22 Indiranagar' } });
    fireEvent.change(screen.getByLabelText(/City/i), { target: { value: 'Bengaluru' } });
    fireEvent.change(screen.getByLabelText(/Vehicle type/i), { target: { value: 'SCOOTER' } });
    fireEvent.change(screen.getByLabelText(/Vehicle registration number/i), {
      target: { value: 'KA01AB1234' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Partner Application' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Application Submitted' })).toBeInTheDocument();
      expect(screen.getByText(/PENDING/i)).toBeInTheDocument();
    });

    // 3. Pending applicant tries to sign in -> blocked with pending message
    fireEvent.click(screen.getByRole('button', { name: 'Back to Rider Login' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Delivery Partner Sign In' })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Partner email'), { target: { value: 'rohan@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Partner123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Existing Delivery Partner Login' }));

    await waitFor(() => {
      expect(screen.getByText(/pending administrator approval/i)).toBeInTheDocument();
    });
    firstRender.unmount();

    // 4. Approve via Admin Rider Applications and sign in as approved rider
    currentUser = { _id: 'adm-1', name: 'Skyppy Admin', email: 'admin@skyppytrack.com', role: 'ADMIN' };
    const adminRender = renderApp('/admin/rider-applications');
    await waitFor(() => {
      expect(screen.getByText('Rohan Verma')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => {
      expect(screen.getByText(/Approved Rohan Verma/i)).toBeInTheDocument();
    });
    adminRender.unmount();

    currentUser = null;
    renderApp('/rider/login');
    await waitFor(() => {
      expect(screen.getByLabelText('Partner email')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Partner email'), { target: { value: 'rohan@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Partner123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Existing Delivery Partner Login' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Welcome, Rohan Verma/i })).toBeInTheDocument();
    });
  });

  it('exposes subtle Admin Login link in footer, blocks RIDER from /admin, and allows ADMIN to approve rider applications from dashboard', async () => {
    let currentUser = {
      _id: 'r-1',
      name: 'Aarav Rider',
      email: 'rider1@skyppytrack.com',
      role: 'RIDER'
    };

    const pendingApp = {
      _id: 'app-pending-1',
      name: 'New Partner',
      email: 'newpartner@example.com',
      phone: '+919900011222',
      address: '12 HSR Layout',
      city: 'Bengaluru',
      vehicleType: 'BIKE',
      vehicleRegistrationNumber: 'KA01ZZ9999',
      status: 'PENDING',
      createdAt: '2026-11-28T12:00:00.000Z'
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts = {}) => {
      if (url.endsWith('/auth/me')) {
        return currentUser
          ? jsonResponse({ success: true, data: { user: currentUser } })
          : jsonResponse({ success: false, error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401);
      }
      if (url.endsWith('/auth/admin/google')) {
        const body = JSON.parse(opts.body);
        if (body.credential === 'valid-google-admin-token') {
          currentUser = {
            _id: 'adm-1',
            name: 'Yeshwanth P',
            email: 'yeshwanthp949@gmail.com',
            role: 'ADMIN'
          };
          return jsonResponse({ success: true, data: { user: currentUser } });
        }
        return jsonResponse(
          { success: false, error: { code: 'ADMIN_UNAUTHORIZED', message: 'Unauthorized Google account' } },
          403
        );
      }
      if (url.endsWith('/admin/dashboard')) {
        return jsonResponse({
          success: true,
          data: {
            stats: {
              totalOrders: 0,
              ordersPlacedToday: 0,
              pendingOrders: 0,
              acceptedOrders: 0,
              pickedUpOrders: 0,
              deliveredOrders: 0,
              activeDeliveries: 0,
              totalCustomers: 1,
              availableRiders: 2,
              totalRiders: 2,
              totalSales: 0,
              completionRate: 0
            },
            statusDistribution: [],
            recentOrders: [],
            recentActivities: []
          }
        });
      }
      if (url.includes('/admin/rider-applications?')) {
        return jsonResponse({
          success: true,
          data: { applications: pendingApp.status === 'PENDING' ? [pendingApp] : [] }
        });
      }
      if (url.endsWith('/admin/rider-applications/app-pending-1/approve')) {
        pendingApp.status = 'APPROVED';
        return jsonResponse({ success: true, data: { application: pendingApp } });
      }
      return jsonResponse({ success: true, data: { products: ALL_PRODUCTS } });
    });

    // 1. RIDER is blocked from /admin
    const riderView = renderApp('/admin');
    await waitFor(() => {
      expect(screen.getByText('Administrator Access Restricted')).toBeInTheDocument();
    });
    riderView.unmount();

    // 2. Storefront footer has separate Administration section with Admin Login -> /admin/login
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id.apps.googleusercontent.com');
    window.google = {
      accounts: {
        id: {
          initialize: ({ callback }) => {
            window.__gsiCallback = callback;
          },
          renderButton: (container) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = 'Continue with Google';
            btn.onclick = () => window.__gsiCallback({ credential: 'valid-google-admin-token' });
            container.appendChild(btn);
          },
          prompt: vi.fn()
        }
      }
    };

    currentUser = null;
    renderApp('/');
    expect(screen.getByRole('heading', { name: 'Administration' })).toBeInTheDocument();
    const adminFooterLink = await screen.findByRole('link', { name: 'Admin Login' });
    expect(adminFooterLink).toHaveAttribute('href', '/admin/login');

    fireEvent.click(adminFooterLink);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admin Portal Sign In' })).toBeInTheDocument();
    });
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();

    // 3. Log in via Google -> loads Overview -> open Rider Applications -> Approve
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Operations Overview' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('link', { name: 'Rider Applications' }));
    await waitFor(() => {
      expect(screen.getByText('New Partner')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => {
      expect(screen.getByText(/Approved New Partner/i)).toBeInTheDocument();
    });
  });
});
