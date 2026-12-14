const express = require('express');
const router = express.Router();
const { checkDatabaseConnection } = require('../db');
const parkingController = require('../controllers/parkingController');
const algorithmController = require('../controllers/algorithmController');

// Health & DB Check
router.get('/health', async (req, res) => {
  try {
    const dbStatus = await checkDatabaseConnection();
    res.json({ success: true, server: 'online', ...dbStatus });
  } catch (err) {
    res.status(503).json({
      success: false,
      server: 'online',
      connected: false,
      error: `Database connection failed: ${err.message}`
    });
  }
});

// Core Parking Management Endpoints
router.get('/dashboard', parkingController.getDashboard);
router.get('/parking-slots', parkingController.getParkingSlots);
router.patch('/parking-slots/:slotId/reserve', parkingController.toggleSlotReservation);

router.post('/vehicles/entry', parkingController.registerVehicleEntry);
router.post('/vehicles/exit', parkingController.registerVehicleExit);
router.get('/vehicles', parkingController.getActiveVehicles);
router.get('/vehicles/:registrationNumber', parkingController.getVehicleByRegistration);

router.get('/parking-history', parkingController.getParkingHistory);
router.get('/revenue', parkingController.getRevenueReports);

router.get('/settings', parkingController.getSettings);
router.put('/settings', parkingController.updateSettings);

// DAA C++ Algorithm Endpoints
router.get('/algorithms/sample-requests', algorithmController.getSampleRequests);
router.post('/algorithms/merge-sort', algorithmController.runMergeSort);
router.post('/algorithms/greedy', algorithmController.runGreedy);
router.post('/algorithms/knapsack', algorithmController.runKnapsack);
router.post('/algorithms/backtracking', algorithmController.runBacktracking);

module.exports = router;
