const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

function buildPoolConfig() {
  const useSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true';
  const sslConfig = useSsl
    ? {
        rejectUnauthorized: String(process.env.DB_SSL_REJECT_UNAUTHORIZED || 'false').toLowerCase() === 'true'
      }
    : undefined;

  if (process.env.DATABASE_URL) {
    return {
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
      ...(sslConfig ? { ssl: sslConfig } : {})
    };
  }

  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'smart_parking_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    decimalNumbers: true,
    ...(sslConfig ? { ssl: sslConfig } : {})
  };
}

const pool = mysql.createPool(buildPoolConfig());

/**
 * Verifies database connectivity and returns status info.
 */
async function checkDatabaseConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    return {
      connected: true,
      database: process.env.DB_NAME || 'smart_parking_db'
    };
  } finally {
    conn.release();
  }
}

module.exports = {
  pool,
  checkDatabaseConnection
};
