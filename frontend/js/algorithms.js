document.addEventListener('DOMContentLoaded', () => {
  SPM.initLayout('algorithms');
  initMergeSortModule();
  initGreedyModule();
  initKnapsackModule();
  initBacktrackingModule();
});

/* =========================================================================
   1. DIVIDE AND CONQUER - MERGE SORT
   ========================================================================= */
let msRequests = [];

function initMergeSortModule() {
  loadSampleMergeSort();
  document.getElementById('ms-add-row-btn').addEventListener('click', () => {
    const n = msRequests.length + 1;
    msRequests.push({
      request_id: `REQ-${100 + n}`,
      vehicle_id: `KA01XY${1000 + n}`,
      vehicle_type: 'Car',
      arrival_time: '09:00',
      expected_duration: 2
    });
    renderMergeSortTable();
  });
  document.getElementById('ms-load-sample-btn').addEventListener('click', loadSampleMergeSort);
  document.getElementById('ms-load-db-btn').addEventListener('click', async () => {
    try {
      const data = await SPM.apiFetch('/api/algorithms/sample-requests');
      msRequests = (data.requests || []).map((r) => ({
        request_id: `REQ-${r.request_id}`,
        vehicle_id: r.vehicle_label || `VEH-${r.request_id}`,
        vehicle_type: r.vehicle_type,
        arrival_time: r.arrival_time,
        expected_duration: r.expected_duration
      }));
      renderMergeSortTable();
      SPM.showToast('Loaded requests from MySQL parking_requests table.', 'success');
    } catch (err) {
      SPM.showToast(err.message, 'error');
    }
  });
  document.getElementById('ms-run-btn').addEventListener('click', executeMergeSort);
}

function loadSampleMergeSort() {
  msRequests = [
    { request_id: 'REQ-1', vehicle_id: 'KA01AB1234', vehicle_type: 'Car', arrival_time: '11:30', expected_duration: 2 },
    { request_id: 'REQ-2', vehicle_id: 'KA02CD5678', vehicle_type: 'Bike', arrival_time: '08:15', expected_duration: 1 },
    { request_id: 'REQ-3', vehicle_id: 'MH12EV9090', vehicle_type: 'Electric Vehicle', arrival_time: '10:05', expected_duration: 4 },
    { request_id: 'REQ-4', vehicle_id: 'DL04XY4321', vehicle_type: 'Car', arrival_time: '07:45', expected_duration: 3 },
    { request_id: 'REQ-5', vehicle_id: 'TN09MN7788', vehicle_type: 'Bike', arrival_time: '09:20', expected_duration: 2 }
  ];
  renderMergeSortTable();
}

function renderMergeSortTable() {
  const tbody = document.getElementById('ms-input-body');
  tbody.innerHTML = msRequests.map((r, i) => `
    <tr>
      <td><input class="form-control" style="padding:6px 8px;" value="${SPM.escapeHtml(r.request_id)}" data-ms="request_id" data-idx="${i}" /></td>
      <td><input class="form-control" style="padding:6px 8px;" value="${SPM.escapeHtml(r.vehicle_id)}" data-ms="vehicle_id" data-idx="${i}" /></td>
      <td>
        <select class="form-control" style="padding:6px 8px;" data-ms="vehicle_type" data-idx="${i}">
          <option ${r.vehicle_type === 'Car' ? 'selected' : ''}>Car</option>
          <option ${r.vehicle_type === 'Bike' ? 'selected' : ''}>Bike</option>
          <option ${r.vehicle_type === 'Electric Vehicle' ? 'selected' : ''}>Electric Vehicle</option>
        </select>
      </td>
      <td><input class="form-control" style="padding:6px 8px;" value="${SPM.escapeHtml(r.arrival_time)}" placeholder="HH:MM" data-ms="arrival_time" data-idx="${i}" /></td>
      <td><input type="number" min="1" class="form-control" style="padding:6px 8px;width:90px;" value="${r.expected_duration}" data-ms="expected_duration" data-idx="${i}" /></td>
      <td><button type="button" class="btn btn-secondary btn-sm ms-del" data-idx="${i}">Remove</button></td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-ms]').forEach((el) => {
    el.addEventListener('change', (e) => {
      const idx = Number(e.target.getAttribute('data-idx'));
      const field = e.target.getAttribute('data-ms');
      msRequests[idx][field] = field === 'expected_duration' ? Number(e.target.value) : e.target.value;
    });
  });

  tbody.querySelectorAll('.ms-del').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-idx'));
      msRequests.splice(idx, 1);
      renderMergeSortTable();
    });
  });
}

async function executeMergeSort() {
  const out = document.getElementById('ms-output');
  out.innerHTML = '<div class="empty-state">Executing C++ Merge Sort...</div>';
  try {
    const res = await SPM.apiFetch('/api/algorithms/merge-sort', {
      method: 'POST',
      body: JSON.stringify({ requests: msRequests })
    });

    out.innerHTML = `
      <div class="metric-strip">
        <div class="metric-box"><div class="metric-box-label">Requests Processed</div><div class="metric-box-value">${res.requests_processed}</div></div>
        <div class="metric-box"><div class="metric-box-label">Execution Time</div><div class="metric-box-value">${res.execution_time_ms} ms</div></div>
        <div class="metric-box"><div class="metric-box-label">Comparisons / Merges</div><div class="metric-box-value">${res.comparisons} / ${res.merge_operations}</div></div>
        <div class="metric-box"><div class="metric-box-label">Time / Space</div><div class="metric-box-value" style="font-size:15px;">${res.time_complexity} | ${res.space_complexity}</div></div>
      </div>
      <div class="grid-2" style="margin-bottom:0;">
        <div>
          <h3 class="form-label" style="margin-bottom:8px;">Original Unsorted Requests</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Req ID</th><th>Vehicle</th><th>Type</th><th>Arrival</th></tr></thead>
              <tbody>
                ${res.original_requests.map((r) => `
                  <tr>
                    <td>${SPM.escapeHtml(r.request_id)}</td>
                    <td>${SPM.escapeHtml(r.vehicle_id)}</td>
                    <td>${SPM.escapeHtml(r.vehicle_type)}</td>
                    <td><strong>${SPM.escapeHtml(r.arrival_time)}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <h3 class="form-label" style="margin-bottom:8px;">Sorted Requests (By Arrival Time)</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Order</th><th>Req ID</th><th>Vehicle</th><th>Arrival</th></tr></thead>
              <tbody>
                ${res.sorted_requests.map((r, idx) => `
                  <tr style="background:#f0fdf4;">
                    <td><span class="badge badge-available">#${idx + 1}</span></td>
                    <td>${SPM.escapeHtml(r.request_id)}</td>
                    <td>${SPM.escapeHtml(r.vehicle_id)} (${SPM.escapeHtml(r.vehicle_type)})</td>
                    <td><strong>${SPM.escapeHtml(r.arrival_time)}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    out.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  }
}

/* =========================================================================
   2. GREEDY ALGORITHM - NEAREST AVAILABLE SLOT ALLOCATION
   ========================================================================= */
let greedySlots = [];

function initGreedyModule() {
  document.getElementById('gr-slot-source').addEventListener('change', loadGreedySlots);
  document.getElementById('gr-refresh-slots-btn').addEventListener('click', loadGreedySlots);
  document.getElementById('gr-run-btn').addEventListener('click', executeGreedy);
  loadGreedySlots();
}

async function loadGreedySlots() {
  const source = document.getElementById('gr-slot-source').value;
  if (source === 'example') {
    greedySlots = [
      { slot_id: 'P1', slot_type: 'Car', distance_from_entrance: 5, status: 'Occupied', is_reserved: false },
      { slot_id: 'P2', slot_type: 'Car', distance_from_entrance: 10, status: 'Available', is_reserved: false },
      { slot_id: 'P3', slot_type: 'Car', distance_from_entrance: 15, status: 'Available', is_reserved: false },
      { slot_id: 'P4', slot_type: 'Car', distance_from_entrance: 20, status: 'Available', is_reserved: false },
      { slot_id: 'B1', slot_type: 'Bike', distance_from_entrance: 6, status: 'Available', is_reserved: false },
      { slot_id: 'E1', slot_type: 'Electric Vehicle', distance_from_entrance: 12, status: 'Reserved', is_reserved: true },
      { slot_id: 'E2', slot_type: 'Electric Vehicle', distance_from_entrance: 18, status: 'Available', is_reserved: false }
    ];
    renderGreedySlotsPreview();
    return;
  }

  try {
    const data = await SPM.apiFetch('/api/parking-slots');
    greedySlots = data.slots || [];
    renderGreedySlotsPreview();
  } catch (err) {
    SPM.showToast(err.message, 'error');
  }
}

function renderGreedySlotsPreview(selectedSlotId = null) {
  const el = document.getElementById('gr-slots-preview');
  el.innerHTML = greedySlots.map((s) => {
    const cls = `status-${s.status.toLowerCase()}`;
    const highlight = selectedSlotId && s.slot_id === selectedSlotId ? 'selected-highlight' : '';
    return `
      <div class="slot-tile ${cls} ${highlight}">
        <div class="slot-tile-top">
          <span class="slot-id">${SPM.escapeHtml(s.slot_id)}</span>
          ${selectedSlotId === s.slot_id ? '<span class="badge badge-blue">Selected</span>' : SPM.statusBadge(s.status)}
        </div>
        <div class="slot-meta">
          <span>Type: ${SPM.escapeHtml(s.slot_type)}</span>
          <span>Distance: <strong>${s.distance_from_entrance}m</strong></span>
        </div>
      </div>
    `;
  }).join('');
}

async function executeGreedy() {
  const out = document.getElementById('gr-output');
  const vehicleType = document.getElementById('gr-vehicle-type').value;
  const source = document.getElementById('gr-slot-source').value;

  out.innerHTML = '<div class="empty-state">Executing C++ Greedy Allocation...</div>';
  try {
    const res = await SPM.apiFetch('/api/algorithms/greedy', {
      method: 'POST',
      body: JSON.stringify({
        vehicle_type: vehicleType,
        use_live_slots: source === 'live',
        slots: source === 'live' ? undefined : greedySlots
      })
    });

    const chosenId = res.selected_slot ? res.selected_slot.slot_id : null;
    renderGreedySlotsPreview(chosenId);

    out.innerHTML = `
      <div class="metric-strip">
        <div class="metric-box"><div class="metric-box-label">Selected Slot</div><div class="metric-box-value" style="color:var(--primary);">${chosenId ? SPM.escapeHtml(chosenId) : 'None'}</div></div>
        <div class="metric-box"><div class="metric-box-label">Slots Scanned</div><div class="metric-box-value">${res.total_slots_scanned}</div></div>
        <div class="metric-box"><div class="metric-box-label">Compatible Available</div><div class="metric-box-value">${res.compatible_available_slots}</div></div>
        <div class="metric-box"><div class="metric-box-label">Execution Time</div><div class="metric-box-value">${res.execution_time_ms} ms</div></div>
      </div>
      <div class="alert ${res.success ? 'alert-success' : 'alert-error'}">
        <strong>Why this slot was selected:</strong> ${SPM.escapeHtml(res.reason)}
      </div>
      <div class="table-wrap" style="max-height:240px;overflow:auto;">
        <table>
          <thead><tr><th>Slot ID</th><th>Type</th><th>Distance</th><th>Status</th><th>Greedy Evaluation</th></tr></thead>
          <tbody>
            ${(res.evaluated_slots || []).map((ev) => `
              <tr style="${ev.slot_id === chosenId ? 'background:#eff6ff;font-weight:600;' : ''}">
                <td>${SPM.escapeHtml(ev.slot_id)}</td>
                <td>${SPM.escapeHtml(ev.slot_type)}</td>
                <td>${ev.distance_from_entrance}m</td>
                <td>${SPM.statusBadge(ev.status)}</td>
                <td>${SPM.escapeHtml(ev.verdict)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    out.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  }
}

/* =========================================================================
   3. DYNAMIC PROGRAMMING - 0/1 KNAPSACK
   ========================================================================= */
let ksRequests = [];

function initKnapsackModule() {
  loadSampleKnapsack();
  document.getElementById('ks-add-row-btn').addEventListener('click', () => {
    const n = ksRequests.length + 1;
    ksRequests.push({
      request_id: `REQ-${n}`,
      vehicle_id: `KA01KN${100 + n}`,
      expected_duration: 2,
      required_capacity: 2,
      expected_revenue: 60
    });
    renderKnapsackTable();
  });
  document.getElementById('ks-load-sample-btn').addEventListener('click', loadSampleKnapsack);
  document.getElementById('ks-load-db-btn').addEventListener('click', async () => {
    try {
      const data = await SPM.apiFetch('/api/algorithms/sample-requests');
      ksRequests = (data.requests || []).map((r) => ({
        request_id: `REQ-${r.request_id}`,
        vehicle_id: r.vehicle_label || `VEH-${r.request_id}`,
        expected_duration: Number(r.expected_duration),
        required_capacity: Number(r.required_capacity || r.expected_duration),
        expected_revenue: Number(r.expected_revenue || 50)
      }));
      renderKnapsackTable();
      SPM.showToast('Loaded candidate requests from MySQL.', 'success');
    } catch (err) {
      SPM.showToast(err.message, 'error');
    }
  });
  document.getElementById('ks-run-btn').addEventListener('click', executeKnapsack);
}

function loadSampleKnapsack() {
  document.getElementById('ks-capacity').value = 8;
  ksRequests = [
    { request_id: 'REQ-1', vehicle_id: 'KA01AA1111', expected_duration: 3, required_capacity: 3, expected_revenue: 90 },
    { request_id: 'REQ-2', vehicle_id: 'KA02BB2222', expected_duration: 2, required_capacity: 2, expected_revenue: 50 },
    { request_id: 'REQ-3', vehicle_id: 'KA03EV3333', expected_duration: 4, required_capacity: 4, expected_revenue: 130 },
    { request_id: 'REQ-4', vehicle_id: 'MH04CC4444', expected_duration: 5, required_capacity: 5, expected_revenue: 150 },
    { request_id: 'REQ-5', vehicle_id: 'DL05DD5555', expected_duration: 1, required_capacity: 1, expected_revenue: 35 }
  ];
  renderKnapsackTable();
}

function renderKnapsackTable() {
  const tbody = document.getElementById('ks-input-body');
  tbody.innerHTML = ksRequests.map((r, i) => `
    <tr>
      <td><input class="form-control" style="padding:6px 8px;" value="${SPM.escapeHtml(r.request_id)}" data-ks="request_id" data-idx="${i}" /></td>
      <td><input class="form-control" style="padding:6px 8px;" value="${SPM.escapeHtml(r.vehicle_id)}" data-ks="vehicle_id" data-idx="${i}" /></td>
      <td><input type="number" min="1" class="form-control" style="padding:6px 8px;width:90px;" value="${r.expected_duration}" data-ks="expected_duration" data-idx="${i}" /></td>
      <td><input type="number" min="1" class="form-control" style="padding:6px 8px;width:90px;" value="${r.required_capacity}" data-ks="required_capacity" data-idx="${i}" /></td>
      <td><input type="number" min="0" step="5" class="form-control" style="padding:6px 8px;width:100px;" value="${r.expected_revenue}" data-ks="expected_revenue" data-idx="${i}" /></td>
      <td><button type="button" class="btn btn-secondary btn-sm ks-del" data-idx="${i}">Remove</button></td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-ks]').forEach((el) => {
    el.addEventListener('change', (e) => {
      const idx = Number(e.target.getAttribute('data-idx'));
      const field = e.target.getAttribute('data-ks');
      ksRequests[idx][field] = ['expected_duration', 'required_capacity', 'expected_revenue'].includes(field)
        ? Number(e.target.value)
        : e.target.value;
    });
  });

  tbody.querySelectorAll('.ks-del').forEach((btn) => {
    btn.addEventListener('click', () => {
      ksRequests.splice(Number(btn.getAttribute('data-idx')), 1);
      renderKnapsackTable();
    });
  });
}

async function executeKnapsack() {
  const out = document.getElementById('ks-output');
  const capacity = Number(document.getElementById('ks-capacity').value);
  out.innerHTML = '<div class="empty-state">Building DP Table in C++...</div>';

  try {
    const res = await SPM.apiFetch('/api/algorithms/knapsack', {
      method: 'POST',
      body: JSON.stringify({ capacity, requests: ksRequests })
    });

    const dp = res.dp_table || [];
    const cols = dp.length > 0 ? dp[0].length : 0;

    out.innerHTML = `
      <div class="metric-strip">
        <div class="metric-box"><div class="metric-box-label">Max Achievable Revenue</div><div class="metric-box-value" style="color:var(--status-available);">${SPM.formatCurrency(res.max_revenue)}</div></div>
        <div class="metric-box"><div class="metric-box-label">Capacity Used</div><div class="metric-box-value">${res.used_capacity} / ${res.capacity} slot-hrs</div></div>
        <div class="metric-box"><div class="metric-box-label">Selected Requests</div><div class="metric-box-value">${res.selected_requests.length} of ${res.num_requests}</div></div>
        <div class="metric-box"><div class="metric-box-label">Execution Time</div><div class="metric-box-value">${res.execution_time_ms} ms</div></div>
      </div>

      <div class="grid-2" style="margin-bottom:14px;">
        <div>
          <h3 class="form-label" style="margin-bottom:8px;">Optimal Selected Parking Requests</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Req ID</th><th>Vehicle</th><th>Capacity (slot-hrs)</th><th>Revenue</th></tr></thead>
              <tbody>
                ${res.selected_requests.length === 0
                  ? '<tr><td colspan="4" class="empty-state">No requests fit within capacity.</td></tr>'
                  : res.selected_requests.map((s) => `
                    <tr style="background:#f0fdf4;">
                      <td><strong>${SPM.escapeHtml(s.request_id)}</strong></td>
                      <td>${SPM.escapeHtml(s.vehicle_id)}</td>
                      <td>${s.required_capacity}</td>
                      <td><strong>${SPM.formatCurrency(s.expected_revenue)}</strong></td>
                    </tr>
                  `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <h3 class="form-label" style="margin-bottom:8px;">DP Recurrence &amp; Complexity</h3>
          <div class="card-white" style="margin-bottom:0;font-size:13px;">
            <p style="margin-bottom:8px;"><strong>Recurrence:</strong><br/><code>DP[i][w] = max(DP[i-1][w], rev[i] + DP[i-1][w - wt[i]])</code></p>
            <p style="margin-bottom:4px;"><strong>Time Complexity:</strong> ${res.time_complexity} (${res.num_requests} &times; ${res.capacity})</p>
            <p><strong>Space Complexity:</strong> ${res.space_complexity}</p>
          </div>
        </div>
      </div>

      <h3 class="form-label" style="margin-bottom:8px;">Constructed 0/1 Knapsack DP Table (Rows = Requests i, Columns = Capacity w)</h3>
      <div class="dp-table-wrap">
        <table class="dp-table">
          <thead>
            <tr>
              <th>i \\ w</th>
              ${Array.from({ length: cols }, (_, w) => `<th>${w}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${dp.map((row, i) => `
              <tr>
                <th>${i === 0 ? '0 (Base)' : `i=${i}`}</th>
                ${row.map((val, w) => {
                  const isFinal = i === dp.length - 1 && w === cols - 1;
                  return `<td class="${isFinal ? 'dp-cell-highlight' : ''}">${val}</td>`;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    out.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  }
}

/* =========================================================================
   4. BACKTRACKING - CONSTRAINT-BASED SLOT ASSIGNMENT
   ========================================================================= */
let btVehicles = [];
let btSlots = [];

function initBacktrackingModule() {
  loadValidBacktrackingPreset();
  document.getElementById('bt-add-veh-btn').addEventListener('click', () => {
    const n = btVehicles.length + 1;
    btVehicles.push({ vehicle_id: `V${n}`, vehicle_type: 'Car', max_distance: 0 });
    renderBtVehicles();
  });
  document.getElementById('bt-preset-valid-btn').addEventListener('click', loadValidBacktrackingPreset);
  document.getElementById('bt-preset-fail-btn').addEventListener('click', loadFailBacktrackingPreset);
  document.getElementById('bt-slot-source').addEventListener('change', loadBtSlots);
  document.getElementById('bt-run-btn').addEventListener('click', executeBacktracking);
}

function loadValidBacktrackingPreset() {
  document.getElementById('bt-slot-source').value = 'custom';
  btVehicles = [
    { vehicle_id: 'V1-CAR', vehicle_type: 'Car', max_distance: 25 },
    { vehicle_id: 'V2-CAR', vehicle_type: 'Car', max_distance: 35 },
    { vehicle_id: 'V3-BIKE', vehicle_type: 'Bike', max_distance: 0 },
    { vehicle_id: 'V4-EV', vehicle_type: 'Electric Vehicle', max_distance: 0 }
  ];
  btSlots = [
    { slot_id: 'C1', slot_type: 'Car', distance_from_entrance: 10, status: 'Reserved', is_reserved: true },
    { slot_id: 'C2', slot_type: 'Car', distance_from_entrance: 15, status: 'Available', is_reserved: false },
    { slot_id: 'C3', slot_type: 'Car', distance_from_entrance: 30, status: 'Available', is_reserved: false },
    { slot_id: 'B1', slot_type: 'Bike', distance_from_entrance: 8, status: 'Occupied', is_reserved: false },
    { slot_id: 'B2', slot_type: 'Bike', distance_from_entrance: 16, status: 'Available', is_reserved: false },
    { slot_id: 'E1', slot_type: 'Electric Vehicle', distance_from_entrance: 20, status: 'Available', is_reserved: false }
  ];
  renderBtVehicles();
  renderBtSlots();
}

function loadFailBacktrackingPreset() {
  document.getElementById('bt-slot-source').value = 'custom';
  btVehicles = [
    { vehicle_id: 'V1-EV', vehicle_type: 'Electric Vehicle', max_distance: 0 },
    { vehicle_id: 'V2-EV', vehicle_type: 'Electric Vehicle', max_distance: 0 },
    { vehicle_id: 'V3-CAR', vehicle_type: 'Car', max_distance: 0 }
  ];
  btSlots = [
    { slot_id: 'C1', slot_type: 'Car', distance_from_entrance: 10, status: 'Available', is_reserved: false },
    { slot_id: 'E1', slot_type: 'Electric Vehicle', distance_from_entrance: 15, status: 'Available', is_reserved: false },
    { slot_id: 'E2', slot_type: 'Electric Vehicle', distance_from_entrance: 20, status: 'Reserved', is_reserved: true }
  ];
  renderBtVehicles();
  renderBtSlots();
}

async function loadBtSlots() {
  const src = document.getElementById('bt-slot-source').value;
  if (src === 'custom') {
    btSlots = [
      { slot_id: 'C1', slot_type: 'Car', distance_from_entrance: 10, status: 'Reserved', is_reserved: true },
      { slot_id: 'C2', slot_type: 'Car', distance_from_entrance: 15, status: 'Available', is_reserved: false },
      { slot_id: 'C3', slot_type: 'Car', distance_from_entrance: 30, status: 'Available', is_reserved: false },
      { slot_id: 'B1', slot_type: 'Bike', distance_from_entrance: 8, status: 'Occupied', is_reserved: false },
      { slot_id: 'B2', slot_type: 'Bike', distance_from_entrance: 16, status: 'Available', is_reserved: false },
      { slot_id: 'E1', slot_type: 'Electric Vehicle', distance_from_entrance: 20, status: 'Available', is_reserved: false }
    ];
    renderBtSlots();
    return;
  }

  try {
    const data = await SPM.apiFetch('/api/parking-slots');
    btSlots = data.slots || [];
    renderBtSlots();
  } catch (err) {
    SPM.showToast(err.message, 'error');
  }
}

function renderBtVehicles() {
  const tbody = document.getElementById('bt-veh-body');
  tbody.innerHTML = btVehicles.map((v, i) => `
    <tr>
      <td><input class="form-control" style="padding:6px 8px;" value="${SPM.escapeHtml(v.vehicle_id)}" data-bt="vehicle_id" data-idx="${i}" /></td>
      <td>
        <select class="form-control" style="padding:6px 8px;" data-bt="vehicle_type" data-idx="${i}">
          <option ${v.vehicle_type === 'Car' ? 'selected' : ''}>Car</option>
          <option ${v.vehicle_type === 'Bike' ? 'selected' : ''}>Bike</option>
          <option ${v.vehicle_type === 'Electric Vehicle' ? 'selected' : ''}>Electric Vehicle</option>
        </select>
      </td>
      <td><input type="number" min="0" class="form-control" style="padding:6px 8px;width:95px;" value="${v.max_distance || 0}" data-bt="max_distance" data-idx="${i}" /></td>
      <td><button type="button" class="btn btn-secondary btn-sm bt-del" data-idx="${i}">Remove</button></td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-bt]').forEach((el) => {
    el.addEventListener('change', (e) => {
      const idx = Number(e.target.getAttribute('data-idx'));
      const field = e.target.getAttribute('data-bt');
      btVehicles[idx][field] = field === 'max_distance' ? Number(e.target.value) : e.target.value;
    });
  });

  tbody.querySelectorAll('.bt-del').forEach((btn) => {
    btn.addEventListener('click', () => {
      btVehicles.splice(Number(btn.getAttribute('data-idx')), 1);
      renderBtVehicles();
    });
  });
}

function renderBtSlots() {
  const tbody = document.getElementById('bt-slots-body');
  tbody.innerHTML = btSlots.map((s) => `
    <tr>
      <td><strong>${SPM.escapeHtml(s.slot_id)}</strong></td>
      <td>${SPM.escapeHtml(s.slot_type)}</td>
      <td>${s.distance_from_entrance}m</td>
      <td>${SPM.statusBadge(s.status)}</td>
    </tr>
  `).join('');
}

async function executeBacktracking() {
  const out = document.getElementById('bt-output');
  const src = document.getElementById('bt-slot-source').value;
  out.innerHTML = '<div class="empty-state">Executing C++ Constraint-Based Backtracking...</div>';

  try {
    const res = await SPM.apiFetch('/api/algorithms/backtracking', {
      method: 'POST',
      body: JSON.stringify({
        vehicles: btVehicles,
        use_live_slots: src === 'live',
        slots: src === 'live' ? undefined : btSlots
      })
    });

    const stepBadge = (action) => {
      if (action === 'ASSIGN' || action === 'SOLUTION') return `<span class="badge badge-available">${action}</span>`;
      if (action === 'CONFLICT' || action === 'DEAD_END') return `<span class="badge badge-occupied">${action}</span>`;
      if (action === 'BACKTRACK') return `<span class="badge badge-reserved">${action}</span>`;
      return `<span class="badge badge-neutral">${action}</span>`;
    };

    out.innerHTML = `
      <div class="metric-strip">
        <div class="metric-box"><div class="metric-box-label">Assignment Status</div><div class="metric-box-value" style="color:${res.success ? 'var(--status-available)' : 'var(--status-occupied)'};">${res.success ? 'Valid Found' : 'No Solution'}</div></div>
        <div class="metric-box"><div class="metric-box-label">Valid Combinations</div><div class="metric-box-value">${res.solutions_found}</div></div>
        <div class="metric-box"><div class="metric-box-label">Backtrack Steps / Nodes</div><div class="metric-box-value">${res.backtrack_steps} / ${res.nodes_visited}</div></div>
        <div class="metric-box"><div class="metric-box-label">Execution Time</div><div class="metric-box-value">${res.execution_time_ms} ms</div></div>
      </div>

      <div class="alert ${res.success ? 'alert-success' : 'alert-error'}">
        <strong>Result:</strong> ${SPM.escapeHtml(res.message)}
      </div>

      ${res.final_assignment && res.final_assignment.length > 0 ? `
        <h3 class="form-label" style="margin-bottom:8px;">Final Valid Slot Assignment</h3>
        <div class="table-wrap" style="margin-bottom:16px;">
          <table>
            <thead><tr><th>Vehicle ID</th><th>Vehicle Type</th><th>Assigned Slot</th><th>Slot Type</th><th>Distance</th></tr></thead>
            <tbody>
              ${res.final_assignment.map((a) => `
                <tr style="background:#f0fdf4;">
                  <td><strong>${SPM.escapeHtml(a.vehicle_id)}</strong></td>
                  <td>${SPM.escapeHtml(a.vehicle_type)}</td>
                  <td><span class="badge badge-blue">${SPM.escapeHtml(a.slot_id)}</span></td>
                  <td>${SPM.escapeHtml(a.slot_type)}</td>
                  <td>${a.distance_from_entrance}m</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      <div class="grid-2" style="margin-bottom:0;">
        <div>
          <h3 class="form-label" style="margin-bottom:8px;">Backtracking Search Trace (Recursive Steps)</h3>
          <div class="trace-list">
            ${(res.steps || []).map((st) => `
              <div class="trace-item">
                <span style="color:var(--text-muted);font-size:11px;min-width:28px;">#${st.step}</span>
                ${stepBadge(st.action)}
                <span style="color:var(--text-main);">${SPM.escapeHtml(st.detail)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div>
          <h3 class="form-label" style="margin-bottom:8px;">Discovered Valid Combinations (Up to 5)</h3>
          ${(res.valid_combinations || []).length === 0
            ? '<div class="card-white empty-state">0 valid combinations exist under the given constraints.</div>'
            : (res.valid_combinations || []).map((comb, cIdx) => `
              <div class="card-white" style="padding:12px 14px;margin-bottom:10px;">
                <div style="font-size:12px;font-weight:700;color:var(--primary);margin-bottom:6px;">Combination #${cIdx + 1}</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${comb.map((item) => `<span class="badge badge-neutral">${SPM.escapeHtml(item.vehicle_id)} &rarr; <strong>${SPM.escapeHtml(item.slot_id)}</strong> (${item.distance_from_entrance}m)</span>`).join('')}
                </div>
              </div>
            `).join('')}
        </div>
      </div>
    `;
  } catch (err) {
    out.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  }
}
