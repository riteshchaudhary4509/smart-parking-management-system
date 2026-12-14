let currentSlots = [];

document.addEventListener('DOMContentLoaded', () => {
  SPM.initLayout('slots');
  document.getElementById('filter-type').addEventListener('change', loadSlots);
  document.getElementById('filter-status').addEventListener('change', loadSlots);
  document.getElementById('refresh-slots-btn').addEventListener('click', loadSlots);

  const modal = document.getElementById('slot-modal');
  document.getElementById('modal-close').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('open');
  });

  loadSlots();
});

async function loadSlots() {
  const type = document.getElementById('filter-type').value;
  const status = document.getElementById('filter-status').value;
  const params = new URLSearchParams();
  if (type) params.set('type', type);
  if (status) params.set('status', status);

  const grid = document.getElementById('slots-grid');
  try {
    const data = await SPM.apiFetch(`/api/parking-slots?${params.toString()}`);
    currentSlots = data.slots || [];

    if (currentSlots.length === 0) {
      grid.innerHTML = '<div class="empty-state">No parking slots match the selected filters.</div>';
      return;
    }

    grid.innerHTML = currentSlots.map((slot) => {
      const statusClass = `status-${slot.status.toLowerCase()}`;
      return `
        <button type="button" class="slot-tile ${statusClass}" data-slot-id="${SPM.escapeHtml(slot.slot_id)}">
          <div class="slot-tile-top">
            <span class="slot-id">${SPM.escapeHtml(slot.slot_id)}</span>
            ${SPM.statusBadge(slot.status)}
          </div>
          <div class="slot-meta">
            <span><strong>Type:</strong> ${SPM.escapeHtml(slot.slot_type)}</span>
            <span><strong>Distance:</strong> ${slot.distance_from_entrance}m from entrance</span>
            ${slot.active_registration ? `<span><strong>Vehicle:</strong> ${SPM.escapeHtml(slot.active_registration)}</span>` : ''}
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.slot-tile').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-slot-id');
        const found = currentSlots.find((s) => s.slot_id === id);
        if (found) openSlotModal(found);
      });
    });
  } catch (err) {
    grid.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  }
}

function openSlotModal(slot) {
  const modal = document.getElementById('slot-modal');
  document.getElementById('modal-slot-title').textContent = `Parking Slot ${slot.slot_id}`;

  const body = document.getElementById('modal-slot-body');
  let html = `
    <div class="detail-row"><span>Slot ID</span><strong>${SPM.escapeHtml(slot.slot_id)}</strong></div>
    <div class="detail-row"><span>Slot Type</span><strong>${SPM.escapeHtml(slot.slot_type)}</strong></div>
    <div class="detail-row"><span>Distance from Entrance</span><strong>${slot.distance_from_entrance} metres</strong></div>
    <div class="detail-row"><span>Current Status</span><strong>${SPM.statusBadge(slot.status)}</strong></div>
    <div class="detail-row"><span>Reserved Flag</span><strong>${slot.is_reserved ? 'Yes (Protected)' : 'No'}</strong></div>
  `;

  if (slot.active_registration) {
    html += `
      <div class="detail-row"><span>Parked Vehicle</span><strong>${SPM.escapeHtml(slot.active_registration)}</strong></div>
      <div class="detail-row"><span>Vehicle Type</span><strong>${SPM.escapeHtml(slot.active_vehicle_type)}</strong></div>
      <div class="detail-row"><span>Entry Time</span><strong>${SPM.formatDateTime(slot.active_entry_time)}</strong></div>
    `;
  }
  body.innerHTML = html;

  const actions = document.getElementById('modal-slot-actions');
  actions.innerHTML = '';

  if (slot.status !== 'Occupied') {
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'btn btn-primary btn-sm';
    toggleBtn.textContent = slot.is_reserved ? 'Mark as Available' : 'Mark as Reserved';
    toggleBtn.addEventListener('click', async () => {
      try {
        const res = await SPM.apiFetch(`/api/parking-slots/${encodeURIComponent(slot.slot_id)}/reserve`, {
          method: 'PATCH'
        });
        SPM.showToast(res.message, 'success');
        modal.classList.remove('open');
        loadSlots();
      } catch (err) {
        SPM.showToast(err.message, 'error');
      }
    });
    actions.appendChild(toggleBtn);
  } else {
    const exitLink = document.createElement('a');
    exitLink.className = 'btn btn-danger btn-sm';
    exitLink.href = `exit.html?reg=${encodeURIComponent(slot.active_registration || '')}`;
    exitLink.textContent = 'Go to Vehicle Exit';
    actions.appendChild(exitLink);
  }

  const closeBtn = document.createElement('button');
  closeBtn.className = 'btn btn-secondary btn-sm';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => modal.classList.remove('open'));
  actions.appendChild(closeBtn);

  modal.classList.add('open');
}
