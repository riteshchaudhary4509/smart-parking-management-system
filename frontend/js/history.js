document.addEventListener('DOMContentLoaded', () => {
  SPM.initLayout('history');
  document.getElementById('history-filter-btn').addEventListener('click', loadHistory);
  document.getElementById('refresh-history-btn').addEventListener('click', loadHistory);
  document.getElementById('history-status').addEventListener('change', loadHistory);
  document.getElementById('history-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadHistory();
  });
  loadHistory();
});

async function loadHistory() {
  const search = document.getElementById('history-search').value.trim();
  const status = document.getElementById('history-status').value;
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (status) params.set('status', status);

  const tbody = document.getElementById('history-body');
  const countEl = document.getElementById('history-count');

  try {
    const data = await SPM.apiFetch(`/api/parking-history?${params.toString()}`);
    const rows = data.history || [];
    countEl.textContent = `${rows.length} record(s)`;

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state">No parking history records match your filter.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((r) => `
      <tr>
        <td>#${r.vehicle_id}</td>
        <td><strong>${SPM.escapeHtml(r.registration_number)}</strong></td>
        <td>${SPM.escapeHtml(r.vehicle_type)}</td>
        <td><span class="badge badge-blue">${SPM.escapeHtml(r.slot_id || '—')}</span></td>
        <td>${SPM.formatDateTime(r.entry_time)}</td>
        <td>${SPM.formatDateTime(r.exit_time)}</td>
        <td>${r.parking_duration !== null ? Number(r.parking_duration).toFixed(2) : '—'}</td>
        <td>${r.amount !== null ? `<strong>${SPM.formatCurrency(r.amount)}</strong>` : '—'}</td>
        <td>${SPM.statusBadge(r.parking_status)}</td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty-state">${SPM.escapeHtml(err.message)}</td></tr>`;
  }
}
