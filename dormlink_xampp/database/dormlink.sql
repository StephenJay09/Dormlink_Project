-- =====================================================================
-- DORMLINK: Integrated Dormitory Management and Student Accommodation System
-- IT353A · BSIT 3C · Group 1 - DYNAMITE
-- Database Schema & Seed Data for XAMPP / MySQL / MariaDB (phpMyAdmin)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `dormlink_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `dormlink_db`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TRIGGER IF EXISTS `trg_payments_immutable_receipt`;
DROP TRIGGER IF EXISTS `trg_payments_no_delete`;

DROP TABLE IF EXISTS `notifications`;
DROP TABLE IF EXISTS `rule_violations`;
DROP TABLE IF EXISTS `announcements`;
DROP TABLE IF EXISTS `visitors`;
DROP TABLE IF EXISTS `maintenance_requests`;
DROP TABLE IF EXISTS `payments`;
DROP TABLE IF EXISTS `payment_proofs`;
DROP TABLE IF EXISTS `bills`;
DROP TABLE IF EXISTS `occupancies`;
DROP TABLE IF EXISTS `applications`;
DROP TABLE IF EXISTS `rooms`;
DROP TABLE IF EXISTS `activity_logs`;
DROP TABLE IF EXISTS `password_resets`;
DROP TABLE IF EXISTS `users`;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- 1. Users (FR-01 to FR-08, BR-09)
-- ---------------------------------------------------------------------
CREATE TABLE `users` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(60) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `student_id_number` VARCHAR(40) NULL UNIQUE,
  `phone` VARCHAR(30) NULL,
  `role` ENUM('admin','manager','student','maintenance') NOT NULL,
  `status` ENUM('active','inactive') NOT NULL DEFAULT 'active',
  `failed_attempts` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `locked_until` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. Password Resets (FR-09)
-- ---------------------------------------------------------------------
CREATE TABLE `password_resets` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED NOT NULL,
  `token` VARCHAR(100) NOT NULL UNIQUE,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_pw_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. System Activity / Audit Logs (FR-11)
-- ---------------------------------------------------------------------
CREATE TABLE `activity_logs` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED NULL,
  `user_name` VARCHAR(120) NOT NULL,
  `user_role` VARCHAR(30) NULL,
  `action` VARCHAR(60) NOT NULL,
  `entity_type` VARCHAR(40) NULL,
  `entity_id` INT UNSIGNED NULL,
  `details` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_log_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. Rooms (FR-12 to FR-16, BR-01, BR-04)
-- ---------------------------------------------------------------------
CREATE TABLE `rooms` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `building` VARCHAR(80) NOT NULL,
  `room_number` VARCHAR(20) NOT NULL,
  `room_type` ENUM('Single','Double','Quad','Dormitory') NOT NULL,
  `bed_capacity` TINYINT UNSIGNED NOT NULL,
  `monthly_rate` DECIMAL(10,2) NOT NULL,
  `status` ENUM('Available','Full','Under Maintenance') NOT NULL DEFAULT 'Available',
  `floor` VARCHAR(40) NULL,
  `description` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_building_room` (`building`, `room_number`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. Dorm Applications (FR-17 to FR-24, BR-01 to BR-05)
-- ---------------------------------------------------------------------
CREATE TABLE `applications` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `student_id` INT UNSIGNED NOT NULL,
  `preferred_room_type` ENUM('Single','Double','Quad','Dormitory') NOT NULL,
  `intended_start_date` DATE NOT NULL,
  `intended_end_date` DATE NOT NULL,
  `notes` TEXT NULL,
  `school_id_file` VARCHAR(255) NULL,
  `school_id_name` VARCHAR(255) NULL,
  `coe_file` VARCHAR(255) NULL,
  `coe_name` VARCHAR(255) NULL,
  `status` ENUM('Pending','Approved','Rejected','Cancelled') NOT NULL DEFAULT 'Pending',
  `assigned_room_id` INT UNSIGNED NULL,
  `rejection_reason` TEXT NULL,
  `reviewed_by` INT UNSIGNED NULL,
  `reviewed_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_app_student` FOREIGN KEY (`student_id`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_app_room` FOREIGN KEY (`assigned_room_id`) REFERENCES `rooms`(`id`),
  CONSTRAINT `fk_app_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. Occupancies (FR-25 to FR-29, BR-01, BR-05, BR-08)
-- ---------------------------------------------------------------------
CREATE TABLE `occupancies` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `student_id` INT UNSIGNED NOT NULL,
  `application_id` INT UNSIGNED NOT NULL,
  `room_id` INT UNSIGNED NOT NULL,
  `check_in_date` DATE NULL,
  `check_out_date` DATE NULL,
  `status` ENUM('Assigned','Checked In','Checked Out') NOT NULL DEFAULT 'Assigned',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_occ_student` FOREIGN KEY (`student_id`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_occ_app` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`),
  CONSTRAINT `fk_occ_room` FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. Monthly Bills (FR-30, FR-31, FR-36, BR-06, BR-07, BR-08)
-- ---------------------------------------------------------------------
CREATE TABLE `bills` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `student_id` INT UNSIGNED NOT NULL,
  `occupancy_id` INT UNSIGNED NULL,
  `room_id` INT UNSIGNED NOT NULL,
  `billing_month` CHAR(7) NOT NULL, -- YYYY-MM
  `amount_due` DECIMAL(10,2) NOT NULL,
  `due_date` DATE NOT NULL,
  `status` ENUM('Unpaid','Partial','Paid','Overdue') NOT NULL DEFAULT 'Unpaid',
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_student_billing_month` (`student_id`, `billing_month`), -- BR-06
  CONSTRAINT `fk_bill_student` FOREIGN KEY (`student_id`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_bill_occ` FOREIGN KEY (`occupancy_id`) REFERENCES `occupancies`(`id`),
  CONSTRAINT `fk_bill_room` FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`),
  CONSTRAINT `fk_bill_creator` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8. Payment Proofs (FR-32, FR-33)
-- ---------------------------------------------------------------------
CREATE TABLE `payment_proofs` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `bill_id` INT UNSIGNED NOT NULL,
  `student_id` INT UNSIGNED NOT NULL,
  `file_path` VARCHAR(255) NOT NULL,
  `original_name` VARCHAR(255) NOT NULL,
  `reference_note` VARCHAR(120) NULL,
  `claimed_amount` DECIMAL(10,2) NULL,
  `payment_method` VARCHAR(50) NULL,
  `status` ENUM('Pending','Verified','Rejected') NOT NULL DEFAULT 'Pending',
  `review_note` TEXT NULL,
  `reviewed_by` INT UNSIGNED NULL,
  `reviewed_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_proof_bill` FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`),
  CONSTRAINT `fk_proof_student` FOREIGN KEY (`student_id`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_proof_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 9. Payments & Immutable Receipts (FR-34, FR-35, FR-37, BR-07, BR-12)
-- ---------------------------------------------------------------------
CREATE TABLE `payments` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `bill_id` INT UNSIGNED NOT NULL,
  `student_id` INT UNSIGNED NOT NULL,
  `proof_id` INT UNSIGNED NULL,
  `amount` DECIMAL(10,2) NOT NULL,
  `payment_date` DATE NOT NULL,
  `payment_method` VARCHAR(50) NOT NULL,
  `receipt_number` VARCHAR(40) NOT NULL UNIQUE, -- BR-12
  `reference_number` VARCHAR(100) NULL,
  `notes` TEXT NULL,
  `recorded_by` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_pay_bill` FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`),
  CONSTRAINT `fk_pay_student` FOREIGN KEY (`student_id`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_pay_proof` FOREIGN KEY (`proof_id`) REFERENCES `payment_proofs`(`id`),
  CONSTRAINT `fk_pay_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- BR-12: Database-level triggers preventing editing or deleting receipt numbers
DELIMITER $$
CREATE TRIGGER `trg_payments_immutable_receipt`
BEFORE UPDATE ON `payments`
FOR EACH ROW
BEGIN
  IF NEW.receipt_number <> OLD.receipt_number THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'BR-12: Receipt numbers cannot be edited after generation.';
  END IF;
END$$

CREATE TRIGGER `trg_payments_no_delete`
BEFORE DELETE ON `payments`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'BR-12: Recorded payments and receipt numbers cannot be deleted.';
END$$
DELIMITER ;

-- ---------------------------------------------------------------------
-- 10. Maintenance Requests (FR-38 to FR-42, BR-10)
-- ---------------------------------------------------------------------
CREATE TABLE `maintenance_requests` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `student_id` INT UNSIGNED NOT NULL,
  `room_id` INT UNSIGNED NULL,
  `category` ENUM('Electrical','Plumbing','Furniture','Appliance','Air Conditioning','Internet/Wi-Fi','Safety/Lock','Other') NOT NULL,
  `description` TEXT NOT NULL,
  `photo_file` VARCHAR(255) NULL,
  `photo_name` VARCHAR(255) NULL,
  `priority` ENUM('Low','Normal','High','Urgent') NOT NULL DEFAULT 'Normal',
  `status` ENUM('Open','Assigned','In Progress','Completed') NOT NULL DEFAULT 'Open',
  `assigned_to` INT UNSIGNED NULL,
  `assigned_by` INT UNSIGNED NULL,
  `assigned_at` DATETIME NULL,
  `staff_notes` TEXT NULL,
  `completed_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_maint_student` FOREIGN KEY (`student_id`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_maint_room` FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`),
  CONSTRAINT `fk_maint_assigned` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_maint_assigner` FOREIGN KEY (`assigned_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 11. Visitors Log (FR-43, FR-44, BR-11)
-- ---------------------------------------------------------------------
CREATE TABLE `visitors` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `visitor_name` VARCHAR(120) NOT NULL,
  `purpose` VARCHAR(200) NULL,
  `contact_number` VARCHAR(40) NULL,
  `resident_id` INT UNSIGNED NOT NULL,
  `room_id` INT UNSIGNED NULL,
  `visit_date` DATE NOT NULL,
  `time_in` TIME NOT NULL,
  `time_out` TIME NULL,
  `recorded_by` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_vis_resident` FOREIGN KEY (`resident_id`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_vis_room` FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`),
  CONSTRAINT `fk_vis_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 12. Announcements (FR-45, FR-46)
-- ---------------------------------------------------------------------
CREATE TABLE `announcements` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(180) NOT NULL,
  `message` TEXT NOT NULL,
  `category` VARCHAR(40) NOT NULL DEFAULT 'General',
  `is_pinned` TINYINT(1) NOT NULL DEFAULT 0,
  `posted_by` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_ann_user` FOREIGN KEY (`posted_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 13. Dormitory Rule Violations (FR-47)
-- ---------------------------------------------------------------------
CREATE TABLE `rule_violations` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `resident_id` INT UNSIGNED NOT NULL,
  `violation_date` DATE NOT NULL,
  `category` VARCHAR(80) NOT NULL DEFAULT 'General Conduct',
  `severity` ENUM('Warning','Minor','Major') NOT NULL DEFAULT 'Warning',
  `description` TEXT NOT NULL,
  `action_taken` VARCHAR(255) NULL,
  `recorded_by` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_viol_resident` FOREIGN KEY (`resident_id`) REFERENCES `users`(`id`),
  CONSTRAINT `fk_viol_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 14. Notifications (FR-24, FR-42)
-- ---------------------------------------------------------------------
CREATE TABLE `notifications` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `message` TEXT NOT NULL,
  `type` ENUM('info','success','warning','error') NOT NULL DEFAULT 'info',
  `link` VARCHAR(100) NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
) ENGINE=InnoDB;

-- =====================================================================
-- SAMPLE SEED DATA (Fictional data only — no real student info or real passwords)
-- Change all sample passwords immediately before any real deployment.
-- Sample passwords: admin123, manager123, student123, maint123
-- =====================================================================

INSERT INTO `users` (`id`,`username`,`password_hash`,`full_name`,`email`,`student_id_number`,`phone`,`role`,`status`) VALUES
(1, 'admin',          '$2y$10$p9Xe7qpLTTBJRMSi3UiCz.59r9.Q1zPs2f4E7teOMzUJzyNryl7Ry', 'System Administrator', 'admin@example.edu.ph',            NULL,         '0900-000-0001', 'admin',       'active'),
(2, 'manager',        '$2y$10$eFrjYhdx/WmN.8oJPEucIOzWJkKX2EKnuMEa.sfP3tFntZUNy1yIK', 'Maria Reyes',          'maria.reyes@example.edu.ph',      NULL,         '0900-000-0002', 'manager',     'active'),
(3, 'maintenance',    '$2y$10$6OcXDsBTG/FMZmwDSTYZtu9otlDEREEd8YCYkF0BdELpqnJfF9z1K', 'Roberto Cruz',         'roberto.cruz@example.edu.ph',     NULL,         '0900-000-0003', 'maintenance', 'active'),
(4, 'maint_elena',    '$2y$10$6OcXDsBTG/FMZmwDSTYZtu9otlDEREEd8YCYkF0BdELpqnJfF9z1K', 'Elena Morales',        'elena.morales@example.edu.ph',    NULL,         '0900-000-0004', 'maintenance', 'active'),
(5, 'student',        '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Juan Dela Cruz',       'juan.delacruz@example.edu.ph',    '2024-00101', '0900-100-0001', 'student',     'active'),
(6, 'carlos_s',       '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Carlo Bautista',       'carlo.bautista@example.edu.ph',   '2024-00102', '0900-100-0002', 'student',     'active'),
(7, 'david_t',        '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'David Torres',         'david.torres@example.edu.ph',     '2024-00103', '0900-100-0003', 'student',     'active'),
(8, 'marco_v',        '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Marco Villanueva',     'marco.villanueva@example.edu.ph', '2024-00104', '0900-100-0004', 'student',     'active'),
(9, 'andrea_s',       '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Andrea Santos',        'andrea.santos@example.edu.ph',    '2024-00105', '0900-100-0005', 'student',     'active'),
(10,'angela_m',       '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Angela Mendoza',       'angela.mendoza@example.edu.ph',   '2024-00106', '0900-100-0006', 'student',     'active'),
(11,'former_student', '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Mark Lim (Alumni)',    'mark.lim@example.edu.ph',         '2021-00988', '0900-100-9999', 'student',     'inactive');

INSERT INTO `rooms` (`id`,`building`,`room_number`,`room_type`,`bed_capacity`,`monthly_rate`,`status`,`floor`,`description`) VALUES
(1, 'Acacia Hall',      '101', 'Single',    1, 5500.00, 'Full',              '1st Floor', 'Quiet private room with study desk, AC, and private bath.'),
(2, 'Acacia Hall',      '102', 'Double',    2, 3500.00, 'Full',              '1st Floor', 'Twin-sharing room with lockers, AC, and ceiling fan.'),
(3, 'Acacia Hall',      '201', 'Double',    2, 3500.00, 'Available',         '2nd Floor', 'Corner double room overlooking the courtyard.'),
(4, 'Acacia Hall',      '202', 'Quad',      4, 2400.00, 'Available',         '2nd Floor', 'Four-bed student room with shared study area.'),
(5, 'Molave Residence', '101', 'Double',    2, 3800.00, 'Available',         '1st Floor', 'Newly renovated double room near the study lounge.'),
(6, 'Molave Residence', '102', 'Quad',      4, 2500.00, 'Available',         '1st Floor', 'Spacious quad room with individual reading lamps.'),
(7, 'Molave Residence', '201', 'Dormitory', 6, 1800.00, 'Available',         '2nd Floor', 'Six-bed dormitory room with locker cabinets.'),
(8, 'Narra Wing',       '301', 'Double',    2, 3200.00, 'Under Maintenance', '3rd Floor', 'Undergoing plumbing and repainting maintenance.'),
(9, 'Narra Wing',       '302', 'Single',    1, 5200.00, 'Available',         '3rd Floor', 'Top-floor single suite with balcony.');

INSERT INTO `applications` (`id`,`student_id`,`preferred_room_type`,`intended_start_date`,`intended_end_date`,`notes`,`school_id_file`,`school_id_name`,`coe_file`,`coe_name`,`status`,`assigned_room_id`,`rejection_reason`,`reviewed_by`,`reviewed_at`,`created_at`) VALUES
(1, 5, 'Double',    DATE_SUB(CURDATE(), INTERVAL 75 DAY), DATE_ADD(CURDATE(), INTERVAL 180 DAY), 'Prefers quiet roommate for study hours.',              'sample-school-id.pdf', 'sample_school_id_1.pdf', 'sample-coe.pdf', 'sample_coe_1.pdf', 'Approved', 2, NULL, 2, DATE_SUB(NOW(), INTERVAL 70 DAY), DATE_SUB(NOW(), INTERVAL 75 DAY)),
(2, 6, 'Double',    DATE_SUB(CURDATE(), INTERVAL 75 DAY), DATE_ADD(CURDATE(), INTERVAL 180 DAY), 'Requested ground floor near study hall.',              'sample-school-id.pdf', 'sample_school_id_2.pdf', 'sample-coe.pdf', 'sample_coe_2.pdf', 'Approved', 2, NULL, 2, DATE_SUB(NOW(), INTERVAL 70 DAY), DATE_SUB(NOW(), INTERVAL 74 DAY)),
(3, 7, 'Single',    DATE_SUB(CURDATE(), INTERVAL 60 DAY), DATE_ADD(CURDATE(), INTERVAL 180 DAY), 'Single room requested for night study schedule.',      'sample-school-id.pdf', 'sample_school_id_3.pdf', 'sample-coe.pdf', 'sample_coe_3.pdf', 'Approved', 1, NULL, 2, DATE_SUB(NOW(), INTERVAL 56 DAY), DATE_SUB(NOW(), INTERVAL 60 DAY)),
(4, 8, 'Quad',      DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_ADD(CURDATE(), INTERVAL 210 DAY), 'Approved and awaiting check-in this week.',            'sample-school-id.pdf', 'sample_school_id_4.pdf', 'sample-coe.pdf', 'sample_coe_4.pdf', 'Approved', 4, NULL, 2, DATE_SUB(NOW(), INTERVAL 2 DAY),  DATE_SUB(NOW(), INTERVAL 8 DAY)),
(5, 9, 'Double',    DATE_ADD(CURDATE(), INTERVAL 7 DAY),  DATE_ADD(CURDATE(), INTERVAL 200 DAY), 'Looking for a bright double room for 2nd semester.',   'sample-school-id.pdf', 'sample_school_id_5.pdf', 'sample-coe.pdf', 'sample_coe_5.pdf', 'Pending',  NULL, NULL, NULL, NULL, DATE_SUB(NOW(), INTERVAL 2 DAY)),
(6, 10,'Dormitory', DATE_SUB(CURDATE(), INTERVAL 20 DAY), DATE_ADD(CURDATE(), INTERVAL 160 DAY), 'Submitted incomplete requirements previously.',        'sample-school-id.pdf', 'sample_school_id_6.pdf', NULL,             NULL,               'Rejected', NULL, 'Missing Certificate of Enrollment (COE) for the current semester. Please re-apply with complete documents.', 2, DATE_SUB(NOW(), INTERVAL 14 DAY), DATE_SUB(NOW(), INTERVAL 18 DAY));

INSERT INTO `occupancies` (`id`,`student_id`,`application_id`,`room_id`,`check_in_date`,`check_out_date`,`status`) VALUES
(1, 5, 1, 2, DATE_SUB(CURDATE(), INTERVAL 68 DAY), NULL, 'Checked In'),
(2, 6, 2, 2, DATE_SUB(CURDATE(), INTERVAL 67 DAY), NULL, 'Checked In'),
(3, 7, 3, 1, DATE_SUB(CURDATE(), INTERVAL 54 DAY), NULL, 'Checked In'),
(4, 8, 4, 4, NULL,                                 NULL, 'Assigned');

INSERT INTO `bills` (`id`,`student_id`,`occupancy_id`,`room_id`,`billing_month`,`amount_due`,`due_date`,`status`,`created_by`) VALUES
(1, 5, 1, 2, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m'), 3500.00, DATE_SUB(CURDATE(), INTERVAL 25 DAY), 'Paid',    2),
(2, 5, 1, 2, DATE_FORMAT(CURDATE(), '%Y-%m'),                             3500.00, DATE_ADD(CURDATE(), INTERVAL 10 DAY), 'Unpaid',  2),
(3, 6, 2, 2, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), '%Y-%m'), 3500.00, DATE_SUB(CURDATE(), INTERVAL 55 DAY), 'Paid',    2),
(4, 6, 2, 2, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m'), 3500.00, DATE_SUB(CURDATE(), INTERVAL 15 DAY), 'Overdue', 2),
(5, 7, 3, 1, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m'), 5500.00, DATE_SUB(CURDATE(), INTERVAL 20 DAY), 'Paid',    2),
(6, 7, 3, 1, DATE_FORMAT(CURDATE(), '%Y-%m'),                             5500.00, DATE_ADD(CURDATE(), INTERVAL 10 DAY), 'Partial', 2);

INSERT INTO `payment_proofs` (`id`,`bill_id`,`student_id`,`file_path`,`original_name`,`reference_note`,`claimed_amount`,`payment_method`,`status`,`review_note`,`reviewed_by`,`reviewed_at`) VALUES
(1, 1, 5, 'sample-proof-gcash.pdf', 'sample_gcash_prev.pdf', 'SAMPLE-REF-001', 3500.00, 'GCash', 'Verified', 'Verified via sample reference.', 2, DATE_SUB(NOW(), INTERVAL 26 DAY)),
(2, 2, 5, 'sample-proof-gcash.pdf', 'sample_gcash_curr.pdf', 'SAMPLE-REF-002', 3500.00, 'GCash', 'Pending',  NULL, NULL, NULL);

INSERT INTO `payments` (`id`,`bill_id`,`student_id`,`proof_id`,`amount`,`payment_date`,`payment_method`,`receipt_number`,`reference_number`,`notes`,`recorded_by`) VALUES
(1, 1, 5, 1,    3500.00, DATE_SUB(CURDATE(), INTERVAL 26 DAY), 'GCash',         CONCAT('RCP-', YEAR(CURDATE()), '-00001'), 'SAMPLE-REF-001', 'Verified proof of payment.',              2),
(2, 3, 6, NULL, 3500.00, DATE_SUB(CURDATE(), INTERVAL 56 DAY), 'Cash',          CONCAT('RCP-', YEAR(CURDATE()), '-00002'), NULL,             'Walk-in cash payment at dorm office.',    2),
(3, 5, 7, NULL, 5500.00, DATE_SUB(CURDATE(), INTERVAL 22 DAY), 'Bank Transfer', CONCAT('RCP-', YEAR(CURDATE()), '-00003'), 'SAMPLE-BT-001',  'Full monthly rent payment.',              2),
(4, 6, 7, NULL, 2500.00, DATE_SUB(CURDATE(), INTERVAL 3 DAY),  'Maya',          CONCAT('RCP-', YEAR(CURDATE()), '-00004'), 'SAMPLE-MY-001',  'Partial payment — balance PHP 3,000.00.', 2);

INSERT INTO `maintenance_requests` (`id`,`student_id`,`room_id`,`category`,`description`,`priority`,`status`,`assigned_to`,`assigned_by`,`assigned_at`,`staff_notes`,`completed_at`,`created_at`) VALUES
(1, 5, 2, 'Electrical',       'Ceiling light near study desk flickers intermittently.',          'High',   'In Progress', 3,    2,    DATE_SUB(NOW(), INTERVAL 2 DAY),  'Ordered LED tube replacement; scheduled today.',          NULL,                             DATE_SUB(NOW(), INTERVAL 3 DAY)),
(2, 6, 2, 'Plumbing',         'Bathroom faucet has a slow drip even when fully closed.',         'Normal', 'Assigned',    3,    2,    DATE_SUB(NOW(), INTERVAL 1 DAY),  NULL,                                                      NULL,                             DATE_SUB(NOW(), INTERVAL 2 DAY)),
(3, 7, 1, 'Air Conditioning', 'AC unit needs routine filter cleaning and cooling check.',        'Normal', 'Completed',   4,    2,    DATE_SUB(NOW(), INTERVAL 12 DAY), 'Cleaned filter and flushed drain line. Cooling restored.',DATE_SUB(NOW(), INTERVAL 10 DAY),DATE_SUB(NOW(), INTERVAL 14 DAY)),
(4, 7, 1, 'Furniture',        'Closet hinge on left door feels loose.',                          'Low',    'Open',        NULL, NULL, NULL,                             NULL,                                                      NULL,                             DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO `visitors` (`id`,`visitor_name`,`purpose`,`contact_number`,`resident_id`,`room_id`,`visit_date`,`time_in`,`time_out`,`recorded_by`) VALUES
(1, 'Pedro Dela Cruz', 'Family visit & dropping off groceries', '0900-200-0001', 5, 2, CURDATE(), '14:15:00', NULL,       2),
(2, 'Sofia Bautista',  'Academic group project notes',          '0900-200-0002', 6, 2, CURDATE(), '10:00:00', '12:30:00', 2),
(3, 'Luis Torres',     'Parent visit',                          '0900-200-0003', 7, 1, DATE_SUB(CURDATE(), INTERVAL 1 DAY), '16:00:00', '18:10:00', 2);

INSERT INTO `announcements` (`id`,`title`,`message`,`category`,`is_pinned`,`posted_by`,`created_at`) VALUES
(1, 'Water Tank Maintenance Schedule', 'Please be advised that Acacia Hall will have a scheduled water interruption this Saturday from 8:00 AM to 12:00 PM for routine tank cleaning. Residents are encouraged to store sufficient water beforehand.', 'Maintenance', 1, 2, DATE_SUB(NOW(), INTERVAL 2 DAY)),
(2, 'Quiet Hours Reminder — Midterm Exams', 'In support of upcoming midterm examinations, strict quiet hours from 9:00 PM to 6:00 AM are observed across all buildings. Kindly keep corridor noise to a minimum.', 'Policy', 0, 2, DATE_SUB(NOW(), INTERVAL 5 DAY)),
(3, 'Monthly Billing Reminder', 'Monthly dormitory invoices are issued on the 1st of each month. Bills unpaid 7 days after the due date are automatically marked Overdue. Please upload your proof of payment through the Billing page.', 'Billing', 0, 2, DATE_SUB(NOW(), INTERVAL 8 DAY));

INSERT INTO `rule_violations` (`id`,`resident_id`,`violation_date`,`category`,`severity`,`description`,`action_taken`,`recorded_by`) VALUES
(1, 6, DATE_SUB(CURDATE(), INTERVAL 6 DAY), 'Noise / Quiet Hours', 'Warning', 'Loud speaker usage observed after 10:30 PM during quiet hours.', 'Issued first verbal and written warning.', 2);

INSERT INTO `notifications` (`id`,`user_id`,`title`,`message`,`type`,`link`,`is_read`,`created_at`) VALUES
(1, 5,  'Application Approved',          'Your dormitory application has been approved and assigned to Acacia Hall - Room 102.', 'success', 'applications.php', 0, DATE_SUB(NOW(), INTERVAL 70 DAY)),
(2, 7,  'Maintenance Request Completed', 'Your request for Air Conditioning in Acacia Hall - Room 101 has been marked Completed.', 'success', 'maintenance.php',  0, DATE_SUB(NOW(), INTERVAL 10 DAY)),
(3, 10, 'Application Rejected',          'Your dormitory application was rejected: Missing Certificate of Enrollment (COE).',     'error',   'applications.php', 0, DATE_SUB(NOW(), INTERVAL 14 DAY));

INSERT INTO `activity_logs` (`user_id`,`user_name`,`user_role`,`action`,`entity_type`,`entity_id`,`details`,`created_at`) VALUES
(1, 'System Administrator', 'admin',       'SYSTEM_INIT',               'system',       NULL, 'DORMLINK MySQL database initialized with fictional sample data.', DATE_SUB(NOW(), INTERVAL 75 DAY)),
(2, 'Maria Reyes',          'manager',     'APPROVE_APPLICATION',       'application',  1,    'Approved application #1 and assigned Acacia Hall Room 102.', DATE_SUB(NOW(), INTERVAL 70 DAY)),
(2, 'Maria Reyes',          'manager',     'CHECK_IN_RESIDENT',         'occupancy',    1,    'Checked in Juan Dela Cruz to Acacia Hall Room 102.', DATE_SUB(NOW(), INTERVAL 68 DAY)),
(2, 'Maria Reyes',          'manager',     'VERIFY_PAYMENT',            'payment',      1,    'Verified sample GCash payment and issued receipt.', DATE_SUB(NOW(), INTERVAL 26 DAY)),
(4, 'Elena Morales',        'maintenance', 'UPDATE_MAINTENANCE_STATUS', 'maintenance',  3,    'Marked maintenance request #3 as Completed.', DATE_SUB(NOW(), INTERVAL 10 DAY)),
(2, 'Maria Reyes',          'manager',     'POST_ANNOUNCEMENT',         'announcement', 1,    'Posted announcement: Water Tank Maintenance Schedule.', DATE_SUB(NOW(), INTERVAL 2 DAY));
