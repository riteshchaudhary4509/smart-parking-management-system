# Smart Parking Management System

**An Algorithm-Based Approach for Intelligent Parking Space Allocation and Optimization**

A full-stack college Design and Analysis of Algorithms (DAA) project featuring genuine C++17 implementations of **Divide and Conquer (Merge Sort)**, **Greedy Algorithm (Nearest Slot Allocation)**, **Dynamic Programming (0/1 Knapsack)**, and **Backtracking (Constraint-Based Slot Assignment)** integrated with a **Node.js + Express.js** backend, **MySQL** database, and a minimal white-and-blue web dashboard.

---

## Live Project Demo

The Smart Parking Management System frontend is deployed live using **Vercel**, connected to the Node.js + Express + C++17 backend and MySQL database on Railway:

- **Live Website:** [https://smart-parking-management-system-tau-neon.vercel.app/entry.html](https://smart-parking-management-system-tau-neon.vercel.app/entry.html)

---

## Project Structure

```text
smart-parking-management/
├── frontend/
│   ├── index.html          # Dashboard
│   ├── slots.html          # Parking Slots Visualization Grid
│   ├── entry.html          # Vehicle Entry (uses C++ Greedy)
│   ├── exit.html           # Vehicle Exit & Billing
│   ├── algorithms.html     # DAA Algorithm Lab (all 4 algorithms)
│   ├── history.html        # Parking History
│   ├── reports.html        # Revenue Reports & Analytics
│   ├── settings.html       # Configurable Tariff & Settings
│   ├── css/style.css
│   └── js/
│       ├── common.js
│       ├── dashboard.js
│       ├── parking.js
│       ├── entry.js
│       ├── exit.js
│       ├── algorithms.js
│       ├── history.js
│       ├── reports.js
│       └── settings.js
├── backend/
│   ├── server.js
│   ├── db.js
│   ├── package.json
│   ├── .env.example
│   ├── routes/apiRoutes.js
│   ├── controllers/
│   │   ├── parkingController.js
│   │   └── algorithmController.js
│   ├── services/cppRunner.js
│   └── tests/integration.test.js
├── cpp/
│   ├── common.h
│   ├── merge_sort.cpp
│   ├── greedy_allocation.cpp
│   ├── knapsack.cpp
│   ├── backtracking.cpp
│   └── bin/                # Compiled executables
├── database/
│   └── database.sql        # Schema + sample seed data
└── docs/
    ├── algorithms.md
    ├── complexity-analysis.md
    └── project-documentation.md
```

---

## Prerequisites

- **Node.js** (v18 or later) & **npm**
- **g++** (MinGW-w64 / MSYS2 on Windows, Xcode Command Line Tools on macOS, or GCC on Linux) with C++17 support
- **MySQL Server** (v8.0+ or v9.0+)

---

## Step-by-Step Setup & Execution Instructions

### Option A: Windows (VS Code / PowerShell / Command Prompt)

1. **Install Node.js dependencies:**
   ```powershell
   cd backend
   npm install
   cd ..
   ```

2. **Create and seed the MySQL database:**
   ```powershell
   mysql -u root -p < database\database.sql
   ```
   *(If your MySQL root user has no password, omit `-p`.)*

3. **Configure the database connection:**
   Copy `backend\.env.example` to `backend\.env` and edit your MySQL credentials if needed:
   ```env
   PORT=3000
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=smart_parking_db
   ```

4. **Compile all C++ DAA algorithms using `g++`:**
   ```powershell
   mkdir cpp\bin -Force
   g++ -std=c++17 -O2 cpp\merge_sort.cpp -o cpp\bin\merge_sort.exe
   g++ -std=c++17 -O2 cpp\greedy_allocation.cpp -o cpp\bin\greedy_allocation.exe
   g++ -std=c++17 -O2 cpp\knapsack.cpp -o cpp\bin\knapsack.exe
   g++ -std=c++17 -O2 cpp\backtracking.cpp -o cpp\bin\backtracking.exe
   ```

5. **Start the Express server:**
   ```powershell
   cd backend
   npm start
   ```

6. **Open in browser:**
   Navigate to `http://localhost:3000`

---

### Option B: macOS / Linux

1. **Install Node.js dependencies:**
   ```bash
   cd backend && npm install && cd ..
   ```

2. **Create and seed the MySQL database:**
   ```bash
   mysql -u root < database/database.sql
   ```

3. **Configure `backend/.env`** (already pre-populated from `backend/.env.example`).

4. **Compile all C++ DAA algorithms:**
   ```bash
   mkdir -p cpp/bin
   g++ -std=c++17 -O2 cpp/merge_sort.cpp -o cpp/bin/merge_sort
   g++ -std=c++17 -O2 cpp/greedy_allocation.cpp -o cpp/bin/greedy_allocation
   g++ -std=c++17 -O2 cpp/knapsack.cpp -o cpp/bin/knapsack
   g++ -std=c++17 -O2 cpp/backtracking.cpp -o cpp/bin/backtracking
   ```

5. **Start the Express server:**
   ```bash
   cd backend && npm start
   ```

6. **Open in browser:**
   Navigate to `http://localhost:3000`

---

## Running Automated Tests

```bash
cd backend
npm test
```

---

## Documentation References

- [Algorithm Explanations & Pseudocode](docs/algorithms.md)
- [Time & Space Complexity Analysis](docs/complexity-analysis.md)
- [API Docs, Test Cases & DAA Review Guide](docs/project-documentation.md)
