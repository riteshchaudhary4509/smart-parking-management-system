/**
 * Centralized Frontend API Configuration.
 * Uses same-origin '' when running on localhost/127.0.0.1 or directly on the Railway backend host,
 * and routes requests to the Railway backend when served from Vercel.
 */
(function () {
  var RAILWAY_BACKEND_URL = 'https://smart-parking-backend-production-6bc79656.up.railway.app';
  var host = typeof window !== 'undefined' ? window.location.hostname : '';
  var isSameOriginHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === 'smart-parking-backend-production-6bc79656.up.railway.app';

  window.SPM_CONFIG = {
    API_BASE_URL: isSameOriginHost ? '' : RAILWAY_BACKEND_URL
  };
})();
