# Project Documentation — Smart Parking Management System

## 1. System Architecture
```text
Browser UI (HTML5 / CSS3 / Vanilla JS + SVG Charts)
        |
        | HTTP REST JSON (/api/*)
        v
Node.js + Express.js Server (backend/server.js)
   |                              |
   | mysql2/promise               | child_process.spawn (stdin/stdout JSON)
   v                              v
MySQL Database               Compiled C++17 Binaries (cpp/bin/)
(smart_parking_db)            - merge_sort
                              - greedy_allocation
                              - knapsack
                              - backtracking
```

---

## 2. REST API Documentation

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Verifies Express server and MySQL connectivity |
| `GET` | `/api/dashboard` | Summary metrics, occupancy breakdown, daily revenue, recent entries/exits |
| `GET` | `/api/parking-slots` | Lists all slots (supports `?status=` and `?type=` filters) |
| `PATCH` | `/api/parking-slots/:slotId/reserve` | Toggles reservation on Available/Reserved slots |
| `POST` | `/api/vehicles/entry` | Validates vehicle, prevents duplicates, runs C++ Greedy, allocates slot |
| `GET` | `/api/vehicles` | Lists currently parked vehicles |
| `GET` | `/api/vehicles/:registrationNumber` | Retrieves parked vehicle + live estimated bill |
| `POST` | `/api/vehicles/exit` | Completes exit, computes fee (min 1 hr), frees slot, logs transaction & revenue |
| `GET` | `/api/parking-history` | Searchable (`?search=`, `?status=`) parking log |
| `GET` | `/api/revenue` | Analytics: total revenue, occupancy %, daily stats, category stats, top slots |
| `GET` | `/api/settings` | Fetches facility name and hourly tariff settings |
| `PUT` | `/api/settings` | Updates tariff rates and minimum billing hours |
| `POST` | `/api/algorithms/merge-sort` | Executes `cpp/bin/merge_sort` |
| `POST` | `/api/algorithms/greedy` | Executes `cpp/bin/greedy_allocation` |
| `POST` | `/api/algorithms/knapsack` | Executes `cpp/bin/knapsack` |
| `POST` | `/api/algorithms/backtracking` | Executes `cpp/bin/backtracking` |

---

## 3. Test Cases & Expected Outputs

| # | Test Case | Expected Result |
|---|---|---|
| 1 | Successful vehicle entry (`TS99TEST01`, `Car`) | HTTP 201; C++ Greedy skips Occupied `C1` (5m) and allocates `C2` (10m); slot `C2` becomes `Occupied` |
| 2 | Duplicate vehicle registration (`TS99TEST01` while `Parked`) | HTTP 409; rejected by active check & `uq_active_vehicle` MySQL constraint |
| 3 | No available parking slot | HTTP 404; C++ Greedy returns `selected_slot: null` with reason |
| 4 | Nearest-slot prompt check (`P1:5m Occ`, `P2:10m Avail`, `P3:15m Avail`, `P4:20m Avail`) | C++ Greedy selects `P2` |
| 5 | Vehicle exit & charge calculation (`Car` parked < 1 hr) | Minimum 1 hr applied -> `₹30.00`; slot `C2` becomes `Available`; transaction & revenue inserted |
| 6 | Merge Sort with unsorted requests (`12:30`, `07:45`, `09:15`) | Sorted order: `07:45`, `09:15`, `12:30` |
| 7 | Greedy allocation across multiple available slots | Selects minimum-distance compatible unreserved slot |
| 8 | 0/1 Knapsack with capacities `W=5` and `W=6` | `W=5` -> `₹130`; `W=6` -> `₹150`; DP table `(n+1)x(W+1)` returned |
| 9 | Backtracking with valid multi-vehicle inputs | Respects `Reserved` & `Occupied` slots, returns valid assignment |
| 10 | Backtracking when no valid assignment exists | Returns `success: false`, `final_assignment: []`, and `DEAD_END`/`BACKTRACK` steps |
| 11 | Database connection failure | `/api/health` returns HTTP 503 with clean JSON error |
| 12 | Invalid vehicle info (`registration_number: "A"` or `vehicle_type: "Truck"`) | HTTP 400 validation error |

---

## 4. DAA Lab Viva / Review Demonstration Guide

1. **Show Real-Time Operations & Greedy Integration:**
   - Open `http://localhost:3000/slots.html` to show Green (Available), Red (Occupied), and Yellow (Reserved) slots with distances.
   - Go to **Vehicle Entry** (`entry.html`), enter `KA09DAA101` (`Car`), click **Allocate Parking**. Point out that C++ `greedy_allocation` scanned the live MySQL slots and picked the nearest available bay (`C2` at 10m), and show the evaluation table.
   - Try entering `KA09DAA101` again to demonstrate duplicate protection.
   - Go to **Vehicle Exit** (`exit.html`), select `KA09DAA101`, show the automatic billing calculation (minimum 1 hour at ₹30/hr), and click **Complete Vehicle Exit**.
2. **Demonstrate All Four C++ Algorithms in the DAA Algorithm Lab (`algorithms.html`):**
   - **Card 1 (Divide & Conquer - Merge Sort):** Click **Run Algorithm (C++ Merge Sort)** (or load requests from MySQL) to show unsorted vs sorted requests, comparisons, merge operations, and `O(n log n)` / `O(n)` metrics.
   - **Card 2 (Greedy - Nearest Slot):** Switch Slot Data Source to **Classic Example (`P1:5m Occ, P2:10m Avail...`)**, click **Run Algorithm**, and show `P2` highlighted with the explanation.
   - **Card 3 (Dynamic Programming - 0/1 Knapsack):** Adjust capacity `W` (e.g. `8` or `6`), click **Run Algorithm**, and show the full `(n+1) x (W+1)` DP table, optimal selected requests, and maximum revenue.
   - **Card 4 (Backtracking):** Click **Valid Multi-Vehicle Preset** and run to inspect `ASSIGN`, `CONFLICT`, `BACKTRACK`, and `SOLUTION` trace steps + multiple valid combinations. Then click **No-Solution Conflict Preset** and run to demonstrate dead-end detection and backtracking when constraints cannot be satisfied.
