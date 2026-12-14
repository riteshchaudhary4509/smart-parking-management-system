document.addEventListener('DOMContentLoaded', () => {
  SPM.initLayout('dashboard');
  loadDashboard();
});

async function loadDashboard() {
  const errBox = document.getElementById('dashboard-error');
  try {
    const data = await SPM.apiFetch('/api/dashboard');
    const s = data.summary;

    if (data.settings && data.settings.facility_name) {
      document.getElementById('facility-title').textContent = data.settings.facility_name;
    }

    document.getElementById('stat-total-slots').textContent = s.total_slots;
    document.getElementById('stat-available-slots').textContent = s.available_slots;
    document.getElementById('stat-occupied-slots').textContent = s.occupied_slots;
    document.getElementById('stat-reserved-slots').textContent = s.reserved_slots;
    document.getElementById('stat-total-vehicles').textContent = s.total_registered_vehicles;
    document.getElementById('stat-total-revenue').textContent = SPM.formatCurrency(s.total_revenue);

    // Occupancy Doughnut Chart
    SPM.renderDoughnutChart('occupancy-chart', [
      { label: 'Available', value: s.available_slots, color: '#16a34a' },
      { label: 'Occupied', value: s.occupied_slots, color: '#dc2626' },
      { label: 'Reserved', value: s.reserved_slots, color: '#ca8a04' }
    ]);

    // Daily Revenue Bar Chart
    const revItems = (data.daily_revenue || []).map((r) => {
      const d = new Date(r.date_label);
      const label = Number.isNaN(d.getTime())
        ? String(r.date_label).slice(0, 10)
        : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      return {
        label,
        value: Number(r.revenue || 0),
        color: '#2563eb'
      };
    });
    SPM.renderBarChart('revenue-chart', revItems, { prefix: '₹', color: '#2563eb' });

    // Category Availability Table
    const overviewBody = document.getElementById('availability-overview-body');
    const breakdown = data.slot_breakdown || [];
    if (breakdown.length === 0) {
      overviewBody.innerHTML = '<tr><td colspan="6" class="empty-state">No parking slots configured.</td></tr>';
    } else {
      overviewBody.innerHTML = breakdown.map((row) => {
        const pct = row.total > 0 ? Math.round((row.available / row.total) * 100) : 0;
        return `
          <tr>
            <td><strong>${SPM.escapeHtml(row.slot_type)}</strong></td>
            <td>${row.total}</td>
            <td><span style="color:var(--status-available);font-weight:600;">${row.available}</span></td>
            <td><span style="color:var(--status-occupied);font-weight:600;">${row.occupied}</span></td>
            <td><span style="color:var(--status-reserved);font-weight:600;">${row.reserved}</span></td>
            <td><span class="badge badge-blue">${pct}% Free</span></td>
          </tr>
        `;
      }).join('');
    }

    // Recent Entries
    const entriesBody = document.getElementById('recent-entries-body');
    const entries = data.recent_entries || [];
    if (entries.length === 0) {
      entriesBody.innerHTML = '<tr><td colspan="5" class="empty-state">No vehicle entries recorded yet.</td></tr>';
    } else {
      entriesBody.innerHTML = entries.map((e) => `
        <tr>
          <td><strong>${SPM.escapeHtml(e.registration_number)}</strong></td>
          <td>${SPM.escapeHtml(e.vehicle_type)}</td>
          <td><span class="badge badge-blue">${SPM.escapeHtml(e.slot_id || '—')}</span></td>
          <td>${SPM.formatDateTime(e.entry_time)}</td>
          <td>${SPM.statusBadge(e.parking_status)}</td>
        </tr>
      `).join('');
    }

    // Recent Exits
    const exitsBody = document.getElementById('recent-exits-body');
    const exits = data.recent_exits || [];
    if (exits.length === 0) {
      exitsBody.innerHTML = '<tr><td colspan="5" class="empty-state">No completed vehicle exits yet.</td></tr>';
    } else {
      exitsBody.innerHTML = exits.map((tx) => `
        <tr>
          <td><strong>${SPM.escapeHtml(tx.registration_number)}</strong></td>
          <td><span class="badge badge-neutral">${SPM.escapeHtml(tx.slot_id)}</span></td>
          <td>${Number(tx.parking_duration).toFixed(1)} hr(s)</td>
          <td><strong>${SPM.formatCurrency(tx.amount)}</strong></td>
          <td>${SPM.formatDateTime(tx.exit_time)}</td>
        </tr>
      `).join('');
    }
  } catch (err) {
    errBox.textContent = err.message;
    errBox.style.display = 'block';
  }
}
