document.addEventListener('DOMContentLoaded', () => {
  SPM.initLayout('settings');
  loadSettings();

  document.getElementById('settings-form').addEventListener('submit', saveSettings);
  document.getElementById('reset-defaults-btn').addEventListener('click', () => {
    document.getElementById('setting-rate-car').value = 30;
    document.getElementById('setting-rate-bike').value = 15;
    document.getElementById('setting-rate-ev').value = 25;
    document.getElementById('setting-min-hours').value = 1;
    SPM.showToast('Default rates populated. Click Save Settings to apply.', 'info');
  });
});

async function loadSettings() {
  const feedback = document.getElementById('settings-feedback');
  try {
    const data = await SPM.apiFetch('/api/settings');
    const s = data.settings;
    document.getElementById('setting-facility').value = s.facility_name || 'Metro Central Smart Parking';
    document.getElementById('setting-rate-car').value = s.rate_car ?? 30;
    document.getElementById('setting-rate-bike').value = s.rate_bike ?? 15;
    document.getElementById('setting-rate-ev').value = s.rate_ev ?? 25;
    document.getElementById('setting-min-hours').value = s.min_billing_hours ?? 1;
  } catch (err) {
    feedback.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  }
}

async function saveSettings(e) {
  e.preventDefault();
  const btn = document.getElementById('save-settings-btn');
  const feedback = document.getElementById('settings-feedback');
  btn.disabled = true;
  btn.textContent = 'Saving...';

  try {
    const payload = {
      facility_name: document.getElementById('setting-facility').value.trim(),
      rate_car: Number(document.getElementById('setting-rate-car').value),
      rate_bike: Number(document.getElementById('setting-rate-bike').value),
      rate_ev: Number(document.getElementById('setting-rate-ev').value),
      min_billing_hours: Number(document.getElementById('setting-min-hours').value)
    };

    const res = await SPM.apiFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });

    SPM.showToast(res.message, 'success');
    feedback.innerHTML = `<div class="alert alert-success">${SPM.escapeHtml(res.message)}</div>`;
  } catch (err) {
    SPM.showToast(err.message, 'error');
    feedback.innerHTML = `<div class="alert alert-error">${SPM.escapeHtml(err.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save Settings';
  }
}
