# Skyppy Track — System Design & Technical Assessment Write-Up

This document answers the two core architectural assessment questions for **Skyppy Track**, grounded in the actual codebase and clearly separating **what is currently implemented** from **what would be required at production scale**.

---

## Question A: Two riders try to accept the same order simultaneously. How does the system ensure only one rider gets the order?

### 1. Why Naive Read-Then-Write Fails
In a naive implementation, two handlers execute:
1. `const order = await Order.findById(orderId)` (both see `status: 'PLACED'` and `assignedRider: null`),
2. `order.assignedRider = riderId; order.status = 'ACCEPTED'; await order.save()`.

Both requests observe stale state concurrently, causing the second `.save()` to silently overwrite the first rider and leave two riders believing they hold the same delivery.

### 2. Current Implementation in Skyppy Track

Skyppy Track prevents dual claims at the **database level** using MongoDB's atomic single-document conditional update (`findOneAndUpdate`) rather than application-level in-memory locks:

- **Rider self-acceptance (`POST /api/rider/assignments/:id/accept` in `server/src/routes/rider.routes.js`):**
  1. Verifies the rider is authenticated (`role: 'RIDER'`), derives `rider._id` exclusively from `req.user._id` (never trusting client-submitted IDs), and rejects offline riders (`!rider.availability → 400 RIDER_UNAVAILABLE`).
  2. Executes a single atomic conditional update on `Order`:
     ```js
     const updatedOrder = await Order.findOneAndUpdate(
       {
         _id: req.params.id,
         status: 'PLACED',
         $or: [{ assignedRider: null }, { assignedRider: rider._id }]
       },
       {
         $set: {
           assignedRider: rider._id,
           status: 'ACCEPTED'
         }
       },
       { new: true }
     );
     ```
- **Admin assignment (`assignRiderAtomically` in `server/src/services/riderAssignment.service.js`):**
  Uses the same atomic pattern:
  ```js
  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      assignedRider: null,
      status: { $in: ['PLACED', 'ACCEPTED'] }
    },
    { $set: { assignedRider: rider._id } },
    { new: true }
  );
  ```

### 3. How MongoDB Enforces Mutual Exclusion
- MongoDB's WiredTiger storage engine acquires an exclusive **document-level write lock** per `_id` during `findOneAndUpdate`.
- If Rider A and Rider B issue concurrent accept requests for order `O`, WiredTiger serializes their evaluation on document `O`:
  - **First request (Winner):** Matches `{ _id: O, status: 'PLACED', assignedRider: null }`, atomically sets `assignedRider = riderA._id` and `status = 'ACCEPTED'`, returns the updated document, logs `OrderActivity`, updates `Rider.assignedOrders` via `$addToSet`, and broadcasts `order:statusUpdated` via Socket.IO.
  - **Second request (Loser):** Evaluates **after** the first write commits; because `status` is now `'ACCEPTED'` and `assignedRider` is `riderA._id`, the filter matches **zero documents** and `findOneAndUpdate` returns `null`.

### 4. Deterministic Conflict Response
When `updatedOrder` is `null`, the route performs a diagnostic lookup (`Order.findById(...).select('status assignedRider')`) to return the exact error:
- **`409 ASSIGNMENT_CONFLICT`**: Another rider already claimed the order (`existing.assignedRider && String(existing.assignedRider) !== String(rider._id)`).
- **`409 ALREADY_ACCEPTED`**: The same rider double-clicked accept (`existing.status === 'ACCEPTED'`).
- **`404 ORDER_NOT_FOUND`** / **`400 INVALID_STATUS_TRANSITION`**: Order missing or no longer in `PLACED`.

### 5. Concurrency Verification Implemented
- `server/tests/rider.test.js` executes `Promise.all([rider1Agent.post('/api/rider/assignments/:id/accept'), rider2Agent.post('/api/rider/assignments/:id/accept')])` and asserts status codes strictly equal `[200, 409]`, followed by verifying `403 FORBIDDEN` if the losing rider tries to fetch or mark pickup on that order.
- `server/tests/admin.test.js` tests concurrent duplicate admin assignments returning `[200, 409]` (`RIDER_ALREADY_ASSIGNED`).
- Live Phase 7 QA against MongoDB Atlas executed simultaneous `fetch` accept calls for `rider1` and `rider2`, returning `[200, 409]`.

---

## Question B: 10,000 riders send location updates every 5 seconds. What breaks first, and how would you fix it?

### 1. Traffic & Operation Math
- **Baseline ingestion rate:**
  $$\frac{10,000\text{ riders}}{5\text{ s}} = 2,000\text{ location updates/second sustained}$$
- **Realistic burst rate:** Client clocks, reconnect storms, and cellular batch flushes easily cause `2×–4×` spikes (**`4,000–8,000 req/s`**).

### 2. What Currently Happens per Update (`POST /api/rider/location`)
In the **current implementation**, every incoming location HTTP request performs:
1. Express JSON parsing + CORS + `helmet` + JWT verification + `User.findById` (`authenticate` middleware).
2. `Rider.findOne({ user }).populate('user')` (`resolveRiderProfile`).
3. `Order.findById(...)` + `RiderLocation.findOne(...).sort({ timestamp: -1 })` (for out-of-order/throttle check).
4. Periodic `fetchDrivingRoute` HTTP call to external OSRM (`router.project-osrm.org`) when moved `>60m` & `>=5s`.
5. `RiderLocation.create(...)` (append breadcrumb write) + `Rider.findByIdAndUpdate(...)` (write latest coords) + `Order.findByIdAndUpdate(...)` (when ETA updated).
6. Socket.IO emits **both** `tracking:updated` and `rider:locationUpdated` to `order:<id>` AND **`admin` room**.

That equals **~6–8 sequential MongoDB operations per update** = **`12,000–16,000 DB ops/sec`** plus **`2,000 HTTP auth/parse cycles/sec`** and **`2,000–4,000 Socket.IO payloads/sec` sent to every connected Admin client**.

### 3. What Breaks First (Failure Order)
1. **External OSRM Public API Rate Limits (Immediate):** Calling `router.project-osrm.org` for thousands of active riders immediately triggers `429 Too Many Requests` / timeouts, making server-side route recalculation degrade if not self-hosted or heavily throttled.
2. **MongoDB Atlas Connection Pool & Write IOPS Saturation (First Internal Bottleneck):** Unbatched `RiderLocation.create` + `Rider.findByIdAndUpdate` + sequential pre-reads exhaust Mongoose's default pool (`maxPoolSize`) and saturate wiredTiger journal/index writes (`{ order: 1, timestamp: -1 }`, `{ rider: 1, timestamp: -1 }`), driving up API response latency (`>5s`), causing client retries and cascading queue collapse.
3. **Single Node.js Event Loop & Admin Room Fanout:** A single Node process running Express + Mongoose hydration + JSON serialization + Socket.IO hits `100%` CPU on one core. Worse, pushing `2,000` raw `tracking:updated` events/sec into the global `'admin'` Socket.IO room freezes every Admin browser tab trying to update React state & Leaflet DOM markers 2,000 times per second.
4. **Stateful In-Memory Maps (`trackingEngine.service.js` & `navigation.service.js`):** Currently `activeSessions` and route caches live inside process memory; horizontal scaling breaks Socket.IO room affinity and shares no session state across instances.

---

### 4. Current Implementation vs. Proposed Production-Scale Architecture

| Dimension | Current Implementation (Single-Node Assessment Scope) | Proposed Production-Scale Fix (10,000+ Riders) |
| --- | --- | --- |
| **Ingest Transport** | HTTP `POST /api/rider/location` + `User`/`Rider` DB reads per ping | Persistent authenticated WebSocket / gRPC / MQTT gateway using stateless JWT claims (`riderId` in signed token/Redis cache) with zero per-ping `User` DB queries |
| **Client Throttling** | Fixed 1.5s / 5m client threshold | Adaptive throttling: send only when displacement `> 15–25m`, heading change `> 15°`, or heartbeat `>= 10s` (cuts stationary/slow traffic volume by ~50–70%) |
| **Write Path & Batching** | Immediate `RiderLocation.create` + `Rider.findByIdAndUpdate` per request | **Redis / Kafka write-behind buffer**: write latest rider position to **Redis `GEOADD` / Hash** immediately (`O(1)`, sub-ms), and flush to MongoDB in **micro-batches (`bulkWrite` with `ordered: false`) every 1–2s**, sampling historical breadcrumbs (e.g., every 15–30s) |
| **Horizontal Scaling & Socket.IO** | Single Node instance with local `activeSessions` `Map` | Stateless Node/Socket.IO pods behind L7 load balancer (`least_conn`, sticky WS handshake) synced via **`@socket.io/redis-adapter`** (Redis Pub/Sub) |
| **Admin Broadcast Fanout** | Emits every single rider tick immediately to global `'admin'` room | Separate **Admin viewport / throttled snapshot channel**: emit aggregated viewport diffs every `1–2s` or filter by bounding box (`lat/lng` grid / geohash), never pushing 2,000 DOM updates/s to Admin |
| **Geospatial Indexing & Retention** | Scalar `lat`/`lng` fields (`{ availability: 1 }`), indefinite `RiderLocation` retention | Store GeoJSON `[lng, lat]` with MongoDB **`2dsphere` index** for nearest-rider dispatch (`$nearSphere`); enforce **TTL index** (`expireAfterSeconds: 604800` for 7 days) on hot `RiderLocation` + archive older traces to S3/Parquet |
| **Routing / ETA Engine** | In-memory 30s quantized cache -> public OSRM | Dedicated **self-hosted OSRM cluster** behind internal cache (`Redis` route cache by `(origin_geohash_7, dest_geohash_7)`), recalculating only on **off-route deviation `> 50m`** instead of distance alone |
| **Monitoring & Backpressure** | Console warnings & `/api/health` | Prometheus/OpenTelemetry metrics (`event_loop_lag`, `mongo_pool_wait`, `redis_stream_lag`, `p99_ingest_ms`), HTTP `429` backpressure/circuit breakers, and separate K8s `/livez` vs `/readyz` probes |
