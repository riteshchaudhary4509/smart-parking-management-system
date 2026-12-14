-- =============================================================================
-- SMART PARKING MANAGEMENT SYSTEM - MySQL Database Schema & Seed Data
-- Database: smart_parking_db
-- =============================================================================

CREATE DATABASE IF NOT EXISTS smart_parking_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE smart_parking_db;

-- Drop tables in reverse dependency order for clean re-initialization
DROP TABLE IF EXISTS revenue_records;
DROP TABLE IF EXISTS parking_transactions;
DROP TABLE IF EXISTS vehicles;
DROP TABLE IF EXISTS parking_requests;
DROP TABLE IF EXISTS parking_slots;
DROP TABLE IF EXISTS parking_settings;

-- =============================================================================
-- 1. parking_slots
-- Stores physical parking slots, type compatibility, distance, and status.
-- =============================================================================
CREATE TABLE parking_slots (
    slot_id VARCHAR(20) PRIMARY KEY,
    slot_type ENUM('Car', 'Bike', 'Electric Vehicle') NOT NULL,
    distance_from_entrance INT NOT NULL CHECK (distance_from_entrance > 0),
    status ENUM('Available', 'Occupied', 'Reserved') NOT NULL DEFAULT 'Available',
    is_reserved BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_reserved_status CHECK (
        (is_reserved = TRUE AND status IN ('Reserved', 'Occupied')) OR (is_reserved = FALSE)
    )
) ENGINE=InnoDB;

CREATE INDEX idx_slots_lookup ON parking_slots (status, slot_type, distance_from_entrance);

-- =============================================================================
-- 2. vehicles
-- Stores active and exited vehicles.
-- Generated column `active_registration` enforces uniqueness ONLY for currently
-- parked vehicles, preventing duplicate active vehicle entries while allowing
-- repeat visits after exit.
-- =============================================================================
CREATE TABLE vehicles (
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
) ENGINE=InnoDB;

CREATE INDEX idx_vehicles_reg ON vehicles (registration_number, parking_status);

-- =============================================================================
-- 3. parking_transactions
-- Completed parking sessions with duration and billed amount.
-- =============================================================================
CREATE TABLE parking_transactions (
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
) ENGINE=InnoDB;

CREATE INDEX idx_tx_exit_time ON parking_transactions (exit_time);

-- =============================================================================
-- 4. revenue_records
-- Financial ledger linked to parking transactions.
-- =============================================================================
CREATE TABLE revenue_records (
    revenue_id INT AUTO_INCREMENT PRIMARY KEY,
    transaction_id INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL CHECK (amount >= 0),
    transaction_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_revenue_tx UNIQUE (transaction_id),
    CONSTRAINT fk_rev_transaction FOREIGN KEY (transaction_id)
        REFERENCES parking_transactions(transaction_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE INDEX idx_rev_date ON revenue_records (transaction_date);

-- =============================================================================
-- 5. parking_requests
-- Candidate/queued parking requests used for scheduling & optimization demos.
-- =============================================================================
CREATE TABLE parking_requests (
    request_id INT AUTO_INCREMENT PRIMARY KEY,
    vehicle_label VARCHAR(30) NULL,
    vehicle_type ENUM('Car', 'Bike', 'Electric Vehicle') NOT NULL,
    arrival_time VARCHAR(20) NOT NULL,
    expected_duration INT NOT NULL CHECK (expected_duration > 0),
    expected_revenue DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    required_capacity INT NOT NULL DEFAULT 1,
    request_status ENUM('Pending', 'Scheduled', 'Allocated', 'Cancelled') NOT NULL DEFAULT 'Pending'
) ENGINE=InnoDB;

-- =============================================================================
-- 6. parking_settings
-- Configurable hourly billing rates and system settings.
-- =============================================================================
CREATE TABLE parking_settings (
    setting_key VARCHAR(50) PRIMARY KEY,
    setting_value VARCHAR(100) NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =============================================================================
-- SAMPLE SEED DATA
-- =============================================================================

INSERT INTO parking_settings (setting_key, setting_value) VALUES
('facility_name', 'Metro Central Smart Parking'),
('rate_car', '30'),
('rate_bike', '15'),
('rate_ev', '25'),
('min_billing_hours', '1');

-- 24 Parking Slots across Car (C), Bike (B), and Electric Vehicle (E) zones
-- Distances range from 5m to 65m from the main entrance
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
('E6', 'Electric Vehicle', 58, 'Available', FALSE);

-- Currently Parked Vehicles (matching the 5 Occupied slots: C1, C4, C8, B1, E1)
INSERT INTO vehicles (registration_number, vehicle_type, entry_time, exit_time, slot_id, parking_status) VALUES
('KA01AB1234', 'Car', DATE_SUB(NOW(), INTERVAL 2 HOUR), NULL, 'C1', 'Parked'),
('KA05MN5678', 'Car', DATE_SUB(NOW(), INTERVAL 95 MINUTE), NULL, 'C4', 'Parked'),
('MH12CD4321', 'Car', DATE_SUB(NOW(), INTERVAL 45 MINUTE), NULL, 'C8', 'Parked'),
('KA03XY9901', 'Bike', DATE_SUB(NOW(), INTERVAL 70 MINUTE), NULL, 'B1', 'Parked'),
('KA02EV2026', 'Electric Vehicle', DATE_SUB(NOW(), INTERVAL 130 MINUTE), NULL, 'E1', 'Parked');

-- Historical Exited Vehicles (for realistic history & revenue charts)
INSERT INTO vehicles (registration_number, vehicle_type, entry_time, exit_time, slot_id, parking_status) VALUES
('DL04PQ1122', 'Car', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 3 HOUR), 'C2', 'Exited'),
('TN09RS3344', 'Bike', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 2 HOUR), 'B2', 'Exited'),
('KA01EV7788', 'Electric Vehicle', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 4 HOUR), 'E2', 'Exited'),
('MH02GH5566', 'Car', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 2 HOUR), 'C3', 'Exited'),
('KA04JK8899', 'Car', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 2 DAY), INTERVAL 5 HOUR), 'C5', 'Exited'),
('KA01LM2211', 'Bike', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 2 DAY), INTERVAL 1 HOUR), 'B3', 'Exited'),
('AP09EV4455', 'Electric Vehicle', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 1 DAY), INTERVAL 3 HOUR), 'E3', 'Exited'),
('KA05OP6677', 'Car', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 1 DAY), INTERVAL 4 HOUR), 'C2', 'Exited'),
('KL07QR9988', 'Car', DATE_SUB(NOW(), INTERVAL 8 HOUR), DATE_SUB(NOW(), INTERVAL 6 HOUR), 'C7', 'Exited'),
('KA03BK1010', 'Bike', DATE_SUB(NOW(), INTERVAL 5 HOUR), DATE_SUB(NOW(), INTERVAL 3 HOUR), 'B4', 'Exited');

-- Transactions for the 10 exited vehicles (vehicle_id 6..15)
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
(15, 'B4', DATE_SUB(NOW(), INTERVAL 5 HOUR), DATE_SUB(NOW(), INTERVAL 3 HOUR), 2.00, 30.00);

-- Revenue Ledger matching the 10 transactions
INSERT INTO revenue_records (transaction_id, amount, transaction_date)
SELECT transaction_id, amount, exit_time FROM parking_transactions;

-- Sample queued parking requests for DAA Algorithm Lab demonstrations
INSERT INTO parking_requests (vehicle_label, vehicle_type, arrival_time, expected_duration, expected_revenue, required_capacity, request_status) VALUES
('REQ-101 (KA01AA1111)', 'Car', '10:45', 3, 90.00, 3, 'Pending'),
('REQ-102 (KA02BB2222)', 'Bike', '08:15', 2, 30.00, 2, 'Pending'),
('REQ-103 (KA03EV3333)', 'Electric Vehicle', '09:30', 4, 120.00, 4, 'Pending'),
('REQ-104 (MH04CC4444)', 'Car', '07:50', 2, 70.00, 2, 'Pending'),
('REQ-105 (DL05DD5555)', 'Car', '11:10', 5, 160.00, 5, 'Pending'),
('REQ-106 (TN06EV6666)', 'Electric Vehicle', '08:40', 3, 95.00, 3, 'Pending');
