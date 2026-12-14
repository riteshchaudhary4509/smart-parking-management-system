let allSlots = [];

document.addEventListener('DOMContentLoaded', () => {
  SPM.initLayout('entry');
  updateClock();
  setInterval(updateClock, 1000);

  document.getElementById('vehicle-type').addEventListener('change', refreshCompatibleSlots);
  document.getElementById('vehicle-entry-form').addEventListener('submit', handleEntrySubmit);
  document.getElementById('reset-entry-btn').addEventListener('click', () => {
    document.getElementById('entry-feedback').innerHTML = '';
  });

  loadAvailableSlots();
});

function updateClock() {
  const el = document.getElementById('entry-time-display');
  if (el) {
    el.value = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }
}

async function loadAvailableSlots() {
  try {
    const data = await SPM.apiFetch('/api/parking-slots');
    allSlots = data.slots || [];
    refreshCompatibleSlots();
  } catch (err) {
    SPM.showToast(err.message, 'error');
  }
}

function refreshCompatibleSlots() {
  const vehicleType = document.getElementById('vehicle-type').value;
  const prefSelect = document.getElementById('parking-preference');
  const listEl = document.getElementById('compatible-slots-list');

  const compatible = allSlots.filter(
    (s) => s.slot_type === vehicleType && s.status === 'Available' && !s.is_reserved
  );

  prefSelect.innerHTML = '<option value="">Auto-Select Nearest Available Slot (Greedy)</option>';
  compatible.forEach((s) => {
    const opt = document.createElement('option');
    opt.value = s.slot_id;
    opt.textContent = `${s.slot_id} (${s.distance_from_entrance}m from entrance)`;
    prefSelect.appendChild(opt);
  });

  if (compatible.length === 0) {
    listEl.innerHTML = `<div class="empty-state">No available ${SPM.escapeHtml(vehicleType)} slots right now.</div>`;
    return;
  }

  listEl.innerHTML = compatible.map((s, idx) => `
    <div class="slot-tile status-available ${idx === 0 ? 'selected-highlight' : ''}">
      <div class="slot-tile-top">
        <span class="slot-id">${SPM.escapeHtml(s.slot_id)}</span>
        ${idx === 0 ? '<span class="badge badge-blue">Nearest</span>' : SPM.statusBadge(s.status)}
      </div>
      <div class="slot-meta">
        <span><strong>Type:</strong> ${SPM.escapeHtml(s.slot_type)}</span>
        <span><strong>Distance:</strong> ${s.distance_from_entrance}m</span>
      </div>
    </div>
  `).join('');
}

async function handleEntrySubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('allocate-btn');
  const feedback = document.getElementById('entry-feedback');
  const resultBox = document.getElementById('allocation-result');

  const regNumber = document.getElementById('reg-number').value.trim().toUpperCase();
  const vehicleType = document.getElementById('vehicle-type').value;
  const preference = document.getElementById('parking-preference').value;

  feedback.innerHTML = '';
  btn.disabled = true;
  btn.textContent = 'Running Greedy C++...';

  try {
    const res = await SPM.apiFetch('/api/vehicles/entry', {
      method: 'POST',
      body: JSON.stringify({
        registration_number: regNumber,
        vehicle_type: vehicleType,
        preference
      })
    });

    SPM.showToast(res.message, 'success');
    feedback.innerHTML = `
      <div class="alert alert-success">
        <strong>Allocated Successfully!</strong> Vehicle <strong>${SPM.escapeHtml(res.vehicle.registration_number)}</strong>
        has been assigned to slot <strong>${SPM.escapeHtml(res.vehicle.slot_id)}</strong>
        (${res.vehicle.distance_from_entrance}m from entrance).
      </div>
    `;

    const algo = res.algorithm_result || {};
    const evaluated = algo.evaluated_slots || [];
    resultBox.innerHTML = `
      <div class="detail-list">
        <div class="detail-row"><span>Assigned Slot ID</span><strong style="color:var(--primary);font-size:18px;">${SPM.escapeHtml(res.vehicle.slot_id)}</strong></div>
        <div class="detail-row"><span>Registration Number</span><strong>${SPM.escapeHtml(res.vehicle.registration_number)}</strong></div>
        <div class="detail-row"><span>Vehicle Type</span><strong>${SPM.escapeHtml(res.vehicle.vehicle_type)}</strong></div>
        <div class="detail-row"><span>Entry Timestamp</span><strong>${SPM.formatDateTime(res.vehicle.entry_time)}</strong></div>
        <div class="detail-row"><span>C++ Execution Time</span><strong>${algo.execution_time_ms ?? '--'} ms</strong></div>
      </div>
      <div class="alert alert-info" style="margin-bottom:12px;">
        <strong>Greedy Decision:</strong> ${SPM.escapeHtml(algo.reason || '')}
      </div>
      <div class="table-wrap" style="max-height:220px;overflow:auto;">
        <table>
          <thead>
            <tr><th>Slot</th><th>Type</th><th>Distance</th><th>Evaluation</th></tr>
          </thead>
          <tbody>
            ${evaluated.map((ev) => `
              <tr style="${ev.slot_id === res.vehicle.slot_id ? 'background:#eff6ff;font-weight:600;' : ''}">
                <td>${SPM.escapeHtml(ev.slot_id)}</td>
                <td>${SPM.escapeHtml(ev.slot_type)}</td>
                <td>${ev.distance_from_entrance}m</td>
                <td>${SPM.escapeHtml(ev.verdict)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('reg-number').value = '';
    await loadAvailableSlots();
  } catch (err) {
    SPM.showToast(err.message, 'error');
    feedback.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Allocate Parking';
  }
}
