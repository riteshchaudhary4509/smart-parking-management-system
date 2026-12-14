document.addEventListener('DOMContentLoaded', () => {
  SPM.initLayout('reports');
  document.getElementById('refresh-reports-btn').addEventListener('click', loadReports);
  loadReports();
});

async function loadReports() {
  try {
    const data = await SPM.apiFetch('/api/revenue');
    const s = data.summary;

    document.getElementById('rep-total-vehicles').textContent = s.total_vehicles_parked;
    document.getElementById('rep-total-revenue').textContent = SPM.formatCurrency(s.total_revenue);
    document.getElementById('rep-occupancy-pct').textContent = `${s.occupancy_percentage}%`;
    document.getElementById('rep-occupancy-sub').textContent = `${s.occupied_slots} of ${s.total_slots} slots occupied`;
    document.getElementById('rep-avg-rev').textContent = SPM.formatCurrency(s.avg_revenue_per_vehicle);
    document.getElementById('rep-avg-dur').textContent = `Avg duration: ${s.avg_duration_hours} hrs`;

    // Daily Revenue Bar Chart
    const dailyItems = (data.daily_stats || []).map((d) => {
      const dt = new Date(d.date);
      const label = Number.isNaN(dt.getTime())
        ? String(d.date).slice(0, 10)
        : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      return {
        label,
        value: Number(d.revenue || 0),
        color: '#2563eb'
      };
    });
    SPM.renderBarChart('rep-daily-chart', dailyItems, { prefix: '₹', color: '#2563eb' });

    // Category Revenue Bar Chart
    const catColors = {
      Car: '#2563eb',
      Bike: '#0ea5e9',
      'Electric Vehicle': '#16a34a'
    };
    const catItems = (data.category_stats || []).map((c) => ({
      label: c.vehicle_type === 'Electric Vehicle' ? 'EV' : c.vehicle_type,
      value: Number(c.revenue || 0),
      color: catColors[c.vehicle_type] || '#2563eb'
    }));
    SPM.renderBarChart('rep-category-chart', catItems, { prefix: '₹' });

    // Category Table
    const catBody = document.getElementById('rep-category-body');
    catBody.innerHTML = (data.category_stats || []).map((c) => `
      <tr>
        <td><strong>${SPM.escapeHtml(c.vehicle_type)}</strong></td>
        <td>${c.total_vehicles}</td>
        <td>${c.completed_transactions}</td>
        <td><strong>${SPM.formatCurrency(c.revenue)}</strong></td>
      </tr>
    `).join('') || '<tr><td colspan="4" class="empty-state">No category data.</td></tr>';

    // Top Slots Table
    const slotsBody = document.getElementById('rep-top-slots-body');
    slotsBody.innerHTML = (data.top_slots || []).map((sl) => `
      <tr>
        <td><span class="badge badge-blue">${SPM.escapeHtml(sl.slot_id)}</span></td>
        <td>${SPM.escapeHtml(sl.slot_type)}</td>
        <td>${sl.distance_from_entrance}m</td>
        <td><strong>${sl.usage_count}</strong></td>
        <td>${SPM.formatCurrency(sl.revenue_generated)}</td>
      </tr>
    `).join('') || '<tr><td colspan="5" class="empty-state">No slot usage recorded.</td></tr>';
  } catch (err) {
    SPM.showToast(err.message, 'error');
  }
}
