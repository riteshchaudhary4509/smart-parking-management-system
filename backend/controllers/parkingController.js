const { pool } = require('../db');
const { runCppAlgorithm } = require('../services/cppRunner');

const VALID_VEHICLE_TYPES = new Set(['Car', 'Bike', 'Electric Vehicle']);

function normalizeVehicleType(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const low = raw.trim().toLowerCase();
  if (low === 'car') return 'Car';
  if (low === 'bike' || low === 'two-wheeler' || low === '2-wheeler') return 'Bike';
  if (low === 'ev' || low === 'electric' || low === 'electric vehicle') return 'Electric Vehicle';
  return raw.trim();
}

function normalizeRegistration(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

async function getSettingsMap(conn = pool) {
  const [rows] = await conn.query('SELECT setting_key, setting_value FROM parking_settings');
  const map = {
    facility_name: 'Metro Central Smart Parking',
    rate_car: 30,
    rate_bike: 15,
    rate_ev: 25,
    min_billing_hours: 1
  };
  for (const r of rows) {
    if (r.setting_key === 'facility_name') {
      map.facility_name = r.setting_value;
    } else {
      const parsed = Number(r.setting_value);
      if (!Number.isNaN(parsed)) {
        map[r.setting_key] = parsed;
      }
    }
  }
  return map;
}

function getHourlyRate(vehicleType, settings) {
  if (vehicleType === 'Car') return settings.rate_car;
  if (vehicleType === 'Bike') return settings.rate_bike;
  if (vehicleType === 'Electric Vehicle') return settings.rate_ev;
  return settings.rate_car;
}

function computeParkingBill(entryTime, exitTime, vehicleType, settings) {
  const startMs = new Date(entryTime).getTime();
  const endMs = new Date(exitTime).getTime();
  const rawMinutes = Math.max(1, Math.round((endMs - startMs) / 60000));
  const rawHours = rawMinutes / 60;
  const minHours = Math.max(1, Number(settings.min_billing_hours || 1));
  const billableHours = Math.max(minHours, Math.ceil(rawHours));
  const rate = getHourlyRate(vehicleType, settings);
  const amount = Number((billableHours * rate).toFixed(2));
  return {
    raw_minutes: rawMinutes,
    duration_hours: Number(Math.max(0.01, rawHours).toFixed(2)),
    billable_hours: billableHours,
    hourly_rate: rate,
    amount
  };
}

/**
 * GET /api/dashboard
 */
async function getDashboard(req, res, next) {
  try {
    const [[slotStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_slots,
        SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available_slots,
        SUM(CASE WHEN status = 'Occupied' THEN 1 ELSE 0 END) AS occupied_slots,
        SUM(CASE WHEN status = 'Reserved' THEN 1 ELSE 0 END) AS reserved_slots
      FROM parking_slots
    `);

    const [[vehicleStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_registered_vehicles,
        SUM(CASE WHEN parking_status = 'Parked' THEN 1 ELSE 0 END) AS currently_parked
      FROM vehicles
    `);

    const [[revStats]] = await pool.query(`
      SELECT COALESCE(SUM(amount), 0) AS total_revenue
      FROM revenue_records
    `);

    const [slotBreakdown] = await pool.query(`
      SELECT
        slot_type,
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available,
        SUM(CASE WHEN status = 'Occupied' THEN 1 ELSE 0 END) AS occupied,
        SUM(CASE WHEN status = 'Reserved' THEN 1 ELSE 0 END) AS reserved
      FROM parking_slots
      GROUP BY slot_type
      ORDER BY FIELD(slot_type, 'Car', 'Bike', 'Electric Vehicle')
    `);

    const [recentEntries] = await pool.query(`
      SELECT vehicle_id, registration_number, vehicle_type, entry_time, slot_id, parking_status
      FROM vehicles
      ORDER BY entry_time DESC
      LIMIT 6
    `);

    const [recentExits] = await pool.query(`
      SELECT
        t.transaction_id,
        v.registration_number,
        v.vehicle_type,
        t.slot_id,
        t.entry_time,
        t.exit_time,
        t.parking_duration,
        t.amount
      FROM parking_transactions t
      JOIN vehicles v ON t.vehicle_id = v.vehicle_id
      ORDER BY t.exit_time DESC
      LIMIT 6
    `);

    const [dailyRevenue] = await pool.query(`
      SELECT
        DATE(transaction_date) AS date_label,
        COALESCE(SUM(amount), 0) AS revenue,
        COUNT(*) AS transactions
      FROM revenue_records
      GROUP BY DATE(transaction_date)
      ORDER BY date_label ASC
      LIMIT 14
    `);

    const settings = await getSettingsMap();

    res.json({
      success: true,
      summary: {
        total_slots: Number(slotStats.total_slots || 0),
        available_slots: Number(slotStats.available_slots || 0),
        occupied_slots: Number(slotStats.occupied_slots || 0),
        reserved_slots: Number(slotStats.reserved_slots || 0),
        total_registered_vehicles: Number(vehicleStats.total_registered_vehicles || 0),
        currently_parked: Number(vehicleStats.currently_parked || 0),
        total_revenue: Number(revStats.total_revenue || 0)
      },
      slot_breakdown: slotBreakdown,
      daily_revenue: dailyRevenue,
      recent_entries: recentEntries,
      recent_exits: recentExits,
      settings
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/parking-slots
 */
async function getParkingSlots(req, res, next) {
  try {
    const { status, type } = req.query;
    const conditions = [];
    const params = [];

    if (status && ['Available', 'Occupied', 'Reserved'].includes(status)) {
      conditions.push('ps.status = ?');
      params.push(status);
    }
    if (type) {
      const normalized = normalizeVehicleType(type);
      if (VALID_VEHICLE_TYPES.has(normalized)) {
        conditions.push('ps.slot_type = ?');
        params.push(normalized);
      }
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [slots] = await pool.query(
      `
      SELECT
        ps.slot_id,
        ps.slot_type,
        ps.distance_from_entrance,
        ps.status,
        ps.is_reserved,
        v.vehicle_id AS active_vehicle_id,
        v.registration_number AS active_registration,
        v.vehicle_type AS active_vehicle_type,
        v.entry_time AS active_entry_time
      FROM parking_slots ps
      LEFT JOIN vehicles v
        ON ps.slot_id = v.slot_id AND v.parking_status = 'Parked'
      ${whereClause}
      ORDER BY ps.distance_from_entrance ASC, ps.slot_id ASC
      `,
      params
    );

    res.json({
      success: true,
      count: slots.length,
      slots
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/parking-slots/:slotId/reserve
 * Allows toggling reservation status on an Available/Reserved slot.
 */
async function toggleSlotReservation(req, res, next) {
  try {
    const { slotId } = req.params;
    const [rows] = await pool.query('SELECT * FROM parking_slots WHERE slot_id = ?', [slotId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: `Slot '${slotId}' not found.` });
    }

    const slot = rows[0];
    if (slot.status === 'Occupied') {
      return res.status(409).json({
        success: false,
        error: `Slot '${slotId}' is currently Occupied and cannot change reservation status.`
      });
    }

    const nextReserved = !Boolean(slot.is_reserved);
    const nextStatus = nextReserved ? 'Reserved' : 'Available';

    await pool.query(
      'UPDATE parking_slots SET status = ?, is_reserved = ? WHERE slot_id = ?',
      [nextStatus, nextReserved, slotId]
    );

    res.json({
      success: true,
      message: `Slot ${slotId} marked as ${nextStatus}.`,
      slot: {
        slot_id: slotId,
        status: nextStatus,
        is_reserved: nextReserved
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/vehicles/entry
 * Validates vehicle -> checks duplicate active entry -> fetches slots ->
 * runs C++ Greedy Algorithm -> inserts vehicle & updates slot inside MySQL transaction.
 */
async function registerVehicleEntry(req, res, next) {
  const regNum = normalizeRegistration(req.body.registration_number);
  const vehicleType = normalizeVehicleType(req.body.vehicle_type);
  const preference = typeof req.body.preference === 'string' ? req.body.preference.trim() : '';

  // Validation
  if (!regNum || regNum.length < 4 || regNum.length > 20 || !/^[A-Z0-9-]+$/.test(regNum)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid registration number. Use 4-20 alphanumeric characters (e.g., KA01AB1234).'
    });
  }
  if (!VALID_VEHICLE_TYPES.has(vehicleType)) {
    return res.status(400).json({
      success: false,
      error: "Invalid vehicle type. Must be 'Car', 'Bike', or 'Electric Vehicle'."
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    // 1. Check duplicate active vehicle
    const [existing] = await conn.query(
      "SELECT vehicle_id, slot_id, entry_time FROM vehicles WHERE registration_number = ? AND parking_status = 'Parked' FOR UPDATE",
      [regNum]
    );
    if (existing.length > 0) {
      await conn.rollback();
      return res.status(409).json({
        success: false,
        error: `Vehicle ${regNum} is already parked in slot ${existing[0].slot_id}.`
      });
    }

    // 2. Lock and retrieve slots for Greedy Algorithm
    const [slots] = await conn.query(
      'SELECT slot_id, slot_type, distance_from_entrance, status, is_reserved FROM parking_slots ORDER BY distance_from_entrance ASC FOR UPDATE'
    );

    // 3. Execute C++ Greedy Nearest Available Slot Algorithm
    const greedyResult = await runCppAlgorithm('greedy_allocation', {
      vehicle_type: vehicleType,
      preference,
      slots: slots.map((s) => ({
        slot_id: s.slot_id,
        slot_type: s.slot_type,
        distance_from_entrance: Number(s.distance_from_entrance),
        status: s.status,
        is_reserved: Boolean(s.is_reserved)
      }))
    });

    if (!greedyResult.success || !greedyResult.selected_slot) {
      await conn.rollback();
      return res.status(404).json({
        success: false,
        error: greedyResult.reason || `No suitable available parking slot found for ${vehicleType}.`,
        algorithm_result: greedyResult
      });
    }

    const chosenSlot = greedyResult.selected_slot;

    // 4. Insert vehicle record and update parking slot
    const entryTime = new Date();
    const [insertResult] = await conn.query(
      `INSERT INTO vehicles (registration_number, vehicle_type, entry_time, slot_id, parking_status)
       VALUES (?, ?, ?, ?, 'Parked')`,
      [regNum, vehicleType, entryTime, chosenSlot.slot_id]
    );

    await conn.query(
      "UPDATE parking_slots SET status = 'Occupied' WHERE slot_id = ?",
      [chosenSlot.slot_id]
    );

    await conn.commit();

    res.status(201).json({
      success: true,
      message: `Vehicle ${regNum} allocated to nearest compatible slot ${chosenSlot.slot_id} (${chosenSlot.distance_from_entrance}m).`,
      vehicle: {
        vehicle_id: insertResult.insertId,
        registration_number: regNum,
        vehicle_type: vehicleType,
        entry_time: entryTime.toISOString(),
        slot_id: chosenSlot.slot_id,
        distance_from_entrance: chosenSlot.distance_from_entrance,
        parking_status: 'Parked'
      },
      algorithm_result: greedyResult
    });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    if (err && err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        error: `Vehicle ${regNum} is already currently parked.`
      });
    }
    next(err);
  } finally {
    if (conn) conn.release();
  }
}

/**
 * GET /api/vehicles/:registrationNumber
 * Looks up currently parked vehicle (or returns recent status) and computes live preview bill.
 */
async function getVehicleByRegistration(req, res, next) {
  try {
    const regNum = normalizeRegistration(req.params.registrationNumber);
    if (!regNum) {
      return res.status(400).json({ success: false, error: 'Registration number is required.' });
    }

    const [activeRows] = await pool.query(
      `
      SELECT
        v.vehicle_id,
        v.registration_number,
        v.vehicle_type,
        v.entry_time,
        v.slot_id,
        v.parking_status,
        ps.slot_type,
        ps.distance_from_entrance
      FROM vehicles v
      LEFT JOIN parking_slots ps ON v.slot_id = ps.slot_id
      WHERE v.registration_number = ? AND v.parking_status = 'Parked'
      LIMIT 1
      `,
      [regNum]
    );

    if (activeRows.length === 0) {
      return res.status(404).json({
        success: false,
        error: `No currently parked vehicle found with registration '${regNum}'.`
      });
    }

    const vehicle = activeRows[0];
    const settings = await getSettingsMap();
    const now = new Date();
    const billing = computeParkingBill(vehicle.entry_time, now, vehicle.vehicle_type, settings);

    res.json({
      success: true,
      vehicle: {
        ...vehicle,
        preview_exit_time: now.toISOString(),
        billing
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/vehicles
 * Lists currently parked vehicles (useful for quick-select dropdown on Exit page).
 */
async function getActiveVehicles(req, res, next) {
  try {
    const [rows] = await pool.query(`
      SELECT
        v.vehicle_id,
        v.registration_number,
        v.vehicle_type,
        v.entry_time,
        v.slot_id,
        ps.distance_from_entrance
      FROM vehicles v
      LEFT JOIN parking_slots ps ON v.slot_id = ps.slot_id
      WHERE v.parking_status = 'Parked'
      ORDER BY v.entry_time DESC
    `);

    res.json({ success: true, vehicles: rows });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/vehicles/exit
 * Completes vehicle exit, computes charges using configurable hourly rates (min 1 hr),
 * frees slot, writes parking_transactions & revenue_records in a transaction.
 */
async function registerVehicleExit(req, res, next) {
  const regNum = normalizeRegistration(req.body.registration_number);
  if (!regNum) {
    return res.status(400).json({
      success: false,
      error: 'Registration number is required to process vehicle exit.'
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.query(
      "SELECT * FROM vehicles WHERE registration_number = ? AND parking_status = 'Parked' FOR UPDATE",
      [regNum]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({
        success: false,
        error: `No active parked record found for registration '${regNum}'.`
      });
    }

    const vehicle = rows[0];
    const exitTime = new Date();
    const settings = await getSettingsMap(conn);
    const billing = computeParkingBill(vehicle.entry_time, exitTime, vehicle.vehicle_type, settings);

    // 1. Update vehicle record as Exited
    await conn.query(
      "UPDATE vehicles SET exit_time = ?, parking_status = 'Exited' WHERE vehicle_id = ?",
      [exitTime, vehicle.vehicle_id]
    );

    // 2. Mark parking slot as Available (respecting is_reserved flag if it wasn't reserved)
    if (vehicle.slot_id) {
      await conn.query(
        "UPDATE parking_slots SET status = CASE WHEN is_reserved = TRUE THEN 'Reserved' ELSE 'Available' END WHERE slot_id = ?",
        [vehicle.slot_id]
      );
    }

    // 3. Record parking transaction
    const [txResult] = await conn.query(
      `INSERT INTO parking_transactions (vehicle_id, slot_id, entry_time, exit_time, parking_duration, amount)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        vehicle.vehicle_id,
        vehicle.slot_id,
        vehicle.entry_time,
        exitTime,
        billing.billable_hours,
        billing.amount
      ]
    );

    // 4. Record revenue entry
    await conn.query(
      `INSERT INTO revenue_records (transaction_id, amount, transaction_date)
       VALUES (?, ?, ?)`,
      [txResult.insertId, billing.amount, exitTime]
    );

    await conn.commit();

    res.json({
      success: true,
      message: `Vehicle ${regNum} exited from slot ${vehicle.slot_id}. Total charge: ₹${billing.amount}.`,
      receipt: {
        transaction_id: txResult.insertId,
        vehicle_id: vehicle.vehicle_id,
        registration_number: regNum,
        vehicle_type: vehicle.vehicle_type,
        slot_id: vehicle.slot_id,
        entry_time: new Date(vehicle.entry_time).toISOString(),
        exit_time: exitTime.toISOString(),
        ...billing
      }
    });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    next(err);
  } finally {
    if (conn) conn.release();
  }
}

/**
 * GET /api/parking-history
 */
async function getParkingHistory(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(v.registration_number LIKE ? OR v.slot_id LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (status && ['Parked', 'Exited'].includes(status)) {
      conditions.push('v.parking_status = ?');
      params.push(status);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `
      SELECT
        v.vehicle_id,
        v.registration_number,
        v.vehicle_type,
        v.slot_id,
        v.entry_time,
        v.exit_time,
        v.parking_status,
        t.transaction_id,
        t.parking_duration,
        t.amount
      FROM vehicles v
      LEFT JOIN parking_transactions t ON v.vehicle_id = t.vehicle_id
      ${where}
      ORDER BY v.entry_time DESC
      LIMIT 200
      `,
      params
    );

    res.json({
      success: true,
      count: rows.length,
      history: rows
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/revenue
 */
async function getRevenueReports(req, res, next) {
  try {
    const [[totals]] = await pool.query(`
      SELECT
        COUNT(DISTINCT t.transaction_id) AS completed_sessions,
        COALESCE(SUM(t.amount), 0) AS total_revenue,
        COALESCE(AVG(t.amount), 0) AS avg_revenue_per_vehicle,
        COALESCE(AVG(t.parking_duration), 0) AS avg_duration_hours
      FROM parking_transactions t
    `);

    const [[occupancy]] = await pool.query(`
      SELECT
        COUNT(*) AS total_slots,
        SUM(CASE WHEN status = 'Occupied' THEN 1 ELSE 0 END) AS occupied_slots,
        SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available_slots,
        SUM(CASE WHEN status = 'Reserved' THEN 1 ELSE 0 END) AS reserved_slots
      FROM parking_slots
    `);

    const [[totalVehiclesRow]] = await pool.query('SELECT COUNT(*) AS total_vehicles FROM vehicles');

    const [dailyStats] = await pool.query(`
      SELECT
        DATE(transaction_date) AS date,
        COUNT(*) AS vehicles_count,
        COALESCE(SUM(amount), 0) AS revenue
      FROM revenue_records
      GROUP BY DATE(transaction_date)
      ORDER BY date ASC
    `);

    const [categoryStats] = await pool.query(`
      SELECT
        v.vehicle_type,
        COUNT(v.vehicle_id) AS total_vehicles,
        COUNT(t.transaction_id) AS completed_transactions,
        COALESCE(SUM(t.amount), 0) AS revenue
      FROM vehicles v
      LEFT JOIN parking_transactions t ON v.vehicle_id = t.vehicle_id
      GROUP BY v.vehicle_type
      ORDER BY FIELD(v.vehicle_type, 'Car', 'Bike', 'Electric Vehicle')
    `);

    const [topSlots] = await pool.query(`
      SELECT
        ps.slot_id,
        ps.slot_type,
        ps.distance_from_entrance,
        ps.status,
        COUNT(v.vehicle_id) AS usage_count,
        COALESCE(SUM(t.amount), 0) AS revenue_generated
      FROM parking_slots ps
      LEFT JOIN vehicles v ON ps.slot_id = v.slot_id
      LEFT JOIN parking_transactions t ON v.vehicle_id = t.vehicle_id
      GROUP BY ps.slot_id, ps.slot_type, ps.distance_from_entrance, ps.status
      ORDER BY usage_count DESC, ps.distance_from_entrance ASC
      LIMIT 10
    `);

    const totalSlots = Number(occupancy.total_slots || 0);
    const occupiedSlots = Number(occupancy.occupied_slots || 0);
    const occupancyPct = totalSlots > 0 ? Number(((occupiedSlots / totalSlots) * 100).toFixed(1)) : 0;

    res.json({
      success: true,
      summary: {
        total_vehicles_parked: Number(totalVehiclesRow.total_vehicles || 0),
        completed_sessions: Number(totals.completed_sessions || 0),
        total_revenue: Number(totals.total_revenue || 0),
        avg_revenue_per_vehicle: Number(Number(totals.avg_revenue_per_vehicle || 0).toFixed(2)),
        avg_duration_hours: Number(Number(totals.avg_duration_hours || 0).toFixed(2)),
        occupancy_percentage: occupancyPct,
        total_slots: totalSlots,
        occupied_slots: occupiedSlots,
        available_slots: Number(occupancy.available_slots || 0),
        reserved_slots: Number(occupancy.reserved_slots || 0)
      },
      daily_stats: dailyStats,
      category_stats: categoryStats,
      top_slots: topSlots
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/settings
 */
async function getSettings(req, res, next) {
  try {
    const settings = await getSettingsMap();
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/settings
 */
async function updateSettings(req, res, next) {
  try {
    const { facility_name, rate_car, rate_bike, rate_ev, min_billing_hours } = req.body;

    const updates = [];
    if (typeof facility_name === 'string' && facility_name.trim().length > 0) {
      updates.push(['facility_name', facility_name.trim().slice(0, 90)]);
    }

    const numericFields = [
      ['rate_car', rate_car, 1, 10000],
      ['rate_bike', rate_bike, 1, 10000],
      ['rate_ev', rate_ev, 1, 10000],
      ['min_billing_hours', min_billing_hours, 1, 24]
    ];

    for (const [key, val, min, max] of numericFields) {
      if (val !== undefined && val !== null && val !== '') {
        const num = Number(val);
        if (Number.isNaN(num) || num < min || num > max) {
          return res.status(400).json({
            success: false,
            error: `Invalid value for ${key}. Must be between ${min} and ${max}.`
          });
        }
        updates.push([key, String(num)]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid settings provided.' });
    }

    for (const [key, value] of updates) {
      await pool.query(
        `INSERT INTO parking_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, value]
      );
    }

    const settings = await getSettingsMap();
    res.json({ success: true, message: 'Settings updated successfully.', settings });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  getParkingSlots,
  toggleSlotReservation,
  registerVehicleEntry,
  getVehicleByRegistration,
  getActiveVehicles,
  registerVehicleExit,
  getParkingHistory,
  getRevenueReports,
  getSettings,
  updateSettings
};
