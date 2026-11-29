# Skyppy Track — 2-Minute Live Demo Script

**Target Duration:** ~2 minutes (`0:00 – 2:00`)  
**Recommended Setup:** Open 3 browser windows side by side (Customer, Rider, Admin) + terminal showing Docker Compose.

---

## Pre-Demo Checklist
1. Ensure MongoDB Atlas IP whitelist is active and `npm run seed` has been run.
2. Start services:
   - **Local dev:** `cd server && npm run dev` (`:5000`) and `cd client && npm run dev` (`:5173`), OR
   - **Docker Compose:** `docker compose up --build -d` (access via `http://localhost:8080`).
3. Ensure test accounts are ready (`customer@skyppytrack.com`, `rider1@skyppytrack.com` / `SkyppyDemo@123`, Google admin `yeshwanthp949@gmail.com`).

---

## Timed Demonstration Flow

### `0:00 – 0:30` | Customer Places Order with Map Pin & Demo Payment
1. Open **`http://localhost:5173/`** (or `http://localhost:8080/`), highlight Food & Pharmacy catalog, click **Log in** (`/login`) as `customer@skyppytrack.com`.
2. Add items to cart -> go to **`/checkout`**.
3. Enter delivery street (`MG Road`), city (`Bengaluru`), postal code (`560001`), click **Find Address on Map** (Nominatim geocodes pin) -> select **UPI Demo → Google Pay (Demo)** (note `"DEMO PAYMENT — NO REAL MONEY WILL BE CHARGED"` banner) -> click **Place Order & Pay (Demo)** -> click **Simulate Payment Success**.
4. View payment transaction receipt on `/orders/success/<orderId>`, then click **Track Order** -> lands on **`/orders/<orderId>`** (`PLACED`, `Paid (Demo)`, live Socket.IO badge green).

### `0:30 – 0:55` | Rider Accepts Order & Starts Navigation
1. In Window 2, open **Switch Portal → Delivery Partner Portal** (`/rider/login`) and sign in as `rider1@skyppytrack.com`.
2. Show online availability toggle on **`/rider`**, open **Requests** (`/rider/assignments`), and click **1. Accept Assignment**.
3. Open active delivery (**`/rider/assignments/<orderId>`**): point out Pickup route (`Rider → Pickup Hub`), then click **2. Confirm Pickup** -> route automatically targets Customer destination.

### `0:55 – 1:25` | Continuous Motorcycle Live Tracking (All 3 Portals)
1. Click **Start Route Simulation (Demo)** **once** on the Rider page (note the explicit `DEMO / SIMULATED` banner alongside **Share Device GPS** real hardware `watchPosition` button).
2. Show Window 2 (Rider), Window 1 (Customer `/orders/<orderId>`), and Window 3 (Admin **`/admin/login`** Google Sign-In → **`/admin/orders/<orderId>`** or **`/admin/tracking`**) simultaneously:
   - Custom Skyppy motorcycle-with-rider SVG rotates cleanly and glides along the exact same OSRM road polyline without clicking refresh on Customer or Admin.
   - Traveled dashed trail vs remaining road route, remaining distance, OSRM ETA, and progress `%` stay synchronized across all three portals.

### `1:25 – 1:45` | Admin Operations & Delivery Completion
1. Briefly open **`/admin/rider-applications`** to show Pending/Approved partner onboarding history and **`/admin`** dashboard KPIs.
2. Back on Rider portal, click **3. Complete Delivery** -> show status shifts to `DELIVERED`, simulation/GPS sharing stops immediately across all portals, and final timestamp is preserved.

### `1:45 – 2:00` | Docker Compose Runtime Verification
1. Switch to terminal and run:
   ```bash
   docker compose ps
   ```
   Show `skyppy-track-backend` (`:5000`) and `skyppy-track-frontend` (`:8080`, Nginx SPA + `/api` + `/socket.io` WebSocket proxy) both reporting **`healthy`**, and refresh `http://localhost:8080/orders/<orderId>` to prove SPA routing works under Nginx.
