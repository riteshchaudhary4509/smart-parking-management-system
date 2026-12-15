const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../server');
const { pool } = require('../db');

let server;
let baseUrl;

function request(method, path, body = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const data = body ? JSON.stringify(body) : null;
    const headers = { ...extraHeaders };
    if (data) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(data);
    }
    const req = http.request(
      url,
      {
        method,
        headers
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(raw);
          } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, body: json, text: raw });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.end();
});

test('1 & 5. Successful vehicle entry (Greedy nearest slot) + Exit & Charge Calculation', async () => {
  const reg = 'TS99TEST01';

  // Ensure clean state if previous run left residue
  await pool.query('DELETE FROM parking_transactions WHERE vehicle_id IN (SELECT vehicle_id FROM vehicles WHERE registration_number = ?)', [reg]);
  await pool.query('DELETE FROM vehicles WHERE registration_number = ?', [reg]);
  await pool.query("UPDATE parking_slots SET status = 'Available' WHERE slot_id = 'C2' AND is_reserved = FALSE");

  // Entry
  const entryRes = await request('POST', '/api/vehicles/entry', {
    registration_number: reg,
    vehicle_type: 'Car'
  });
  assert.equal(entryRes.status, 201);
  assert.equal(entryRes.body.success, true);
  // C1 is occupied (5m), so nearest available Car slot is C2 (10m)
  assert.equal(entryRes.body.vehicle.slot_id, 'C2');

  // Lookup active vehicle
  const lookupRes = await request('GET', `/api/vehicles/${reg}`);
  assert.equal(lookupRes.status, 200);
  assert.equal(lookupRes.body.vehicle.slot_id, 'C2');
  assert.equal(lookupRes.body.vehicle.billing.billable_hours, 1);
  assert.equal(lookupRes.body.vehicle.billing.amount, 30);

  // 2. Duplicate vehicle registration must fail with 409
  const dupRes = await request('POST', '/api/vehicles/entry', {
    registration_number: reg,
    vehicle_type: 'Car'
  });
  assert.equal(dupRes.status, 409);
  assert.equal(dupRes.body.success, false);

  // 5. Exit & Charge Calculation
  const exitRes = await request('POST', '/api/vehicles/exit', {
    registration_number: reg
  });
  assert.equal(exitRes.status, 200);
  assert.equal(exitRes.body.success, true);
  assert.equal(exitRes.body.receipt.slot_id, 'C2');
  assert.equal(exitRes.body.receipt.billable_hours, 1);
  assert.equal(exitRes.body.receipt.amount, 30);

  // Verify slot C2 is Available again
  const slotsRes = await request('GET', '/api/parking-slots');
  const c2 = slotsRes.body.slots.find((s) => s.slot_id === 'C2');
  assert.equal(c2.status, 'Available');

  // Clean up test transaction & vehicle so seed data stays pristine
  await pool.query('DELETE FROM parking_transactions WHERE transaction_id = ?', [exitRes.body.receipt.transaction_id]);
  await pool.query('DELETE FROM vehicles WHERE vehicle_id = ?', [exitRes.body.receipt.vehicle_id]);
});

test('3. No available parking slot returns 404', async () => {
  // Temporarily mark all Available Electric Vehicle slots Occupied inside test, then restore
  const [availEv] = await pool.query("SELECT slot_id FROM parking_slots WHERE slot_type = 'Electric Vehicle' AND status = 'Available'");
  const ids = availEv.map((r) => r.slot_id);
  if (ids.length > 0) {
    await pool.query(`UPDATE parking_slots SET status = 'Occupied' WHERE slot_id IN (${ids.map(() => '?').join(',')})`, ids);
  }
  try {
    const res = await request('POST', '/api/vehicles/entry', {
      registration_number: 'EV99FULL01',
      vehicle_type: 'Electric Vehicle'
    });
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  } finally {
    if (ids.length > 0) {
      await pool.query(`UPDATE parking_slots SET status = 'Available' WHERE slot_id IN (${ids.map(() => '?').join(',')})`, ids);
    }
  }
});

test('4 & 7. Greedy Nearest Slot Allocation (Prompt Example P1..P4 -> P2)', async () => {
  const res = await request('POST', '/api/algorithms/greedy', {
    vehicle_type: 'Car',
    slots: [
      { slot_id: 'P1', slot_type: 'Car', distance_from_entrance: 5, status: 'Occupied', is_reserved: false },
      { slot_id: 'P2', slot_type: 'Car', distance_from_entrance: 10, status: 'Available', is_reserved: false },
      { slot_id: 'P3', slot_type: 'Car', distance_from_entrance: 15, status: 'Available', is_reserved: false },
      { slot_id: 'P4', slot_type: 'Car', distance_from_entrance: 20, status: 'Available', is_reserved: false }
    ]
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.selected_slot.slot_id, 'P2');
  assert.equal(res.body.time_complexity, 'O(n)');
  assert.equal(res.body.space_complexity, 'O(1)');
});

test('6. Merge Sort with unsorted parking requests', async () => {
  const res = await request('POST', '/api/algorithms/merge-sort', {
    requests: [
      { request_id: 'R1', vehicle_id: 'V1', vehicle_type: 'Car', arrival_time: '12:30', expected_duration: 2 },
      { request_id: 'R2', vehicle_id: 'V2', vehicle_type: 'Bike', arrival_time: '07:45', expected_duration: 1 },
      { request_id: 'R3', vehicle_id: 'V3', vehicle_type: 'Electric Vehicle', arrival_time: '09:15', expected_duration: 3 }
    ]
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(
    res.body.sorted_requests.map((r) => r.request_id),
    ['R2', 'R3', 'R1']
  );
  assert.equal(res.body.time_complexity, 'O(n log n)');
});

test('8. 0/1 Knapsack with different parking capacities', async () => {
  const items = [
    { request_id: 'R1', vehicle_id: 'V1', expected_duration: 3, required_capacity: 3, expected_revenue: 90 },
    { request_id: 'R2', vehicle_id: 'V2', expected_duration: 2, required_capacity: 2, expected_revenue: 40 },
    { request_id: 'R3', vehicle_id: 'V3', expected_duration: 4, required_capacity: 4, expected_revenue: 110 }
  ];

  const cap5 = await request('POST', '/api/algorithms/knapsack', { capacity: 5, requests: items });
  assert.equal(cap5.status, 200);
  assert.equal(cap5.body.max_revenue, 130);
  assert.equal(cap5.body.dp_table.length, 4);
  assert.equal(cap5.body.dp_table[0].length, 6);

  const cap6 = await request('POST', '/api/algorithms/knapsack', { capacity: 6, requests: items });
  assert.equal(cap6.status, 200);
  assert.equal(cap6.body.max_revenue, 150);
});

test('9. Backtracking with valid multi-vehicle slot assignments', async () => {
  const res = await request('POST', '/api/algorithms/backtracking', {
    vehicles: [
      { vehicle_id: 'V1', vehicle_type: 'Car', max_distance: 25 },
      { vehicle_id: 'V2', vehicle_type: 'Bike', max_distance: 0 },
      { vehicle_id: 'V3', vehicle_type: 'Electric Vehicle', max_distance: 0 }
    ],
    slots: [
      { slot_id: 'C1', slot_type: 'Car', distance_from_entrance: 10, status: 'Reserved', is_reserved: true },
      { slot_id: 'C2', slot_type: 'Car', distance_from_entrance: 20, status: 'Available', is_reserved: false },
      { slot_id: 'B1', slot_type: 'Bike', distance_from_entrance: 12, status: 'Available', is_reserved: false },
      { slot_id: 'E1', slot_type: 'Electric Vehicle', distance_from_entrance: 18, status: 'Available', is_reserved: false }
    ]
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.final_assignment.length, 3);
  // C1 is Reserved so V1 must receive C2
  assert.equal(res.body.final_assignment[0].slot_id, 'C2');
});

test('10. Backtracking when no valid assignment exists', async () => {
  const res = await request('POST', '/api/algorithms/backtracking', {
    vehicles: [
      { vehicle_id: 'V1', vehicle_type: 'Electric Vehicle' },
      { vehicle_id: 'V2', vehicle_type: 'Electric Vehicle' }
    ],
    slots: [
      { slot_id: 'E1', slot_type: 'Electric Vehicle', distance_from_entrance: 10, status: 'Available', is_reserved: false },
      { slot_id: 'E2', slot_type: 'Electric Vehicle', distance_from_entrance: 20, status: 'Reserved', is_reserved: true }
    ]
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, false);
  assert.equal(res.body.final_assignment.length, 0);
  assert.ok(res.body.backtrack_steps > 0);
});

test('11. Database connection failure handling returns 503 JSON', async () => {
  // Temporarily stub pool.getConnection to simulate MySQL failure
  const originalGetConn = pool.getConnection.bind(pool);
  pool.getConnection = async () => {
    const err = new Error('connect ECONNREFUSED 127.0.0.1:3306');
    err.code = 'ECONNREFUSED';
    throw err;
  };
  try {
    const health = await request('GET', '/api/health');
    assert.equal(health.status, 503);
    assert.equal(health.body.success, false);
    assert.equal(health.body.connected, false);
  } finally {
    pool.getConnection = originalGetConn;
  }
});

test('12. Invalid vehicle information returns 400 validation errors', async () => {
  const badReg = await request('POST', '/api/vehicles/entry', {
    registration_number: 'A',
    vehicle_type: 'Car'
  });
  assert.equal(badReg.status, 400);

  const badType = await request('POST', '/api/vehicles/entry', {
    registration_number: 'KA01AB9999',
    vehicle_type: 'Truck'
  });
  assert.equal(badType.status, 400);
});

test('Dashboard, History, Revenue, Settings APIs and Frontend HTML pages return 200', async () => {
  const endpoints = ['/api/health', '/api/dashboard', '/api/parking-slots', '/api/parking-history', '/api/revenue', '/api/settings'];
  for (const ep of endpoints) {
    const res = await request('GET', ep);
    assert.equal(res.status, 200, `Expected 200 for ${ep}`);
    assert.equal(res.body.success, true);
  }

  const pages = ['/index.html', '/slots.html', '/entry.html', '/exit.html', '/algorithms.html', '/history.html', '/reports.html', '/settings.html'];
  for (const p of pages) {
    const res = await request('GET', p);
    assert.equal(res.status, 200, `Expected 200 for ${p}`);
    assert.ok(res.text.includes('Smart Parking'), `Page ${p} should include title`);
  }
});

test('13. CORS allows Vercel, Railway, localhost origins, handles OPTIONS preflight, and blocks untrusted origins', async () => {
  const allowedOrigins = [
    'https://smart-parking-management-system-tau-neon.vercel.app',
    'https://smart-parking-management-system-sqard.vercel.app',
    'https://smart-parking-management-system-git-main-sqard.vercel.app',
    'https://smart-parking-backend-production-6bc79656.up.railway.app',
    'http://localhost:3000'
  ];

  for (const origin of allowedOrigins) {
    const preflight = await request('OPTIONS', '/api/algorithms/backtracking', null, {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Content-Type, Authorization'
    });
    assert.equal(preflight.status, 204, `Preflight failed for ${origin}`);
    assert.equal(preflight.headers['access-control-allow-origin'], origin);

    const postRes = await request(
      'POST',
      '/api/algorithms/merge-sort',
      {
        requests: [{ request_id: 'R1', vehicle_id: 'V1', vehicle_type: 'Car', arrival_time: '09:00', expected_duration: 1 }]
      },
      { Origin: origin }
    );
    assert.equal(postRes.status, 200, `POST failed for ${origin}`);
    assert.equal(postRes.headers['access-control-allow-origin'], origin);
  }

  const blocked = await request('GET', '/api/health', null, {
    Origin: 'https://untrusted-origin.example.com'
  });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.success, false);
  assert.equal(blocked.body.code, 'CORS_NOT_ALLOWED');
});
