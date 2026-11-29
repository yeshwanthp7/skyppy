# Skyppy Track — Backend API Documentation (Phase 2)

Base URL: `http://localhost:5000/api`

All responses use a consistent JSON envelope:

- **Success:** `{ "success": true, "message": "...", "data": { ... } }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

Protected routes authenticate via an `HttpOnly` cookie (`skyppy_token`, set automatically on register/login with `credentials: 'include'`) or `Authorization: Bearer <jwt_token>`. Passwords and JWT tokens are never returned in JSON response bodies.

---

## Health

### `GET /api/health`
Public health check returning service, MongoDB (`skyppy_track`), and Socket.IO status.

---

## Authentication (`/api/auth`)

### `POST /api/auth/register`
Public customer registration (`role` is enforced as `CUSTOMER`; passing `ADMIN` or `RIDER` returns `403`). Sets `HttpOnly` cookie `skyppy_token`.
- **Body:** `{ name, email, password, phone }`
- **Response (`201`):** `{ user }` (`hashedPassword` and `token` are never returned in JSON).

### `POST /api/auth/login`
Authenticates any role (`CUSTOMER`, `ADMIN`, `RIDER`) using bcrypt password verification and sets `HttpOnly` cookie `skyppy_token`.
- **Body:** `{ email, password }`
- **Response (`200`):** `{ user }`

### `POST /api/auth/logout`
Clears the `skyppy_token` `HttpOnly` cookie.
- **Response (`200`):** `{ success: true, message: "Logged out successfully", data: null }`

### `POST /api/auth/admin/google`
Verifies a Google ID token (`{ credential }`) via `google-auth-library` against `GOOGLE_CLIENT_ID`, restricts access to the verified authorized admin email (`ADMIN_ALLOWED_EMAIL`, default `yeshwanthp949@gmail.com`), and issues an `HttpOnly` `ADMIN` session cookie (`skyppy_token`). Rejects unauthorized or unverified Google accounts with `403 ADMIN_UNAUTHORIZED`.
- **Body:** `{ credential }`
- **Response (`200`):** `{ user }`

### `GET /api/auth/me` *(Authenticated)*
Returns the current user's profile (plus `rider` record when `role === "RIDER"`).
- **Response (`200`):** `{ user, rider? }`

### `PATCH /api/auth/me/address` *(Authenticated)*
Saves the user's default delivery address and confirmed coordinates (`street`, `city`, `postalCode`, `instructions?`, `formattedAddress?`, `locationConfirmed?`, `coordinates?: { lat, lng }`).
- **Response (`200`):** `{ user, savedAddress }`

---

## Navigation, Geocoding & Road Routing (`/api/navigation`)

Backend proxy with TTL caching (15 min geocoding, 30s quantized routing) and explicit timeouts to respect OpenStreetMap Nominatim & OSRM usage policies. In high-volume production deployments, point `OSRM_BASE_URL` and `NOMINATIM_BASE_URL` to dedicated self-hosted or commercial instances.

### `GET /api/navigation/hub` *(Public)*
Returns the configured Skyppy Central pickup hub metadata (`{ hub: { name, address, lat, lng } }`).

### `POST /api/navigation/geocode` *(Authenticated)*
Geocodes `{ street?, city?, postalCode?, query? }` via Nominatim without synthetic fallbacks.
- **Response (`200`):** `{ found, unavailable, provider, location: { lat, lng, displayName } | null }`

### `POST /api/navigation/reverse` *(Authenticated)*
Reverse-geocodes `{ lat, lng }` via Nominatim for interactive map pin selection and device location lookup.

### `POST /api/navigation/route` *(Authenticated)*
Calculates a road-following driving route via OSRM for `{ origin: { lat, lng }, destination: { lat, lng } }`.
- **Response (`200`):** `{ route: { available: true, provider: "OSRM", distanceMeters, durationSeconds, geometry, steps, fetchedAt } }`
- **Response (`503`):** `ROUTING_UNAVAILABLE` when OSRM is unreachable or no road route exists (never falls back to fake straight-line ETA).

---

## Products (`/api/products`)

### `GET /api/products`
Public catalog listing.
- **Query Params:** `?category=FOOD|MEDICINE`, `?availability=true|false`, `?search=<text>`
- **Response (`200`):** `{ products }`

### `GET /api/products/:id`
Public product lookup by MongoDB ObjectId.
- **Response (`200`):** `{ product }`

### `POST /api/products` *(ADMIN)*
Creates a new food or medicine item.
- **Body:** `{ name, description, category, price, image?, availability? }`
- **Response (`201`):** `{ product }`

### `PATCH /api/products/:id` *(ADMIN)*
Updates allowed fields (`name`, `description`, `category`, `price`, `image`, `availability`).
- **Response (`200`):** `{ product }`

### `DELETE /api/products/:id` *(ADMIN)*
Deletes a product.
- **Response (`200`):** `{ deletedId }`

---

## Orders & Workflow (`/api/orders`)

Allowed workflow transitions: `PLACED -> ACCEPTED -> PICKED_UP -> DELIVERED`.

### `POST /api/orders` *(CUSTOMER)*
Places a new order. Server computes `totalAmount` from authoritative `Product` prices and blocks any administrative fields (`status`, `assignedRider`, `totalAmount`, `estimatedDeliveryTime`, `customer`) with `403`.
- **Body:** `{ items: [{ productId, quantity }], deliveryAddress: { street, city, postalCode, instructions?, coordinates?: { lat, lng } } }`
- **Response (`201`):** `{ order, activityHistory }`

### `GET /api/orders` *(Authenticated)*
Role-scoped order list:
- `CUSTOMER`: own orders
- `RIDER`: orders assigned to the rider
- `ADMIN`: all orders (supports `?status=PLACED|ACCEPTED|PICKED_UP|DELIVERED`)

### `GET /api/orders/:id` *(Authenticated)*
Returns `{ order, activityHistory, latestLocation }` (including immutable `pickupLocation`, saved `deliveryAddress.coordinates`, and latest telemetry `RiderLocation`) if authorized (`ADMIN`, order's `CUSTOMER`, or assigned `RIDER`).

### `PATCH /api/orders/:id/status` *(ADMIN | assigned RIDER)*
Transitions order status strictly according to `PLACED -> ACCEPTED -> PICKED_UP -> DELIVERED`, recording an `OrderActivity` entry. Invalid transitions return `400 INVALID_STATUS_TRANSITION`.
- **Body:** `{ status, description? }`
- **Response (`200`):** `{ order, activity }`

---

## Admin Operations (`/api/admin`) *(ADMIN role required)*

### `GET /api/admin/dashboard`
Returns aggregated KPIs (`totalOrders`, `ordersPlacedToday`, `pendingOrders`, `acceptedOrders`, `pickedUpOrders`, `deliveredOrders`, `activeDeliveries`, `totalCustomers`, `availableRiders`, `totalRiders`, `totalSales`, `completionRate`), `statusDistribution`, `recentOrders`, and `recentActivities`.

### `GET /api/admin/orders`
Paginated admin order search & filter (`?page=1&limit=10&status=PLACED|ACCEPTED|PICKED_UP|DELIVERED&search=<orderId|customer>&date=YYYY-MM-DD&sort=newest|oldest`).

### `GET /api/admin/orders/:id`
Returns `{ order, activityHistory, riderLocations }`.

### `POST /api/admin/orders/:id/assign-rider`
Atomically assigns an available rider (`{ riderId }`) to an unassigned eligible order (`PLACED` or `ACCEPTED`). Rejects unavailable riders (`400`) and concurrent/duplicate assignments (`409`). Records `OrderActivity` and broadcasts `order:riderAssigned` via Socket.IO.

### `GET /api/admin/riders`
Lists riders with optional `?search=<name|email|phone>` and `?availability=true|false`, including `activeDeliveriesCount` and `currentAssignment`.

### `GET /api/admin/riders/:id`
Returns `{ rider, assignedOrders, recentLocations }`.

### `GET /api/admin/activities`
Paginated `OrderActivity` log (`?page=1&limit=15&status=...&orderId=...`).

### `GET /api/admin/tracking`
Returns active orders (`PLACED`, `ACCEPTED`, `PICKED_UP`), full `riders` list (with `currentLocation`, `locationTelemetry`, and `lastLocationUpdate`), and `hub` coordinates for fleet live monitoring.

### `GET /api/admin/rider-applications`
Lists delivery partner applications (`?status=PENDING|APPROVED|REJECTED|ALL`).

### `GET /api/admin/rider-applications/:id`
Returns a single delivery partner application (`hashedPassword` is never exposed).

### `PATCH /api/admin/rider-applications/:id/approve`
Atomically transitions `PENDING -> APPROVED`, creates the active `User` (`role: RIDER`) + `Rider` profile, and rejects duplicate approvals (`409`).

### `PATCH /api/admin/rider-applications/:id/reject`
Atomically transitions `PENDING -> REJECTED` with optional `rejectionReason` and timestamp without creating a `User` or `Rider` account.

---

## Delivery Partner (`/api/rider`) *(RIDER role required unless noted)*

Rider identity is always derived from the authenticated `req.user._id`.

### `POST /api/rider/apply` *(Public)*
Submits a new delivery partner application (`name`, `email`, `phone`, `password`, `address`, `city`, `vehicleType`: `BICYCLE|BIKE|SCOOTER`, `vehicleRegistrationNumber` required for `BIKE`/`SCOOTER`). Stores `status: PENDING` in `RiderApplication`, hashes password with `bcrypt`, prevents duplicate applications/emails (`409`), and blocks `role` injection (`403`).

### `GET /api/rider/dashboard`
Returns `{ rider, stats, activeDelivery, assignedOrders, recentHistory }`.

### `GET /api/rider/assignments`
Returns `{ availability, assignedOrders, openRequests }`.

### `GET /api/rider/assignments/:id`
Returns `{ order, activityHistory, riderLocations }` for an assigned or open eligible order (`403` for unrelated orders).

### `PATCH /api/rider/availability`
Toggles `{ availability: boolean }` without cancelling existing active deliveries.

### `POST /api/rider/assignments/:id/accept`
Atomically claims an unassigned `PLACED` order or accepts an assigned `PLACED` order (`PLACED -> ACCEPTED`). Rejects offline riders (`400`), completed/invalid statuses (`400`), duplicate acceptances (`409`), and concurrent claims by other riders (`409`).

### `POST /api/rider/assignments/:id/reject`
Declines an assigned `PLACED` order (`assignedRider -> null`), logging `OrderActivity` and broadcasting `order:riderAssigned`.

### `POST /api/rider/assignments/:id/pickup`
Transitions an assigned `ACCEPTED` order to `PICKED_UP`, logging `OrderActivity` and broadcasting `order:statusUpdated`.

### `POST /api/rider/assignments/:id/deliver`
Transitions an assigned `PICKED_UP` order to `DELIVERED`, logging `OrderActivity` and broadcasting `order:statusUpdated`.

### `POST /api/rider/assignments/:id/simulation/start` & `.../simulation/stop` *(RIDER)*
Starts or stops the single authoritative server-driven OSRM road simulation for an active (`ACCEPTED` / `PICKED_UP`) order (`idempotent`: prevents duplicate simulation runs per order, advances every 2s, automatically switches leg on pickup, and stops cleanly on delivery confirmation). Returns `{ tracking }`.

### `POST /api/rider/location`
Validates `{ orderId, latitude, longitude, source?, accuracy?, heading?, speed?, recordedAt?, etaSeconds?, remainingDistanceMeters? }` (`-90..90`, `-180..180`), verifies rider ownership and active status (`ACCEPTED`/`PICKED_UP`), rejects delivered orders (`400`) and spoofed `riderId` (`403`), ignores out-of-order `recordedAt` timestamps (`ignored: true`), throttles rapid duplicate pings, persists `RiderLocation`, updates `Rider.currentLocation` + `locationTelemetry`, updates `Order.estimatedDeliveryTime` from OSRM progress, and broadcasts `rider:locationUpdated` to `admin` and `order:<orderId>` rooms.

*(Completing `POST /api/rider/assignments/:id/deliver` sets `trackingCompletedAt` and broadcasts `rider:trackingStopped` to `order:<orderId>`.)*

### `GET /api/rider/history`
Returns rider delivery history (`?status=DELIVERED|ALL&search=...`) with calculated `durationMinutes`.

### `GET /api/rider/profile` & `PATCH /api/rider/profile`
Reads profile + `completedCount`; `PATCH` allows updating only `{ name, phone }`.

---

## Simulated Demo Payments (`/api/payments`) *(Simulated — No Real Money Charged)*

All payment transactions are simulated for demonstration. Real card numbers, CVVs, expiry dates, and PINs are explicitly rejected (`400 PAYMENT_VALIDATION_ERROR`), and amounts are always computed and verified strictly against server-side `Order.totalAmount`.

### `POST /api/payments/demo` *(CUSTOMER)*
Processes a simulated payment (`method`: `UPI_DEMO` | `CARD_DEMO` | `COD`, `subMethod`: `GOOGLE_PAY` | `PHONEPE` | `PAYTM` | `DEBIT_CARD` | `CREDIT_CARD`, optional `outcome`: `SUCCESS` | `FAILED`, optional `idempotencyKey`).
- Rejects cross-customer access (`403`), client amount tampering (`400 AMOUNT_MISMATCH`), sensitive card data (`400`), and duplicate successful payments (`409 PAYMENT_ALREADY_COMPLETED`).
- `COD` remains `PENDING` until collected; `UPI_DEMO`/`CARD_DEMO` `FAILED` marks `Order.paymentStatus: 'FAILED'` and blocks rider acceptance (`400 PAYMENT_REQUIRED`); `SUCCESS` atomically marks `Order.paymentStatus: 'PAID'`, creates `Payment` with UUID `transactionId`, emits `payment:updated` and `order:created`, and unlocks rider dispatch.

### `GET /api/payments/:orderId` *(CUSTOMER owner, assigned/open-eligible RIDER, or ADMIN)*
Returns order payment summary (`paymentMethod`, `paymentStatus`, `paymentTransactionId`, `paidAt`, `isSimulated`) and payment attempt history (`payments`).

### `POST /api/payments/:orderId/collect-cod` *(Assigned RIDER or ADMIN)*
Marks a `COD` order's payment as collected (`PAID` / `SUCCESS`) and broadcasts `payment:updated`.

---

## Seed Accounts (`npm run seed` in `server/`)

Default password (`SEED_DEFAULT_PASSWORD` env var or `SkyppyDemo@123`):
- **Admin:** `admin@skyppytrack.com`
- **Riders:** `rider1@skyppytrack.com`, `rider2@skyppytrack.com`
- **Customer:** `customer@skyppytrack.com`
