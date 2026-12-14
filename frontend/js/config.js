/**
 * Centralized Frontend API Configuration.
 * Keep API_BASE_URL as '' when served by Express, via Dockerfile.vercel,
 * or behind Vercel vercel.json rewrites.
 * Set to 'https://your-backend-url.example.com' for direct cross-origin calls.
 */
window.SPM_CONFIG = {
  API_BASE_URL: ''
};
