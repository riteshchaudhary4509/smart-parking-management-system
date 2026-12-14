/**
 * Shared frontend utilities, navigation initialization, API client, and SVG charts.
 */

window.SPM = (function () {
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCurrency(amount) {
    const num = Number(amount || 0);
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function statusBadge(status) {
    const s = String(status || '').toLowerCase();
    if (s === 'available' || s === 'exited') {
      return `<span class="badge badge-available">${escapeHtml(status)}</span>`;
    }
    if (s === 'occupied' || s === 'parked') {
      return `<span class="badge badge-occupied">${escapeHtml(status)}</span>`;
    }
    if (s === 'reserved') {
      return `<span class="badge badge-reserved">${escapeHtml(status)}</span>`;
    }
    return `<span class="badge badge-neutral">${escapeHtml(status)}</span>`;
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 4200);
  }

  const API_BASE_URL =
    (window.SPM_CONFIG && typeof window.SPM_CONFIG.API_BASE_URL === 'string'
      ? window.SPM_CONFIG.API_BASE_URL.replace(/\/+$/, '')
      : '');

  function resolveApiUrl(url) {
    if (/^https?:\/\//i.test(url)) return url;
    return `${API_BASE_URL}${url.startsWith('/') ? url : `/${url}`}`;
  }

  async function apiFetch(url, options = {}) {
    const config = {
      headers: { 'Content-Type': 'application/json' },
      ...options
    };
    const res = await fetch(resolveApiUrl(url), config);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed with status ${res.status}`);
      err.data = data;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function initLayout(activePage) {
    const navItems = [
      { id: 'dashboard', href: 'index.html', label: 'Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
      { id: 'slots', href: 'slots.html', label: 'Parking Slots', icon: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z' },
      { id: 'entry', href: 'entry.html', label: 'Vehicle Entry', icon: 'M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1' },
      { id: 'exit', href: 'exit.html', label: 'Vehicle Exit', icon: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1' },
      { id: 'algorithms', href: 'algorithms.html', label: 'Algorithm Demonstration', icon: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z' },
      { id: 'history', href: 'history.html', label: 'Parking History', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
      { id: 'reports', href: 'reports.html', label: 'Revenue Reports', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
      { id: 'settings', href: 'settings.html', label: 'Settings', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' }
    ];

    const sidebarEl = document.getElementById('sidebar');
    if (sidebarEl) {
      sidebarEl.innerHTML = `
        <div class="sidebar-brand">
          <div class="brand-icon">P</div>
          <div class="brand-text">
            <h1>Smart Parking</h1>
            <span>DAA Optimization Suite</span>
          </div>
        </div>
        <nav class="sidebar-nav">
          <div class="nav-section-label">Operations</div>
          ${navItems.slice(0, 4).map((item) => `
            <a href="${item.href}" class="nav-link ${item.id === activePage ? 'active' : ''}">
              <svg class="nav-icon" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="${item.icon}"></path>
              </svg>
              <span>${item.label}</span>
            </a>
          `).join('')}
          <div class="nav-section-label">DAA & Analytics</div>
          ${navItems.slice(4).map((item) => `
            <a href="${item.href}" class="nav-link ${item.id === activePage ? 'active' : ''}">
              <svg class="nav-icon" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="${item.icon}"></path>
              </svg>
              <span>${item.label}</span>
            </a>
          `).join('')}
        </nav>
        <div class="sidebar-footer">
          <div class="db-indicator">
            <span id="db-status-dot" class="status-dot"></span>
            <span id="db-status-text">Checking MySQL...</span>
          </div>
        </div>
      `;
    }

    const menuToggle = document.getElementById('menu-toggle');
    if (menuToggle && sidebarEl) {
      menuToggle.addEventListener('click', () => {
        sidebarEl.classList.toggle('open');
      });
    }

    // Check DB health asynchronously
    apiFetch('/api/health')
      .then(() => {
        const dot = document.getElementById('db-status-dot');
        const txt = document.getElementById('db-status-text');
        if (dot) dot.classList.add('online');
        if (txt) txt.textContent = 'MySQL Connected';
      })
      .catch(() => {
        const dot = document.getElementById('db-status-dot');
        const txt = document.getElementById('db-status-text');
        if (dot) dot.classList.add('offline');
        if (txt) txt.textContent = 'MySQL Offline';
      });
  }

  /**
   * Renders a clean, responsive SVG Bar Chart with labels & values.
   */
  function renderBarChart(containerId, items, options = {}) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!items || items.length === 0) {
      el.innerHTML = '<div class="empty-state">No chart data available yet.</div>';
      return;
    }

    const width = 560;
    const height = 230;
    const padLeft = 48;
    const padRight = 18;
    const padTop = 24;
    const padBottom = 42;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const maxVal = Math.max(1, ...items.map((d) => Number(d.value || 0)));
    const barSlot = plotW / items.length;
    const barW = Math.min(44, barSlot * 0.58);
    const prefix = options.prefix || '';
    const color = options.color || '#2563eb';

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const y = padTop + plotH * (1 - t);
      const val = Math.round(maxVal * t);
      return `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3" />
        <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#64748b">${prefix}${val}</text>
      `;
    }).join('');

    const bars = items.map((d, idx) => {
      const val = Number(d.value || 0);
      const barH = Math.max(2, (val / maxVal) * plotH);
      const x = padLeft + idx * barSlot + (barSlot - barW) / 2;
      const y = padTop + plotH - barH;
      const fill = d.color || color;
      return `
        <g>
          <title>${escapeHtml(d.label)}: ${prefix}${val}</title>
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="5" fill="${fill}" opacity="0.9"></rect>
          <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="600" fill="#0f172a">${prefix}${val}</text>
          <text x="${x + barW / 2}" y="${height - 16}" text-anchor="middle" font-size="11" fill="#475569">${escapeHtml(d.label)}</text>
        </g>
      `;
    }).join('');

    el.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;display:block;">
        ${gridLines}
        <line x1="${padLeft}" y1="${padTop + plotH}" x2="${width - padRight}" y2="${padTop + plotH}" stroke="#cbd5e1" />
        ${bars}
      </svg>
    `;
  }

  /**
   * Renders a clean SVG Doughnut Chart with legend.
   */
  function renderDoughnutChart(containerId, segments) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const total = segments.reduce((acc, s) => acc + Number(s.value || 0), 0);
    if (total <= 0) {
      el.innerHTML = '<div class="empty-state">No data available.</div>';
      return;
    }

    const cx = 100;
    const cy = 100;
    const r = 70;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    const circles = segments.map((s) => {
      const val = Number(s.value || 0);
      const pct = val / total;
      const dash = pct * circumference;
      const circle = `
        <circle cx="${cx}" cy="${cy}" r="${r}"
          fill="transparent"
          stroke="${s.color}"
          stroke-width="26"
          stroke-dasharray="${dash} ${circumference - dash}"
          stroke-dashoffset="${-offset}"
          transform="rotate(-90 ${cx} ${cy})">
          <title>${escapeHtml(s.label)}: ${val} (${(pct * 100).toFixed(1)}%)</title>
        </circle>
      `;
      offset += dash;
      return circle;
    }).join('');

    const legend = segments.map((s) => {
      const val = Number(s.value || 0);
      const pct = ((val / total) * 100).toFixed(1);
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:6px 0;border-bottom:1px solid #e2e8f0;font-size:13.5px;">
          <span style="display:inline-flex;align-items:center;gap:8px;color:#334155;">
            <span style="width:10px;height:10px;border-radius:3px;background:${s.color};display:inline-block;"></span>
            ${escapeHtml(s.label)}
          </span>
          <strong style="color:#0f172a;">${val} <span style="font-weight:500;color:#64748b;font-size:12px;">(${pct}%)</span></strong>
        </div>
      `;
    }).join('');

    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;justify-content:center;">
        <svg viewBox="0 0 200 200" style="width:185px;height:185px;flex-shrink:0;">
          ${circles}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="22" font-weight="700" fill="#0f172a">${total}</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="11" fill="#64748b">Total Slots</text>
        </svg>
        <div style="flex:1;min-width:180px;">
          ${legend}
        </div>
      </div>
    `;
  }

  return {
    escapeHtml,
    formatCurrency,
    formatDateTime,
    statusBadge,
    showToast,
    apiFetch,
    initLayout,
    renderBarChart,
    renderDoughnutChart
  };
})();
