document.addEventListener('DOMContentLoaded', () => {
  SPM.initLayout('exit');
  document.getElementById('lookup-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const reg = document.getElementById('exit-reg-input').value.trim().toUpperCase();
    if (reg) lookupVehicle(reg);
  });

  loadActiveVehicles();

  // Support deep link from slots.html (?reg=...)
  const params = new URLSearchParams(window.location.search);
  const prefillReg = params.get('reg');
  if (prefillReg) {
    document.getElementById('exit-reg-input').value = prefillReg;
    lookupVehicle(prefillReg);
  }
});

async function loadActiveVehicles() {
  const tbody = document.getElementById('active-vehicles-body');
  try {
    const data = await SPM.apiFetch('/api/vehicles');
    const list = data.vehicles || [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="empty-state">No vehicles are currently parked.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map((v) => `
      <tr>
        <td><strong>${SPM.escapeHtml(v.registration_number)}</strong></td>
        <td>${SPM.escapeHtml(v.vehicle_type)}</td>
        <td><span class="badge badge-occupied">${SPM.escapeHtml(v.slot_id)}</span></td>
        <td>
          <button type="button" class="btn btn-secondary btn-sm select-veh-btn" data-reg="${SPM.escapeHtml(v.registration_number)}">
            Select
          </button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.select-veh-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const reg = btn.getAttribute('data-reg');
        document.getElementById('exit-reg-input').value = reg;
        lookupVehicle(reg);
      });
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-state">${SPM.escapeHtml(err.message)}</td></tr>`;
  }
}

async function lookupVehicle(regNumber) {
  const feedback = document.getElementById('exit-feedback');
  const panel = document.getElementById('checkout-panel');
  feedback.innerHTML = '';
  panel.innerHTML = '<div class="empty-state">Fetching vehicle and calculating charges...</div>';

  try {
    const data = await SPM.apiFetch(`/api/vehicles/${encodeURIComponent(regNumber)}`);
    const v = data.vehicle;
    const b = v.billing;

    panel.innerHTML = `
      <div class="detail-list">
        <div class="detail-row"><span>Registration Number</span><strong>${SPM.escapeHtml(v.registration_number)}</strong></div>
        <div class="detail-row"><span>Vehicle Type</span><strong>${SPM.escapeHtml(v.vehicle_type)}</strong></div>
        <div class="detail-row"><span>Assigned Slot</span><strong style="color:var(--primary);">${SPM.escapeHtml(v.slot_id)} (${v.distance_from_entrance}m)</strong></div>
        <div class="detail-row"><span>Entry Time</span><strong>${SPM.formatDateTime(v.entry_time)}</strong></div>
        <div class="detail-row"><span>Exit Time (Auto)</span><strong>${SPM.formatDateTime(v.preview_exit_time)}</strong></div>
        <div class="detail-row"><span>Elapsed Duration</span><strong>${b.raw_minutes} min (${b.duration_hours} hrs)</strong></div>
        <div class="detail-row"><span>Billable Duration (Min 1 hr)</span><strong>${b.billable_hours} hour(s)</strong></div>
        <div class="detail-row"><span>Hourly Rate</span><strong>${SPM.formatCurrency(b.hourly_rate)} / hr</strong></div>
        <div class="detail-row" style="border-bottom:none;padding-top:12px;">
          <span style="font-size:16px;font-weight:700;color:var(--text-main);">Total Payable Charge</span>
          <strong style="font-size:22px;color:var(--primary);">${SPM.formatCurrency(b.amount)}</strong>
        </div>
      </div>
      <button type="button" id="complete-exit-btn" class="btn btn-danger" style="width:100%;">
        Complete Vehicle Exit &amp; Collect ${SPM.formatCurrency(b.amount)}
      </button>
    `;

    document.getElementById('complete-exit-btn').addEventListener('click', () => {
      completeExit(v.registration_number);
    });
  } catch (err) {
    panel.innerHTML = '<div class="empty-state">Vehicle not found or already exited.</div>';
    feedback.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  }
}

async function completeExit(regNumber) {
  const btn = document.getElementById('complete-exit-btn');
  const feedback = document.getElementById('exit-feedback');
  const panel = document.getElementById('checkout-panel');
  btn.disabled = true;
  btn.textContent = 'Processing Exit...';

  try {
    const res = await SPM.apiFetch('/api/vehicles/exit', {
      method: 'POST',
      body: JSON.stringify({ registration_number: regNumber })
    });

    const r = res.receipt;
    SPM.showToast(res.message, 'success');
    feedback.innerHTML = `<div class="alert alert-success">${SPM.escapeHtml(res.message)}</div>`;

    panel.innerHTML = `
      <div class="alert alert-success">
        <strong>Exit Completed &amp; Slot ${SPM.escapeHtml(r.slot_id)} Released!</strong>
      </div>
      <div class="detail-list">
        <div class="detail-row"><span>Transaction ID</span><strong>#TX-${r.transaction_id}</strong></div>
        <div class="detail-row"><span>Registration Number</span><strong>${SPM.escapeHtml(r.registration_number)}</strong></div>
        <div class="detail-row"><span>Freed Parking Slot</span><strong>${SPM.escapeHtml(r.slot_id)} (Now Available)</strong></div>
        <div class="detail-row"><span>Entry Time</span><strong>${SPM.formatDateTime(r.entry_time)}</strong></div>
        <div class="detail-row"><span>Exit Time</span><strong>${SPM.formatDateTime(r.exit_time)}</strong></div>
        <div class="detail-row"><span>Billed Hours</span><strong>${r.billable_hours} hr(s) @ ${SPM.formatCurrency(r.hourly_rate)}/hr</strong></div>
        <div class="detail-row"><span>Total Amount Paid</span><strong style="color:var(--status-available);font-size:18px;">${SPM.formatCurrency(r.amount)}</strong></div>
      </div>
    `;

    document.getElementById('exit-reg-input').value = '';
    loadActiveVehicles();
  } catch (err) {
    SPM.showToast(err.message, 'error');
    feedback.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
    btn.disabled = false;
    btn.textContent = 'Complete Vehicle Exit';
  }
}
