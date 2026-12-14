const { pool } = require('../db');
const { runCppAlgorithm } = require('../services/cppRunner');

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

    const sanitized = requests.map((r, idx) => ({
      request_id: String(r.request_id || `REQ-${idx + 1}`),
      vehicle_id: String(r.vehicle_id || `VEH-${idx + 1}`),
      vehicle_type: String(r.vehicle_type || 'Car'),
      arrival_time: String(r.arrival_time || '09:00'),
      expected_duration: Math.max(1, Number(r.expected_duration || 1))
    }));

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
    const vehicleType = String(req.body.vehicle_type || 'Car').trim();
    const preference = typeof req.body.preference === 'string' ? req.body.preference.trim() : '';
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

    const sanitizedSlots = slots.map((s, idx) => ({
      slot_id: String(s.slot_id || `P${idx + 1}`),
      slot_type: String(s.slot_type || 'Car'),
      distance_from_entrance: Number(s.distance_from_entrance || 0),
      status: String(s.status || 'Available'),
      is_reserved: Boolean(s.is_reserved) || s.status === 'Reserved'
    }));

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
    if (Number.isNaN(capacity) || capacity < 0 || !Number.isInteger(capacity)) {
      return res.status(400).json({
        success: false,
        error: 'Capacity must be a non-negative integer (in slot-hours).'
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

    const sanitized = requests.map((r, idx) => {
      const dur = Math.max(1, Math.round(Number(r.expected_duration || 1)));
      const cap = Math.max(1, Math.round(Number(r.required_capacity || dur)));
      return {
        request_id: String(r.request_id || `REQ-${idx + 1}`),
        vehicle_id: String(r.vehicle_id || `VEH-${idx + 1}`),
        vehicle_type: String(r.vehicle_type || 'Car'),
        expected_duration: dur,
        expected_revenue: Math.max(0, Number(r.expected_revenue || 0)),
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

    const sanitizedVehicles = vehicles.map((v, idx) => ({
      vehicle_id: String(v.vehicle_id || `VEH-${idx + 1}`),
      vehicle_type: String(v.vehicle_type || 'Car'),
      max_distance: v.max_distance ? Math.max(0, Number(v.max_distance)) : 0
    }));

    const sanitizedSlots = slots.map((s, idx) => ({
      slot_id: String(s.slot_id || `S${idx + 1}`),
      slot_type: String(s.slot_type || 'Car'),
      distance_from_entrance: Number(s.distance_from_entrance || 0),
      status: String(s.status || 'Available'),
      is_reserved: Boolean(s.is_reserved) || s.status === 'Reserved'
    }));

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
