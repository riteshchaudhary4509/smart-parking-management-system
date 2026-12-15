const { pool } = require('../db');
const { runCppAlgorithm } = require('../services/cppRunner');

const VALID_VEHICLE_TYPES = new Set(['Car', 'Bike', 'Electric Vehicle', 'EV']);
const VALID_SLOT_STATUSES = new Set(['Available', 'Occupied', 'Reserved']);

function normalizeInputVehicleType(raw) {
  const val = String(raw || '').trim();
  const low = val.toLowerCase();
  if (low === 'car') return 'Car';
  if (low === 'bike' || low === 'two-wheeler' || low === '2-wheeler') return 'Bike';
  if (low === 'ev' || low === 'electric' || low === 'electric vehicle') return 'Electric Vehicle';
  return val;
}

/**
 * POST /api/algorithms/merge-sort
 * Executes C++ Merge Sort on incoming parking requests (or loads pending requests from DB).
 */
async function runMergeSort(req, res, next) {
  try {
    let requests = Array.isArray(req.body.requests) ? req.body.requests : [];

    if (req.body.loadFromDb) {
      const [dbRows] = await pool.query(
        'SELECT request_id, vehicle_label, vehicle_type, arrival_time, expected_duration FROM parking_requests ORDER BY request_id ASC'
      );
      requests = dbRows.map((r) => ({
        request_id: `REQ-${r.request_id}`,
        vehicle_id: r.vehicle_label || `VEH-${r.request_id}`,
        vehicle_type: r.vehicle_type,
        arrival_time: r.arrival_time,
        expected_duration: Number(r.expected_duration)
      }));
    }

    if (requests.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Please provide at least one parking request to sort.'
      });
    }
    if (requests.length > 500) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 500 parking requests allowed per Merge Sort execution.'
      });
    }

    const sanitized = requests.map((r, idx) => {
      const dur = Number(r.expected_duration || 1);
      return {
        request_id: String(r.request_id || `REQ-${idx + 1}`).slice(0, 40),
        vehicle_id: String(r.vehicle_id || `VEH-${idx + 1}`).slice(0, 40),
        vehicle_type: normalizeInputVehicleType(r.vehicle_type || 'Car'),
        arrival_time: String(r.arrival_time || '09:00').slice(0, 30),
        expected_duration: Number.isFinite(dur) ? Math.max(1, Math.min(720, Math.round(dur))) : 1
      };
    });

    const result = await runCppAlgorithm('merge_sort', { requests: sanitized });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/algorithms/greedy
 * Executes C++ Greedy Nearest Slot Allocation using either live DB slots or provided slots.
 */
async function runGreedy(req, res, next) {
  try {
    const rawType = req.body.vehicle_type || 'Car';
    const vehicleType = normalizeInputVehicleType(rawType);
    if (!VALID_VEHICLE_TYPES.has(vehicleType)) {
      return res.status(400).json({
        success: false,
        error: "Invalid vehicle_type. Must be 'Car', 'Bike', or 'Electric Vehicle'."
      });
    }

    const preference = typeof req.body.preference === 'string' ? req.body.preference.trim().slice(0, 30) : '';
    let slots = Array.isArray(req.body.slots) ? req.body.slots : null;

    if (!slots || req.body.use_live_slots) {
      const [dbSlots] = await pool.query(
        'SELECT slot_id, slot_type, distance_from_entrance, status, is_reserved FROM parking_slots ORDER BY distance_from_entrance ASC'
      );
      slots = dbSlots;
    }

    if (!slots || slots.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No parking slots provided or available for greedy evaluation.'
      });
    }
    if (slots.length > 500) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 500 parking slots allowed per Greedy evaluation.'
      });
    }

    const sanitizedSlots = slots.map((s, idx) => {
      const dist = Number(s.distance_from_entrance || 0);
      const st = VALID_SLOT_STATUSES.has(String(s.status)) ? String(s.status) : 'Available';
      return {
        slot_id: String(s.slot_id || `P${idx + 1}`).slice(0, 30),
        slot_type: normalizeInputVehicleType(s.slot_type || 'Car'),
        distance_from_entrance: Number.isFinite(dist) ? Math.max(0, Math.round(dist)) : 0,
        status: st,
        is_reserved: Boolean(s.is_reserved) || st === 'Reserved'
      };
    });

    const result = await runCppAlgorithm('greedy_allocation', {
      vehicle_type: vehicleType,
      preference,
      slots: sanitizedSlots
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/algorithms/knapsack
 * Executes C++ 0/1 Knapsack DP for revenue optimization simulation.
 */
async function runKnapsack(req, res, next) {
  try {
    const capacity = Number(req.body.capacity);
    if (Number.isNaN(capacity) || capacity < 0 || capacity > 500 || !Number.isInteger(capacity)) {
      return res.status(400).json({
        success: false,
        error: 'Capacity must be an integer between 0 and 500 (in slot-hours).'
      });
    }

    let requests = Array.isArray(req.body.requests) ? req.body.requests : [];
    if (req.body.loadFromDb) {
      const [dbRows] = await pool.query(
        'SELECT request_id, vehicle_label, vehicle_type, expected_duration, expected_revenue, required_capacity FROM parking_requests ORDER BY request_id ASC'
      );
      requests = dbRows.map((r) => ({
        request_id: `REQ-${r.request_id}`,
        vehicle_id: r.vehicle_label || `VEH-${r.request_id}`,
        vehicle_type: r.vehicle_type,
        expected_duration: Number(r.expected_duration),
        expected_revenue: Number(r.expected_revenue),
        required_capacity: Number(r.required_capacity || r.expected_duration)
      }));
    }

    if (requests.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Please provide at least one candidate parking request.'
      });
    }
    if (requests.length > 200) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 200 candidate requests allowed per 0/1 Knapsack simulation.'
      });
    }

    const sanitized = requests.map((r, idx) => {
      const dur = Number.isFinite(Number(r.expected_duration)) ? Math.max(1, Math.round(Number(r.expected_duration))) : 1;
      const cap = Number.isFinite(Number(r.required_capacity)) ? Math.max(1, Math.round(Number(r.required_capacity))) : dur;
      const rev = Number.isFinite(Number(r.expected_revenue)) ? Math.max(0, Number(r.expected_revenue)) : 0;
      return {
        request_id: String(r.request_id || `REQ-${idx + 1}`).slice(0, 40),
        vehicle_id: String(r.vehicle_id || `VEH-${idx + 1}`).slice(0, 40),
        vehicle_type: normalizeInputVehicleType(r.vehicle_type || 'Car'),
        expected_duration: dur,
        expected_revenue: rev,
        required_capacity: cap
      };
    });

    const result = await runCppAlgorithm('knapsack', {
      capacity,
      requests: sanitized
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/algorithms/backtracking
 * Executes C++ Constraint-Based Backtracking Assignment.
 */
async function runBacktracking(req, res, next) {
  try {
    const vehicles = Array.isArray(req.body.vehicles) ? req.body.vehicles : [];
    if (vehicles.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Please provide at least one vehicle for backtracking assignment.'
      });
    }
    if (vehicles.length > 15) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 15 vehicles allowed per Backtracking run to bound O(S^V) search.'
      });
    }

    let slots = Array.isArray(req.body.slots) ? req.body.slots : null;
    if (!slots || req.body.use_live_slots) {
      const [dbSlots] = await pool.query(
        'SELECT slot_id, slot_type, distance_from_entrance, status, is_reserved FROM parking_slots ORDER BY distance_from_entrance ASC'
      );
      slots = dbSlots;
    }

    if (!slots || slots.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No parking slots available for backtracking.'
      });
    }
    if (slots.length > 200) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 200 parking slots allowed per Backtracking run.'
      });
    }

    const sanitizedVehicles = vehicles.map((v, idx) => {
      const vType = normalizeInputVehicleType(v.vehicle_type || 'Car');
      const maxDist = Number(v.max_distance || 0);
      return {
        vehicle_id: String(v.vehicle_id || `VEH-${idx + 1}`).slice(0, 40),
        vehicle_type: vType,
        max_distance: Number.isFinite(maxDist) ? Math.max(0, Math.round(maxDist)) : 0
      };
    });

    for (const v of sanitizedVehicles) {
      if (!VALID_VEHICLE_TYPES.has(v.vehicle_type)) {
        return res.status(400).json({
          success: false,
          error: `Invalid vehicle_type '${v.vehicle_type}'. Must be 'Car', 'Bike', or 'Electric Vehicle'.`
        });
      }
    }

    const sanitizedSlots = slots.map((s, idx) => {
      const dist = Number(s.distance_from_entrance || 0);
      const st = VALID_SLOT_STATUSES.has(String(s.status)) ? String(s.status) : 'Available';
      return {
        slot_id: String(s.slot_id || `S${idx + 1}`).slice(0, 30),
        slot_type: normalizeInputVehicleType(s.slot_type || 'Car'),
        distance_from_entrance: Number.isFinite(dist) ? Math.max(0, Math.round(dist)) : 0,
        status: st,
        is_reserved: Boolean(s.is_reserved) || st === 'Reserved'
      };
    });

    const result = await runCppAlgorithm('backtracking', {
      vehicles: sanitizedVehicles,
      slots: sanitizedSlots
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/algorithms/sample-requests
 * Returns queued requests from MySQL parking_requests table for lab pre-fill.
 */
async function getSampleRequests(req, res, next) {
  try {
    const [rows] = await pool.query(
      'SELECT request_id, vehicle_label, vehicle_type, arrival_time, expected_duration, expected_revenue, required_capacity, request_status FROM parking_requests ORDER BY request_id ASC'
    );
    res.json({ success: true, requests: rows });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  runMergeSort,
  runGreedy,
  runKnapsack,
  runBacktracking,
  getSampleRequests
};
