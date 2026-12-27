<div align="center">

<h1>Skyppy Track</h1>
<p><strong>Real-Time Food &amp; Pharmacy Delivery Platform with Synchronized Multi-Portal Tracking, Atomic Concurrency Dispatch, OSRM Navigation &amp; Simulated Payments</strong></p>

<p>
  <img src="https://img.shields.io/badge/React-19.3-173F35?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Node.js-20_LTS-3F8068?style=for-the-badge&logo=node.js&logoColor=white" alt="Node 20 LTS" />
  <img src="https://img.shields.io/badge/Express-4.21-173F35?style=for-the-badge&logo=express&logoColor=white" alt="Express 4" />
  <img src="https://img.shields.io/badge/MongoDB_Atlas-Mongoose_8-3F8068?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB Atlas" />
  <img src="https://img.shields.io/badge/Socket.IO-4.8-173F35?style=for-the-badge&logo=socket.io&logoColor=white" alt="Socket.IO 4" />
  <img src="https://img.shields.io/badge/Docker-Compose-3F8068?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Compose" />
</p>

<p>
  <img src="https://img.shields.io/badge/Backend_Tests-46_Passed_(9_Files)-2E7D32?style=flat-square" alt="Backend Tests: 46 Passed" />
  <img src="https://img.shields.io/badge/Frontend_Tests-14_Passed_(3_Files)-2E7D32?style=flat-square" alt="Frontend Tests: 14 Passed" />
  <img src="https://img.shields.io/badge/Oxlint-0_Errors-2E7D32?style=flat-square" alt="Oxlint: 0 Errors" />
  <img src="https://img.shields.io/badge/Vite_Build-Passing-2E7D32?style=flat-square" alt="Vite Build: Passing" />
</p>

<p>
  <a href="https://github.com/yeshwanthp7/skyppy">Repository</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#production-deployment">Render Blueprint</a> ·
  <a href="server/API_DOCS.md">API Reference</a> ·
  <a href="ASSESSMENT_WRITEUP.md">System Design Write-Up</a>  
</p>



</div>

> **Live Deployment Status:** Production deployment configuration (`render.yaml`, cross-origin cookie support, Nginx SPA proxy) is prepared and Docker-verified locally; live Render production URLs will be added here once Render services are launched.

---

## Table of Contents

1. [Overview](#overview)
2. [Key Features](#key-features)
3. [User Workflows](#user-workflows)
4. [Architecture](#architecture)
5. [Technology Stack](#technology-stack)
6. [Screenshots](#screenshots)
7. [Real-Time Tracking](#real-time-tracking)
8. [Order State Machine](#order-state-machine)
9. [Demo Payment System](#demo-payment-system)
10. [Data Models](#data-models)
11. [API Documentation](#api-documentation)
12. [Docker Setup](#docker-setup)
13. [Local Development](#local-development)
14. [Production Deployment](#production-deployment)
15. [Environment Variables](#environment-variables)
16. [Testing](#testing)
17. [Security Practices](#security-practices)
18. [Known Limitations](#known-limitations)
19. [AI Tools Disclosure](#ai-tools-disclosure)
20. [Author](#author)

---

## Overview

Last-mile food and pharmacy delivery systems lose user reliability when concurrent riders double-claim open orders, client devices forge prices or payment states, or tracking screens animate straight lines over disconnected data. **Skyppy Track** solves these challenges with:

- **Atomic Concurrency Control:** Conditional single-document MongoDB `findOneAndUpdate` guards ensure concurrent rider acceptances resolve deterministically (`200` winner, `409 ASSIGNMENT_CONFLICT` loser).
- **Authoritative Real-Time Tracking:** One shared backend tracking engine (`trackingEngine.service.js`) drives OSRM road-route tracking, ETA calculation, and Leaflet motorcycle telemetry across Customer, Rider, and Admin rooms simultaneously via Socket.IO.
- **Role-Based Portals & Auth:** Separate Customer (`CUSTOMER`), Delivery Partner (`RIDER`), and Google-authenticated Operations Admin (`ADMIN`) experiences backed by `HttpOnly` JWT cookies.
- **Safe Simulated Checkout:** Built-in UPI Demo, Card Demo, and Cash on Delivery simulator that enforces server-side order totals, idempotency, payment-gated dispatch, and never touches real card data or payment gateways.

---

## Key Features

- **Customer Portal (`/`, `/products`, `/cart`, `/checkout`, `/orders/:id`):**
  - Browse food and pharmacy products with live search, category filters, and stock guards.
  - Interactive Leaflet address picker (`AddressLocationPicker`) using Nominatim forward/reverse geocoding and draggable map pins.
  - Simulated demo payment checkout (`UPI Demo`, `Card Demo`, `COD`) with failure simulation, retry flows, transaction receipts, and real-time order tracking.
- **Delivery Partner Portal (`/rider`):**
  - Mobile-friendly bottom tab navigation, online/offline availability switch, open/assigned request feed, and partner self-registration (`/rider/register`) requiring admin approval.
  - Sequential delivery workflow (`Accept → Confirm Pickup → Complete Delivery`) plus COD cash collection confirmation.
  - Dual tracking modes: real browser hardware GPS (`navigator.geolocation.watchPosition`) or one-click OSRM road-route simulation (`DEMO / SIMULATED`), turn-by-turn next manoeuvres, and automatic stop on delivery.
- **Admin Operations Console (`/admin`):**
  - Google Identity Services exclusive sign-in (`/admin/login`) restricted to an allowlisted verified Google email (`yeshwanthp949@gmail.com`).
  - Live operations KPIs (order volume, completion rate, `Successful Demo Payments`, `Pending COD Payments`, `Failed Demo Payments`).
  - Atomic rider assignment, order search/filter/pagination, multi-rider live map (`/admin/tracking`), product catalog CRUD, delivery partner approval workflow (`/admin/rider-applications`), and activity logs.

---

## User Workflows

| Role | Entry Route | End-to-End Flow |
| --- | --- | --- |
| **Customer** | `/login` or `/register` | Browse food & medicine → Add to Cart → Set delivery pin at `/checkout` → Choose `UPI Demo`, `Card Demo`, or `COD` → Complete simulated payment → Track live rider on `/orders/:id` |
| **Delivery Partner** | `/rider/login` or `/rider/register` | Submit application (`/rider/register`) → Wait for Admin approval → Toggle online availability → Claim open `PLACED` dispatch (`[200, 409]` safe) → Confirm pickup → Stream real GPS or Demo OSRM route → Complete delivery & collect COD if applicable |
| **Operations Admin** | `/admin/login` | Sign in with authorized Google account → Monitor KPI & Demo Payment totals → Approve pending Riders → Manage products & assign riders atomically → Monitor live routes on `/admin/tracking` & `/admin/orders/:id` |

---

## Architecture

```mermaid
flowchart TB
    subgraph Client["React 19 + Vite 8 SPA (client/)"]
        Cust["Customer Storefront & Live Tracking"]
        Rider["Delivery Partner Dispatch & GPS Navigation"]
        Admin["Operations Admin Dashboard & Fleet Map"]
    end

    subgraph Proxy["Proxy / Edge Layer"]
        Edge["Vite Dev Proxy (:5173) / Nginx (:8080) / Render Static & Web"]
    end

    subgraph Server["Node.js + Express + Socket.IO API (server/)"]
        API["REST Controllers (auth, products, orders, payments, rider, admin, navigation)"]
        Engine["Authoritative Tracking Engine (trackingEngine.service.js)"]
        Nav["Navigation Service (Nominatim & OSRM Cache)"]
        Sockets["Authenticated Socket.IO Rooms ('admin', 'order:<id>')"]
    end

    subgraph External["Persistence & External Services"]
        DB[("MongoDB Atlas (skyppy_track)")]
        OSRM["OSRM Road Routing & Nominatim Geocoding"]
        Google["Google OAuth2 ID Token Verification"]
    end

    Cust -->|"HTTPS Fetch + credentials: include & WebSocket"| Edge
    Rider -->|"HTTPS Fetch + credentials: include & WebSocket"| Edge
    Admin -->|"HTTPS Fetch + Google ID Token & WebSocket"| Edge
    Edge -->|"/api/* & /socket.io/*"| API
    Edge --> Sockets
    API --> Engine
    API --> Nav
    Engine --> Sockets
    API --> DB
    Nav --> OSRM
    API --> Google
```

<details>
<summary><strong>Repository Directory Structure</strong></summary>

```text
skyppy_track/
├── client/                     # React + Vite frontend
│   ├── src/
│   │   ├── components/         # admin, rider, tracking, payments, common, layout, ui
│   │   ├── context/            # AuthContext (HttpOnly cookie session), CartContext
│   │   ├── hooks/              # useAsyncFetch, useRoadRoute
│   │   ├── lib/                # Fetch wrapper (credentials: 'include')
│   │   ├── pages/              # Customer pages, pages/admin/*, pages/rider/*
│   │   ├── services/           # auth, product, order, payment, admin, rider, navigation, socket
│   │   └── utils/              # formatters, GPS progress/bearing, custom motorcycle SVG icon
│   ├── Dockerfile              # Multi-stage Vite build -> Nginx Alpine
│   ├── nginx.conf              # SPA fallback + /api + /socket.io WebSocket proxy
│   └── .env.example
├── server/                     # Express + Mongoose + Socket.IO backend
│   ├── src/
│   │   ├── config/             # env, MongoDB Atlas connection, pickup hub defaults
│   │   ├── middleware/         # JWT auth, RBAC roles, validate, requireDb, errorHandler
│   │   ├── models/             # User, Product, Order, Payment, Rider, RiderApplication, OrderActivity, RiderLocation
│   │   ├── routes/             # health, auth, products, orders, payments, admin, rider, navigation
│   │   ├── seed/               # Idempotent demo seeder
│   │   └── services/           # orderWorkflow, riderAssignment, navigation, trackingEngine, googleAuth
│   ├── tests/                  # 9 Vitest + Supertest integration test suites (46 tests)
│   ├── API_DOCS.md             # Endpoint & Socket.IO payload contracts
│   ├── Dockerfile              # Node 20 LTS non-root runtime + HEALTHCHECK
│   └── .env.example
├── docs/screenshots/           # Verified runtime screenshots captured via Playwright/Chrome
├── docker-compose.yml          # Local production-style Docker stack (:8080 + :5000)
├── render.yaml                 # Render Web Service + Static Site Blueprint
├── ASSESSMENT_WRITEUP.md       # Concurrency & 10,000-rider scaling design answers
├── DEMO_SCRIPT.md              # 2-minute live walkthrough guide
├── PROJECT_STATUS.md           # Milestones, QA audit & bug fixes
└── README.md
```

</details>

---

## Technology Stack

| Layer | Technologies | Purpose |
| --- | --- | --- |
| **Frontend** | React 19, React Router 7, Vite 8, Tailwind CSS 4, Lucide React | Responsive Customer, Rider & Admin SPAs in `#173F35` / `#F7F6F0` palette |
| **Maps & Live UI** | Leaflet 1.9, OpenStreetMap, Custom SVG Motorcycle Icon, Socket.IO Client 4.8 | Interactive route polylines, rotated bike markers, real-time room updates |
| **Backend** | Node.js 20 LTS, Express 4.21, Socket.IO 4.8, Helmet 8, CORS 2.8, Cookie-Parser | REST APIs, room-authorized WebSockets, proxy support, graceful shutdown |
| **Database & Auth** | MongoDB Atlas, Mongoose 8.9, `bcrypt`, `jsonwebtoken`, `google-auth-library` | Atomic document updates, `HttpOnly` JWT cookies, Google OAuth verification |
| **Geo / Routing** | OSRM (`router.project-osrm.org`), Nominatim (`nominatim.openstreetmap.org`) | Server-proxied driving geometry, turn instructions, ETA & address lookup |
| **QA & DevOps** | Vitest, Supertest, `mongodb-memory-server`, React Testing Library, `oxlint`, Docker, Nginx | 60 total automated tests, linting, multi-stage Docker images & Render Blueprint |

---

## Screenshots

All screenshots below were captured from live Docker Compose containers (`http://localhost:8080`) connected to MongoDB Atlas and OSRM.

### Customer Experience & Demo Payments

| Customer Storefront (`/`) | Food Catalogue (`/products?category=FOOD`) |
| --- | --- |
| ![Customer Storefront](docs/screenshots/customer-storefront.png) | ![Food Catalogue](docs/screenshots/food-catalogue.png) |
| **Medicine Catalogue (`/products?category=MEDICINE`)** | **Checkout, Map Pin & Demo Payment (`/checkout`)** |
| ![Medicine Catalogue](docs/screenshots/medicine-catalogue.png) | ![Cart and Checkout](docs/screenshots/cart-checkout.png) |
| **Demo Payment Success Receipt (`/orders/success/:id`)** | **Customer Live Motorcycle Tracking (`/orders/:id`)** |
| ![Demo Payment Success](docs/screenshots/demo-payment-success.png) | ![Customer Live Tracking](docs/screenshots/customer-live-tracking.png) |

<details>
<summary><strong>Rider, Admin &amp; Docker Runtime Screenshots (6 more)</strong></summary>

| Delivery Partner Dashboard (`/rider`) | Rider Turn-by-Turn Navigation (`/rider/assignments/:id`) |
| --- | --- |
| ![Rider Dashboard](docs/screenshots/rider-dashboard.png) | ![Rider Navigation](docs/screenshots/rider-navigation.png) |
| **Admin Operations & Payment KPIs (`/admin`)** | **Admin Order Details, Map & Payment Audit (`/admin/orders/:id`)** |
| ![Admin Dashboard](docs/screenshots/admin-dashboard.png) | ![Admin Order Details](docs/screenshots/admin-order-details.png) |
| **Google-Only Admin Sign-In (`/admin/login`)** | **Live Docker Nginx → Express Health Check (`/api/health`)** |
| ![Google Admin Login](docs/screenshots/google-admin-login.png) | ![Docker Health Response](docs/screenshots/docker-containers.png) |

</details>

---

## Real-Time Tracking

- **Unified Engine (`server/src/services/trackingEngine.service.js`):** Maintains authoritative state per order (`latitude`, `longitude`, `heading`, `speed`, `accuracy`, `routeGeometry`, `routeSteps`, `routeProgress`, `distanceRemainingMeters`, `etaSeconds`, `nextInstruction`, `trackingMode`, `timestamp`).
- **Authorized Socket.IO Rooms (`server/src/socket/index.js`):** Authenticates handshakes via the `HttpOnly` `skyppy_token` cookie and allows joining only:
  - `order:<orderId>`: owning customer, assigned rider (or open-request preview), or admin.
  - `admin`: administrators only.
- **Two Distinct Location Modes:**
  1. **Device GPS (`DEVICE_GPS`):** Uses browser `navigator.geolocation.watchPosition({ enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 })`, rejects out-of-order `recordedAt` timestamps, throttles rapid duplicates, surfaces explicit permission errors without faking coords, and stops automatically on delivery or logout.
  2. **Demo Route Simulation (`SIMULATED`):** Started via `POST /api/rider/assignments/:id/simulation/start`, computes the real OSRM road polyline, interpolates waypoints every ~40m, advances every 2s across Rider, Customer, and Admin sockets identically, automatically switches leg on pickup, and halts cleanly on delivery.
- **Visual Clarity:** Features a custom forest-green Skyppy motorcycle + rider SVG rotated by live GPS/route bearing, dashed traveled path vs. remaining OSRM polyline, honest `ETA unavailable` fallback when OSRM fails, and `Stale Update` warnings after 45s without fresh GPS pings.

---

## Order State Machine

```mermaid
stateDiagram-v2
    [*] --> PLACED: Customer places order (COD or UPI_DEMO / CARD_DEMO)
    PLACED --> PLACED: Unpaid online order blocked from Rider accept (400 PAYMENT_REQUIRED)
    PLACED --> ACCEPTED: Eligible (COD or Demo PAID) & Atomic Rider Claim [200 / 409]
    ACCEPTED --> PLACED: Rider declines before pickup
    ACCEPTED --> PICKED_UP: Assigned Rider or Admin confirms pickup
    PICKED_UP --> DELIVERED: Assigned Rider or Admin confirms delivery (GPS & Sim stop)
    DELIVERED --> [*]
```

Every status change is validated by `assertValidStatusTransition` ([orderWorkflow.service.js](server/src/services/orderWorkflow.service.js)), logged in `OrderActivity`, and broadcast to authorized Socket.IO rooms. Skipping stages, moving backward, or modifying a `DELIVERED` order is rejected (`400 INVALID_STATUS_TRANSITION`).

---

## Demo Payment System

> **Simulated Demonstration Only:** No Razorpay, Stripe, banking SDK, or real funds are used. UI and receipts explicitly display **`DEMO PAYMENT — NO REAL MONEY WILL BE CHARGED`**.

- **Three Supported Options:**
  - `UPI_DEMO`: Google Pay (Demo), PhonePe (Demo), or Paytm (Demo).
  - `CARD_DEMO`: Debit Card / Credit Card demo selector (**explicitly rejects** any raw `cardNumber`, `cvv`, `expiry`, or `pin` fields with `400 PAYMENT_VALIDATION_ERROR`).
  - `COD`: Starts in `PENDING` status and becomes eligible for rider dispatch immediately; assigned riders or admins can confirm cash collection via `POST /api/payments/:orderId/collect-cod`.
- **Integrity & Concurrency Safeguards:**
  - Server calculates and verifies amount strictly against persisted `Order.totalAmount` (`400 AMOUNT_MISMATCH` on tampering).
  - Supports `idempotencyKey` deduplication and atomic `Order.findOneAndUpdate({ paymentStatus: { $ne: 'PAID' } })` preventing concurrent double-charges (`409 PAYMENT_ALREADY_COMPLETED`).
  - Failed demo payments (`outcome: 'FAILED'`) persist failed `Payment` records, set `Order.paymentStatus: 'FAILED'`, block rider dispatch (`400 PAYMENT_REQUIRED`), and allow safe customer retry.

---

## Data Models

| Model | Collection (`skyppy_track`) | Key Fields & Purpose |
| --- | --- | --- |
| `User` | `users` | `name`, `email` (unique), `hashedPassword` (`select: false`), `role` (`CUSTOMER \| RIDER \| ADMIN`), `phone`, `savedAddress` |
| `Product` | `products` | `name`, `description`, `category` (`FOOD \| MEDICINE`), `price`, `image`, `availability` |
| `Order` | `orders` | `customer`, `items[]`, `deliveryAddress` (with `coordinates`), `pickupLocation`, `totalAmount`, `status`, `assignedRider`, `paymentMethod`, `paymentStatus`, `paymentTransactionId`, `paidAt`, `routeSummary`, `trackingCompletedAt` |
| `Payment` | `payments` | `order`, `customer`, `amount`, `method`, `providerLabel`, `status` (`PENDING \| SUCCESS \| FAILED \| REFUNDED`), unique UUID `transactionId`, partial-unique `idempotencyKey`, `isSimulated: true`, `collectedBy` |
| `Rider` | `riders` | `user`, `availability`, `currentLocation`, `locationTelemetry` (`accuracy`, `heading`, `speed`, `source`), `assignedOrders[]` |
| `RiderApplication` | `riderapplications` | Self-service onboarding (`PENDING \| APPROVED \| REJECTED`), `vehicleType`, `vehicleRegistrationNumber`, review timestamps |
| `OrderActivity` | `orderactivities` | Immutable timestamped audit trail (`previousStatus`, `newStatus`, `updatedBy`, `description`) |
| `RiderLocation` | `riderlocations` | Persisted GPS/simulated coordinates (`latitude`, `longitude`, `accuracy`, `heading`, `speed`, `recordedAt`, `source`) |

---

## API Documentation

Full request/response examples and Socket.IO room event specifications live in **[server/API_DOCS.md](server/API_DOCS.md)**.

<details>
<summary><strong>Endpoint Summary Table</strong></summary>

| Domain | Endpoints | Access |
| --- | --- | --- |
| **Health** | `GET /api/health` | Public |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/admin/google`, `GET /api/auth/me`, `PATCH /api/auth/me/address` | Public / Auth |
| **Products** | `GET /api/products`, `GET /api/products/:id`, `POST /api/products`, `PATCH /api/products/:id`, `DELETE /api/products/:id` | Public read / `ADMIN` write |
| **Orders** | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/status` | Role-scoped Auth |
| **Payments (Demo)** | `POST /api/payments/demo`, `GET /api/payments/:orderId`, `POST /api/payments/:orderId/collect-cod` | Owner `CUSTOMER` / `RIDER` / `ADMIN` |
| **Navigation** | `GET /api/navigation/hub`, `POST /api/navigation/geocode`, `POST /api/navigation/reverse`, `POST /api/navigation/route` | Public hub & Auth geo proxy |
| **Rider** | `POST /api/rider/apply` *(Public)*, `GET /api/rider/dashboard\|assignments\|assignments/:id\|history\|profile`, `PATCH /api/rider/availability\|profile`, `POST /api/rider/assignments/:id/accept\|reject\|pickup\|deliver\|simulation/start\|simulation/stop`, `POST /api/rider/location` | `RIDER` |
| **Admin** | `GET /api/admin/dashboard\|orders\|orders/:id\|riders\|riders/:id\|activities\|tracking\|rider-applications`, `POST /api/admin/orders/:id/assign-rider`, `PATCH /api/admin/rider-applications/:id/approve\|reject` | `ADMIN` |

</details>

---

## Docker Setup

Run the full production-style container stack (Nginx `:8080` → Express + Socket.IO `:5000` → MongoDB Atlas):

```bash
# 1. Create root .env from template (fill MongoDB Atlas URI, JWT_SECRET, GOOGLE_CLIENT_ID)
cp .env.example .env

# 2. Build and start containers cleanly
docker compose up --build -d

# 3. Verify container health and API status
docker compose ps
curl -s http://localhost:8080/api/health

# 4. Stop stack (MongoDB Atlas data persists)
docker compose down
```

- `client/nginx.conf` proxies `/api/*` and WebSocket `/socket.io/*` to `backend:5000` and provides React Router SPA `try_files` fallback so refreshes on `/admin/login`, `/rider/login`, or `/orders/:id` return `200 OK`.
- `VITE_*` variables are supplied as Docker build arguments (`docker-compose.yml`), while DB/JWT secrets exist only in the `backend` runtime environment.

---

## Local Development

```bash
# Terminal 1 — Backend API (:5000)
cd server
npm install
cp .env.example .env   # Fill MONGODB_URI, JWT_SECRET, GOOGLE_CLIENT_ID
npm run seed           # Idempotent demo products + Customer / Rider accounts
npm run dev

# Terminal 2 — Frontend Vite Dev Server (:5173, proxies /api & /socket.io -> :5000)
cd client
npm install
cp .env.example .env   # Set VITE_GOOGLE_CLIENT_ID
npm run dev
```

<details>
<summary><strong>Seeded Demo Accounts (`npm run seed`)</strong></summary>

Default password (`SEED_DEFAULT_PASSWORD` or `SkyppyDemo@123`):
- **Customer:** `customer@skyppytrack.com`
- **Delivery Partners:** `rider1@skyppytrack.com`, `rider2@skyppytrack.com`
- **Admin:** Sign in with Google at `/admin/login` (`yeshwanthp949@gmail.com`)

</details>

---

## Production Deployment

[`render.yaml`](render.yaml) defines both Render services ready for cross-origin production deployment:

1. **Deploy Backend (`Render Web Service`):**
   - **Runtime:** `Node` · **Root Directory:** `server` · **Build:** `npm ci --omit=dev` · **Start:** `npm start` · **Health Check:** `/api/health`
   - **Env Vars:** `NODE_ENV=production`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL=https://<frontend>.onrender.com`, `GOOGLE_CLIENT_ID`, `ADMIN_ALLOWED_EMAIL=yeshwanthp949@gmail.com`.
2. **Deploy Frontend (`Render Static Site`):**
   - **Root Directory:** `client` · **Build:** `npm ci && npm run build` · **Publish Directory:** `dist`
   - **Rewrite Rule:** `/*` → `/index.html` (`Rewrite`) so React Router refreshes succeed.
   - **Build Env Vars:** `VITE_API_BASE_URL=https://<backend>.onrender.com/api`, `VITE_SOCKET_URL=https://<backend>.onrender.com`, `VITE_GOOGLE_CLIENT_ID`.
3. **External Configuration:**
   - **MongoDB Atlas Network Access:** Whitelist the Render backend service's outbound IP addresses (never open `0.0.0.0/0` without explicit operational justification).
   - **Google Cloud OAuth:** Add `https://<frontend>.onrender.com` alongside `http://localhost:5173` and `http://localhost:8080` under **Authorized JavaScript origins**.

> **Why `COOKIE_SAME_SITE=none` on Render:** Both `https://<frontend>.onrender.com` and `https://<backend>.onrender.com` sit under `onrender.com`, which is on the browser Public Suffix List—making requests between them cross-site. Keeping `COOKIE_SAME_SITE=lax` locally/Docker and setting `COOKIE_SAME_SITE=none` with `COOKIE_SECURE=true` on Render ensures `HttpOnly` JWT cookies travel cleanly on cross-origin `fetch` and Socket.IO WebSocket handshakes.

---

## Environment Variables

*Never commit real credentials. Use `.env` locally (ignored via `.gitignore`) or platform secret managers.*

| Variable | Where Used | Example / Placeholder | Notes |
| --- | --- | --- | --- |
| `PORT` | Backend runtime | `5000` | Injected automatically by Render |
| `MONGODB_URI` | Backend runtime (Secret) | `mongodb+srv://<user>:<password>@<cluster>/?retryWrites=true&w=majority` | Connects to DB `skyppy_track` |
| `JWT_SECRET` | Backend runtime (Secret) | `replace-with-32-plus-char-random-secret` | Signs `skyppy_token` JWTs |
| `CLIENT_URL` | Backend runtime | `https://<frontend>.onrender.com` | CORS & Socket.IO origin allowlist (comma-separated) |
| `COOKIE_SECURE` | Backend runtime | `true` (HTTPS Render) / `false` (HTTP dev/Docker) | `Secure` cookie flag |
| `COOKIE_SAME_SITE` | Backend runtime | `none` (Cross-site HTTPS Render) / `lax` (local/Docker) | Paired with `COOKIE_SECURE=true` |
| `GOOGLE_CLIENT_ID` | Backend runtime | `your-google-client-id.apps.googleusercontent.com` | Verifies Admin Google ID tokens |
| `ADMIN_ALLOWED_EMAIL` | Backend runtime | `yeshwanthp949@gmail.com` | Single authorized Admin Google email |
| `VITE_API_BASE_URL` | Frontend build-time | `/api` (proxy) or `https://<backend>.onrender.com/api` | API client base path |
| `VITE_SOCKET_URL` | Frontend build-time | *(empty for same-origin)* or `https://<backend>.onrender.com` | Socket.IO server origin |
| `VITE_GOOGLE_CLIENT_ID` | Frontend build-time | `your-google-client-id.apps.googleusercontent.com` | Google Identity button client ID |

---

## Testing

```bash
# Backend integration & unit suites (9 files, 46 tests via Vitest + Supertest + mongodb-memory-server)
cd server
npm test

# Frontend component/flow tests, oxlint & production build (3 files, 14 tests)
cd client
npm test
npm run lint
npm run build
```

**Verified Test Coverage Highlights:**
- `server/tests/workflow.test.js` (`6` tests) — state transitions, stage skipping, backward lock, terminal lock.
- `server/tests/payment.test.js` (`10` tests) — UPI Demo, Card Demo (raw card rejection), failed attempts, COD pending/collection, cross-customer isolation, server total verification, concurrent double-pay/idempotency, retry, dispatch gating.
- `server/tests/rider.test.js` & `server/tests/admin.test.js` — dual-rider simultaneous accept `[200, 409]`, availability toggle, RBAC, Socket.IO room authorization.
- `server/tests/tracking.test.js` — Nominatim/OSRM behavior, coordinate bounds, telemetry deduplication, 3-portal tracking isolation.
- `client/src/App.test.jsx`, `Tracking.test.jsx`, `Payment.test.jsx` (`14` tests) — storefront, checkout, failed-to-success payment flow, GPS permission UI, Admin/Rider dashboards.

---

## Security Practices

- **No Tracked Secrets:** `.env`, `server/.env`, and `client/.env` are excluded in `.gitignore` and `.dockerignore`; secret history & workspace scans verified zero leaked DB credentials, JWT secrets, or OAuth client secrets.
- **`HttpOnly` Cookie Sessions & Role Guards:** JWTs are never exposed to `localStorage`; every route verifies authenticated DB user roles and resource ownership (`403 FORBIDDEN` on cross-user access).
- **Zero Client-Trusted Financials:** Order subtotals, totals, payment amounts, status transitions, and Google token verification execute exclusively on the Express backend.
- **No Real Payment Card Storage:** Sensitive card inputs (`cardNumber`, `cvv`, `expiry`, `pin`) are never collected by the UI and explicitly rejected (`400`) by `POST /api/payments/demo`.

---

## Known Limitations

- **In-Memory Demo Route Timers:** Active OSRM `SIMULATED` intervals live in an in-memory `Map` inside `trackingEngine.service.js`; backend restarts clear active intervals while preserving persisted `RiderLocation` records in MongoDB.
- **Public OSRM / Nominatim Rate Limits:** Default routing (`router.project-osrm.org`) and geocoding (`nominatim.openstreetmap.org`) endpoints enforce public rate limits; configure dedicated URLs via `OSRM_BASE_URL` and `NOMINATIM_BASE_URL` for heavy production load.
- **Interactive Google OAuth Popup:** Backend tests verify Google token signature parsing and rejection (`401`/`403`) cleanly via `google-auth-library`; full interactive Chrome Google popup sign-in requires clicking the Google prompt on the live deployed origin once whitelisted in Google Cloud Console.
- **Single-Instance Socket.IO:** Suitable for single-node Render/Docker instances; multi-instance horizontal scaling requires `@socket.io/redis-adapter` and Redis write-behind telemetry buffering (detailed in [ASSESSMENT_WRITEUP.md](ASSESSMENT_WRITEUP.md)).

---

## AI Tools Disclosure

ChatGPT and Antigravity were used for development assistance; implementation was reviewed and tested by the developer.

---

## Author

- **Author:** Yeshwanth P (`@yeshwanthp7`)
- **GitHub Repository:** [https://github.com/yeshwanthp7/skyppy](https://github.com/yeshwanthp7/skyppy)
