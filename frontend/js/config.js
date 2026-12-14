/**
 * Centralized Frontend API Configuration.
 * Connected to the live Railway backend service (smart-parking-backend).
 * Automatically uses same-origin '' when running on localhost/local dev.
 */
(function () {
  var isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  window.SPM_CONFIG = {
    API_BASE_URL: isLocal
      ? ''
      : 'https://smart-parking-backend-production-6bc79656.up.railway.app'
  };
})();
