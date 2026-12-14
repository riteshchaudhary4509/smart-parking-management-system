const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

function getDatabaseName() {
  return process.env.DB_NAME || process.env.MYSQLDATABASE || 'smart_parking_db';
}

function buildPoolConfig() {
  const useSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true';
  const sslConfig = useSsl
    ? {
        rejectUnauthorized: String(process.env.DB_SSL_REJECT_UNAUTHORIZED || 'false').toLowerCase() === 'true'
      }
    : undefined;

  const connUrl = process.env.DATABASE_URL || process.env.MYSQL_URL;
  if (connUrl) {
    return {
      uri: connUrl,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
      ...(sslConfig ? { ssl: sslConfig } : {})
    };
  }

  return {
    host: process.env.DB_HOST || process.env.MYSQLHOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '',
    database: getDatabaseName(),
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
      database: getDatabaseName()
    };
  } finally {
    conn.release();
  }
}

/**
 * Non-destructively creates required tables and initial seed rows ONLY if they do not exist.
 * Preserves any existing schema and data in Railway MySQL.
 */
async function ensureSchemaIfMissing() {
  const conn = await pool.getConnection();
  try {
    const [existing] = await conn.query("SHOW TABLES LIKE 'parking_slots'");
    if (existing.length > 0) {
      return { initialized: false, message: 'Existing schema preserved.' };
    }

    console.log('[DB Init] Tables missing; creating schema in MySQL...');

    await conn.query(`
      CREATE TABLE IF NOT EXISTS parking_slots (
        slot_id VARCHAR(20) PRIMARY KEY,
        slot_type ENUM('Car', 'Bike', 'Electric Vehicle') NOT NULL,
        distance_from_entrance INT NOT NULL CHECK (distance_from_entrance > 0),
        status ENUM('Available', 'Occupied', 'Reserved') NOT NULL DEFAULT 'Available',
        is_reserved BOOLEAN NOT NULL DEFAULT FALSE
      ) ENGINE=InnoDB
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS vehicles (
        vehicle_id INT AUTO_INCREMENT PRIMARY KEY,
        registration_number VARCHAR(30) NOT NULL,
        vehicle_type ENUM('Car', 'Bike', 'Electric Vehicle') NOT NULL,
        entry_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        exit_time DATETIME NULL,
        slot_id VARCHAR(20) NULL,
        parking_status ENUM('Parked', 'Exited') NOT NULL DEFAULT 'Parked',
        active_registration VARCHAR(30) GENERATED ALWAYS AS (
          CASE WHEN parking_status = 'Parked' THEN registration_number ELSE NULL END
        ) STORED,
        CONSTRAINT uq_active_vehicle UNIQUE (active_registration),
        CONSTRAINT fk_vehicles_slot FOREIGN KEY (slot_id)
          REFERENCES parking_slots(slot_id)
          ON UPDATE CASCADE
          ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS parking_transactions (
        transaction_id INT AUTO_INCREMENT PRIMARY KEY,
        vehicle_id INT NOT NULL,
        slot_id VARCHAR(20) NOT NULL,
        entry_time DATETIME NOT NULL,
        exit_time DATETIME NOT NULL,
        parking_duration DECIMAL(10, 2) NOT NULL CHECK (parking_duration >= 0),
        amount DECIMAL(10, 2) NOT NULL CHECK (amount >= 0),
        CONSTRAINT fk_tx_vehicle FOREIGN KEY (vehicle_id)
          REFERENCES vehicles(vehicle_id)
          ON UPDATE CASCADE
          ON DELETE RESTRICT,
        CONSTRAINT fk_tx_slot FOREIGN KEY (slot_id)
          REFERENCES parking_slots(slot_id)
          ON UPDATE CASCADE
          ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS revenue_records (
        revenue_id INT AUTO_INCREMENT PRIMARY KEY,
        transaction_id INT NOT NULL,
        amount DECIMAL(10, 2) NOT NULL CHECK (amount >= 0),
        transaction_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_revenue_tx UNIQUE (transaction_id),
        CONSTRAINT fk_rev_transaction FOREIGN KEY (transaction_id)
          REFERENCES parking_transactions(transaction_id)
          ON UPDATE CASCADE
          ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS parking_requests (
        request_id INT AUTO_INCREMENT PRIMARY KEY,
        vehicle_label VARCHAR(30) NULL,
        vehicle_type ENUM('Car', 'Bike', 'Electric Vehicle') NOT NULL,
        arrival_time VARCHAR(20) NOT NULL,
        expected_duration INT NOT NULL CHECK (expected_duration > 0),
        expected_revenue DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        required_capacity INT NOT NULL DEFAULT 1,
        request_status ENUM('Pending', 'Scheduled', 'Allocated', 'Cancelled') NOT NULL DEFAULT 'Pending'
      ) ENGINE=InnoDB
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS parking_settings (
        setting_key VARCHAR(50) PRIMARY KEY,
        setting_value VARCHAR(100) NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB
    `);

    await conn.query(`
      INSERT IGNORE INTO parking_settings (setting_key, setting_value) VALUES
      ('facility_name', 'Metro Central Smart Parking'),
      ('rate_car', '30'),
      ('rate_bike', '15'),
      ('rate_ev', '25'),
      ('min_billing_hours', '1')
    `);

    const [[{ cnt }]] = await conn.query('SELECT COUNT(*) AS cnt FROM parking_slots');
    if (Number(cnt) === 0) {
      await conn.query(`
        INSERT INTO parking_slots (slot_id, slot_type, distance_from_entrance, status, is_reserved) VALUES
        ('C1', 'Car', 5, 'Occupied', FALSE),
        ('C2', 'Car', 10, 'Available', FALSE),
        ('C3', 'Car', 15, 'Available', FALSE),
        ('C4', 'Car', 20, 'Occupied', FALSE),
        ('C5', 'Car', 25, 'Available', FALSE),
        ('C6', 'Car', 30, 'Reserved', TRUE),
        ('C7', 'Car', 35, 'Available', FALSE),
        ('C8', 'Car', 40, 'Occupied', FALSE),
        ('C9', 'Car', 45, 'Available', FALSE),
        ('C10', 'Car', 50, 'Available', FALSE),
        ('C11', 'Car', 55, 'Reserved', TRUE),
        ('C12', 'Car', 60, 'Available', FALSE),
        ('B1', 'Bike', 8, 'Occupied', FALSE),
        ('B2', 'Bike', 12, 'Available', FALSE),
        ('B3', 'Bike', 18, 'Available', FALSE),
        ('B4', 'Bike', 24, 'Available', FALSE),
        ('B5', 'Bike', 28, 'Reserved', TRUE),
        ('B6', 'Bike', 34, 'Available', FALSE),
        ('E1', 'Electric Vehicle', 14, 'Occupied', FALSE),
        ('E2', 'Electric Vehicle', 22, 'Available', FALSE),
        ('E3', 'Electric Vehicle', 32, 'Available', FALSE),
        ('E4', 'Electric Vehicle', 42, 'Available', FALSE),
        ('E5', 'Electric Vehicle', 48, 'Reserved', TRUE),
        ('E6', 'Electric Vehicle', 58, 'Available', FALSE)
      `);

      await conn.query(`
        INSERT INTO vehicles (registration_number, vehicle_type, entry_time, exit_time, slot_id, parking_status) VALUES
        ('KA01AB1234', 'Car', DATE_SUB(NOW(), INTERVAL 2 HOUR), NULL, 'C1', 'Parked'),
        ('KA05MN5678', 'Car', DATE_SUB(NOW(), INTERVAL 95 MINUTE), NULL, 'C4', 'Parked'),
        ('MH12CD4321', 'Car', DATE_SUB(NOW(), INTERVAL 45 MINUTE), NULL, 'C8', 'Parked'),
        ('KA03XY9901', 'Bike', DATE_SUB(NOW(), INTERVAL 70 MINUTE), NULL, 'B1', 'Parked'),
        ('KA02EV2026', 'Electric Vehicle', DATE_SUB(NOW(), INTERVAL 130 MINUTE), NULL, 'E1', 'Parked'),
        ('DL04PQ1122', 'Car', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 3 HOUR), 'C2', 'Exited'),
        ('TN09RS3344', 'Bike', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 2 HOUR), 'B2', 'Exited'),
        ('KA01EV7788', 'Electric Vehicle', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 4 HOUR), 'E2', 'Exited'),
        ('MH02GH5566', 'Car', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 2 HOUR), 'C3', 'Exited'),
        ('KA04JK8899', 'Car', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 2 DAY), INTERVAL 5 HOUR), 'C5', 'Exited'),
        ('KA01LM2211', 'Bike', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 2 DAY), INTERVAL 1 HOUR), 'B3', 'Exited'),
        ('AP09EV4455', 'Electric Vehicle', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 1 DAY), INTERVAL 3 HOUR), 'E3', 'Exited'),
        ('KA05OP6677', 'Car', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 1 DAY), INTERVAL 4 HOUR), 'C2', 'Exited'),
        ('KL07QR9988', 'Car', DATE_SUB(NOW(), INTERVAL 8 HOUR), DATE_SUB(NOW(), INTERVAL 6 HOUR), 'C7', 'Exited'),
        ('KA03BK1010', 'Bike', DATE_SUB(NOW(), INTERVAL 5 HOUR), DATE_SUB(NOW(), INTERVAL 3 HOUR), 'B4', 'Exited')
      `);

      await conn.query(`
        INSERT INTO parking_transactions (vehicle_id, slot_id, entry_time, exit_time, parking_duration, amount) VALUES
        (6, 'C2', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 3 HOUR), 3.00, 90.00),
        (7, 'B2', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 2 HOUR), 2.00, 30.00),
        (8, 'E2', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 4 HOUR), 4.00, 100.00),
        (9, 'C3', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 2 HOUR), 2.00, 60.00),
        (10, 'C5', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 2 DAY), INTERVAL 5 HOUR), 5.00, 150.00),
        (11, 'B3', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 2 DAY), INTERVAL 1 HOUR), 1.00, 15.00),
        (12, 'E3', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 1 DAY), INTERVAL 3 HOUR), 3.00, 75.00),
        (13, 'C2', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 1 DAY), INTERVAL 4 HOUR), 4.00, 120.00),
        (14, 'C7', DATE_SUB(NOW(), INTERVAL 8 HOUR), DATE_SUB(NOW(), INTERVAL 6 HOUR), 2.00, 60.00),
        (15, 'B4', DATE_SUB(NOW(), INTERVAL 5 HOUR), DATE_SUB(NOW(), INTERVAL 3 HOUR), 2.00, 30.00)
      `);

      await conn.query(`
        INSERT INTO revenue_records (transaction_id, amount, transaction_date)
        SELECT transaction_id, amount, exit_time FROM parking_transactions
      `);

      await conn.query(`
        INSERT INTO parking_requests (vehicle_label, vehicle_type, arrival_time, expected_duration, expected_revenue, required_capacity, request_status) VALUES
        ('REQ-101 (KA01AA1111)', 'Car', '10:45', 3, 90.00, 3, 'Pending'),
        ('REQ-102 (KA02BB2222)', 'Bike', '08:15', 2, 30.00, 2, 'Pending'),
        ('REQ-103 (KA03EV3333)', 'Electric Vehicle', '09:30', 4, 120.00, 4, 'Pending'),
        ('REQ-104 (MH04CC4444)', 'Car', '07:50', 2, 70.00, 2, 'Pending'),
        ('REQ-105 (DL05DD5555)', 'Car', '11:10', 5, 160.00, 5, 'Pending'),
        ('REQ-106 (TN06EV6666)', 'Electric Vehicle', '08:40', 3, 95.00, 3, 'Pending')
      `);
    }

    console.log('[DB Init] Schema and initial seed data ready.');
    return { initialized: true, message: 'Schema created and seeded.' };
  } finally {
    conn.release();
  }
}

module.exports = {
  pool,
  checkDatabaseConnection,
  ensureSchemaIfMissing
};
