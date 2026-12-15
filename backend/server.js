const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const apiRoutes = require('./routes/apiRoutes');
const { ensureSchemaIfMissing } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const FRONTEND_DIR = path.resolve(__dirname, '../frontend');

// Trusted production & development origins (never wildcard '*' with credentials)
const DEFAULT_TRUSTED_ORIGINS = [
  'https://smart-parking-management-system-tau-neon.vercel.app',
  'https://smart-parking-management-system-sqard.vercel.app',
  'https://smart-parking-management-system-git-main-sqard.vercel.app',
  'https://smart-parking-backend-production-6bc79656.up.railway.app'
];

const envAllowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOriginsSet = new Set([...DEFAULT_TRUSTED_ORIGINS, ...envAllowedOrigins]);

const VERCEL_DEPLOYMENT_REGEX = /^https:\/\/smart-parking-management-system(?:-[a-z0-9]+)*-sqard\.vercel\.app$/i;
const LOCALHOST_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function isOriginAllowed(origin, reqHost) {
  if (!origin) return true; // Non-browser / curl / server-to-server requests
  const normalized = origin.trim().replace(/\/+$/, '');

  if (allowedOriginsSet.has(normalized)) return true;
  if (VERCEL_DEPLOYMENT_REGEX.test(normalized)) return true;
  if (LOCALHOST_REGEX.test(normalized)) return true;

  // Always allow same-origin requests targeting this server's host
  if (reqHost) {
    try {
      const originHost = new URL(normalized).host;
      if (originHost === reqHost) return true;
    } catch (_) {}
  }

  return false;
}

const corsOptionsDelegate = (req, callback) => {
  const origin = req.header('Origin');
  const reqHost = req.get('host');

  if (isOriginAllowed(origin, reqHost)) {
    return callback(null, {
      origin: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false,
      optionsSuccessStatus: 204
    });
  }

  const err = new Error(`CORS blocked for origin: ${origin}`);
  err.statusCode = 403;
  err.code = 'CORS_NOT_ALLOWED';
  return callback(err);
};

// Apply CORS and handle OPTIONS preflight BEFORE API routes
app.use(cors(corsOptionsDelegate));
app.options('*', cors(corsOptionsDelegate));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api', apiRoutes);

// Serve Frontend Static Files
app.use(express.static(FRONTEND_DIR));

// Fallback for unknown API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, error: `API endpoint '${req.originalUrl}' not found.` });
});

// Global Error Handler (handles DB connection failures, C++ runner errors, CORS, etc.)
app.use((err, req, res, _next) => {
  console.error('[API Error]', err.message || err);
  const isDbConnErr =
    err &&
    (err.code === 'ECONNREFUSED' ||
      err.code === 'ER_ACCESS_DENIED_ERROR' ||
      err.code === 'ER_BAD_DB_ERROR' ||
      err.code === 'PROTOCOL_CONNECTION_LOST' ||
      err.code === 'ENOTFOUND' ||
      err.code === 'ETIMEDOUT');

  const statusCode = isDbConnErr ? 503 : err.statusCode || 500;
  const message = isDbConnErr
    ? `Database connection error (${err.code}): Please ensure MySQL is running and configured in backend/.env or environment variables.`
    : err.message || 'Internal server error.';

  res.status(statusCode).json({
    success: false,
    error: message,
    code: err.code || 'INTERNAL_ERROR'
  });
});

if (require.main === module) {
  ensureSchemaIfMissing()
    .then((res) => console.log(`[DB Init] ${res.message}`))
    .catch((err) => console.error('[DB Init Warning]', err.message));

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Parking Management System running on port ${PORT}`);
  });
}

module.exports = app;
