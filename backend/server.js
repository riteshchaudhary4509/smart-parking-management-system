const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const apiRoutes = require('./routes/apiRoutes');
const { ensureSchemaIfMissing } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const FRONTEND_DIR = path.resolve(__dirname, '../frontend');

// Production-ready CORS configuration
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server requests or when wildcard/no allowlist is set
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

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
  console.error('[API Error]', err);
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
