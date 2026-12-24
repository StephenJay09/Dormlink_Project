-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 24, 2026 at 02:10 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `dormlink_db`
--

-- --------------------------------------------------------

--
-- Table structure for table `activity_logs`
--

CREATE TABLE `activity_logs` (
  `id` int(10) UNSIGNED NOT NULL,
  `user_id` int(10) UNSIGNED DEFAULT NULL,
  `user_name` varchar(120) NOT NULL,
  `user_role` varchar(30) DEFAULT NULL,
  `action` varchar(60) NOT NULL,
  `entity_type` varchar(40) DEFAULT NULL,
  `entity_id` int(10) UNSIGNED DEFAULT NULL,
  `details` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `activity_logs`
--

INSERT INTO `activity_logs` (`id`, `user_id`, `user_name`, `user_role`, `action`, `entity_type`, `entity_id`, `details`, `created_at`) VALUES
(1, 1, 'System Administrator', 'admin', 'SYSTEM_INIT', 'system', NULL, 'DORMLINK MySQL database initialized with fictional sample data.', '2026-10-10 00:23:55'),
(2, 2, 'Maria Reyes', 'manager', 'APPROVE_APPLICATION', 'application', 1, 'Approved application #1 and assigned Acacia Hall Room 102.', '2026-10-15 00:23:55'),
(3, 2, 'Maria Reyes', 'manager', 'CHECK_IN_RESIDENT', 'occupancy', 1, 'Checked in Juan Dela Cruz to Acacia Hall Room 102.', '2026-10-17 00:23:55'),
(4, 2, 'Maria Reyes', 'manager', 'VERIFY_PAYMENT', 'payment', 1, 'Verified sample GCash payment and issued receipt.', '2026-11-28 00:23:55'),
(5, 4, 'Elena Morales', 'maintenance', 'UPDATE_MAINTENANCE_STATUS', 'maintenance', 3, 'Marked maintenance request #3 as Completed.', '2026-12-14 00:23:55'),
(6, 2, 'Maria Reyes', 'manager', 'POST_ANNOUNCEMENT', 'announcement', 1, 'Posted announcement: Water Tank Maintenance Schedule.', '2026-12-22 00:23:55'),
(7, 1, 'System Administrator', 'admin', 'LOGIN', 'user', 1, 'System Administrator (admin) logged in.', '2026-12-24 00:36:25'),
(8, 1, 'System Administrator', 'admin', 'EXPORT_REPORT_PDF', 'report', NULL, 'Exported Occupancy Report PDF (2026-12-24).', '2026-12-24 00:36:26'),
(9, 1, 'System Administrator', 'admin', 'EXPORT_REPORT_PDF', 'report', NULL, 'Exported Payment Collection Report PDF (2026-10-25 to 2026-12-24).', '2026-12-24 00:36:26'),
(10, 1, 'System Administrator', 'admin', 'EXPORT_REPORT_PDF', 'report', NULL, 'Exported Maintenance Report PDF (2026-10-25 to 2026-12-24).', '2026-12-24 00:36:26'),
(11, 1, 'System Administrator', 'admin', 'LOGOUT', 'user', 1, 'System Administrator logged out.', '2026-12-24 00:36:26'),
(12, 2, 'Maria Reyes', 'manager', 'LOGIN', 'user', 2, 'Maria Reyes (manager) logged in.', '2026-12-24 00:36:27'),
(13, 2, 'Maria Reyes', 'manager', 'EXPORT_REPORT_PDF', 'report', NULL, 'Exported Occupancy Report PDF (2026-12-24).', '2026-12-24 00:36:27'),
(14, 2, 'Maria Reyes', 'manager', 'EXPORT_REPORT_PDF', 'report', NULL, 'Exported Payment Collection Report PDF (2026-10-25 to 2026-12-24).', '2026-12-24 00:36:27'),
(15, 2, 'Maria Reyes', 'manager', 'EXPORT_REPORT_PDF', 'report', NULL, 'Exported Maintenance Report PDF (2026-10-25 to 2026-12-24).', '2026-12-24 00:36:27'),
(16, 2, 'Maria Reyes', 'manager', 'LOGOUT', 'user', 2, 'Maria Reyes logged out.', '2026-12-24 00:36:27'),
(17, 5, 'Juan Dela Cruz', 'student', 'LOGIN', 'user', 5, 'Juan Dela Cruz (student) logged in.', '2026-12-24 00:36:28'),
(18, 5, 'Juan Dela Cruz', 'student', 'LOGOUT', 'user', 5, 'Juan Dela Cruz logged out.', '2026-12-24 00:36:28'),
(19, 3, 'Roberto Cruz', 'maintenance', 'LOGIN', 'user', 3, 'Roberto Cruz (maintenance) logged in.', '2026-12-24 00:36:28'),
(20, 3, 'Roberto Cruz', 'maintenance', 'LOGOUT', 'user', 3, 'Roberto Cruz logged out.', '2026-12-24 00:36:29'),
(21, 11, 'Mark Lim (Alumni)', 'student', 'LOGIN_BLOCKED_INACTIVE', 'user', 11, 'Deactivated account attempted to log in (BR-09).', '2026-12-24 00:36:29'),
(22, 2, 'Maria Reyes', 'manager', 'LOGIN', 'user', 2, 'Maria Reyes (manager) logged in.', '2026-12-24 00:36:39'),
(23, NULL, 'stephen', 'unknown', 'LOGIN_FAILED', 'auth', NULL, 'Failed login attempt for unknown username \"stephen\".', '2026-12-24 00:48:28'),
(24, 5, 'Juan Dela Cruz', 'student', 'LOGIN', 'user', 5, 'Juan Dela Cruz (student) logged in.', '2026-12-24 00:48:55'),
(25, 5, 'Juan Dela Cruz', 'student', 'LOGOUT', 'user', 5, 'Juan Dela Cruz logged out.', '2026-12-24 00:52:58'),
(26, NULL, 'maganer', 'unknown', 'LOGIN_FAILED', 'auth', NULL, 'Failed login attempt for unknown username \"maganer\".', '2026-12-24 00:53:07'),
(27, NULL, 'maganer', 'unknown', 'LOGIN_FAILED', 'auth', NULL, 'Failed login attempt for unknown username \"maganer\".', '2026-12-24 00:53:13'),
(28, 2, 'Maria Reyes', 'manager', 'LOGIN', 'user', 2, 'Maria Reyes (manager) logged in.', '2026-12-24 00:53:31'),
(29, 2, 'Maria Reyes', 'manager', 'LOGOUT', 'user', 2, 'Maria Reyes logged out.', '2026-12-24 00:53:52'),
(30, 3, 'Roberto Cruz', 'maintenance', 'LOGIN_FAILED', 'user', 3, 'Failed login attempt 1/5.', '2026-12-24 00:54:04'),
(31, 3, 'Roberto Cruz', 'maintenance', 'LOGIN_FAILED', 'user', 3, 'Failed login attempt 2/5.', '2026-12-24 00:54:14'),
(32, 3, 'Roberto Cruz', 'maintenance', 'LOGIN', 'user', 3, 'Roberto Cruz (maintenance) logged in.', '2026-12-24 00:55:00'),
(33, 3, 'Roberto Cruz', 'maintenance', 'LOGOUT', 'user', 3, 'Roberto Cruz logged out.', '2026-12-24 00:55:19'),
(34, 1, 'System Administrator', 'admin', 'LOGIN', 'user', 1, 'System Administrator (admin) logged in.', '2026-12-24 00:55:26'),
(35, 5, 'Juan Dela Cruz', 'student', 'LOGIN_FAILED', 'user', 5, 'Failed login attempt 1/5.', '2026-12-24 08:20:27'),
(36, 5, 'Juan Dela Cruz', 'student', 'LOGIN', 'user', 5, 'Juan Dela Cruz (student) logged in.', '2026-12-24 08:20:34'),
(37, 5, 'Juan Dela Cruz', 'student', 'LOGOUT', 'user', 5, 'Juan Dela Cruz logged out.', '2026-12-24 08:25:20'),
(38, 2, 'Maria Reyes', 'manager', 'LOGIN', 'user', 2, 'Maria Reyes (manager) logged in.', '2026-12-24 08:25:33'),
(39, 2, 'Maria Reyes', 'manager', 'LOGOUT', 'user', 2, 'Maria Reyes logged out.', '2026-12-24 08:26:37'),
(40, 1, 'System Administrator', 'admin', 'LOGIN', 'user', 1, 'System Administrator (admin) logged in.', '2026-12-24 08:26:53'),
(41, 1, 'System Administrator', 'admin', 'UPDATE_USER', 'user', 5, 'Updated account details for stephen jay manigos (role: student).', '2026-12-24 08:28:01'),
(42, 1, 'System Administrator', 'admin', 'LOGIN', 'user', 1, 'System Administrator (admin) logged in.', '2026-12-24 08:52:18'),
(43, 1, 'System Administrator', 'admin', 'LOGOUT', 'user', 1, 'System Administrator logged out.', '2026-12-24 09:03:03'),
(44, 1, 'System Administrator', 'admin', 'LOGIN', 'user', 1, 'System Administrator (admin) logged in.', '2026-12-24 09:03:18');

-- --------------------------------------------------------

--
-- Table structure for table `announcements`
--

CREATE TABLE `announcements` (
  `id` int(10) UNSIGNED NOT NULL,
  `title` varchar(180) NOT NULL,
  `message` text NOT NULL,
  `category` varchar(40) NOT NULL DEFAULT 'General',
  `is_pinned` tinyint(1) NOT NULL DEFAULT 0,
  `posted_by` int(10) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `announcements`
--

INSERT INTO `announcements` (`id`, `title`, `message`, `category`, `is_pinned`, `posted_by`, `created_at`) VALUES
(1, 'Water Tank Maintenance Schedule', 'Please be advised that Acacia Hall will have a scheduled water interruption this Saturday from 8:00 AM to 12:00 PM for routine tank cleaning. Residents are encouraged to store sufficient water beforehand.', 'Maintenance', 1, 2, '2026-12-22 00:23:55'),
(2, 'Quiet Hours Reminder ├óÔé¼ÔÇØ Midterm Exams', 'In support of upcoming midterm examinations, strict quiet hours from 9:00 PM to 6:00 AM are observed across all buildings. Kindly keep corridor noise to a minimum.', 'Policy', 0, 2, '2026-12-19 00:23:55'),
(3, 'Monthly Billing Reminder', 'Monthly dormitory invoices are issued on the 1st of each month. Bills unpaid 7 days after the due date are automatically marked Overdue. Please upload your proof of payment through the Billing page.', 'Billing', 0, 2, '2026-12-16 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `applications`
--

CREATE TABLE `applications` (
  `id` int(10) UNSIGNED NOT NULL,
  `student_id` int(10) UNSIGNED NOT NULL,
  `preferred_room_type` enum('Single','Double','Quad','Dormitory') NOT NULL,
  `intended_start_date` date NOT NULL,
  `intended_end_date` date NOT NULL,
  `notes` text DEFAULT NULL,
  `school_id_file` varchar(255) DEFAULT NULL,
  `school_id_name` varchar(255) DEFAULT NULL,
  `coe_file` varchar(255) DEFAULT NULL,
  `coe_name` varchar(255) DEFAULT NULL,
  `status` enum('Pending','Approved','Rejected','Cancelled') NOT NULL DEFAULT 'Pending',
  `assigned_room_id` int(10) UNSIGNED DEFAULT NULL,
  `rejection_reason` text DEFAULT NULL,
  `reviewed_by` int(10) UNSIGNED DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `applications`
--

INSERT INTO `applications` (`id`, `student_id`, `preferred_room_type`, `intended_start_date`, `intended_end_date`, `notes`, `school_id_file`, `school_id_name`, `coe_file`, `coe_name`, `status`, `assigned_room_id`, `rejection_reason`, `reviewed_by`, `reviewed_at`, `created_at`, `updated_at`) VALUES
(1, 5, 'Double', '2026-10-10', '2027-06-22', 'Prefers quiet roommate for study hours.', 'sample-school-id.pdf', 'sample_school_id_1.pdf', 'sample-coe.pdf', 'sample_coe_1.pdf', 'Approved', 2, NULL, 2, '2026-10-15 00:23:55', '2026-10-10 00:23:55', '2026-12-24 00:23:55'),
(2, 6, 'Double', '2026-10-10', '2027-06-22', 'Requested ground floor near study hall.', 'sample-school-id.pdf', 'sample_school_id_2.pdf', 'sample-coe.pdf', 'sample_coe_2.pdf', 'Approved', 2, NULL, 2, '2026-10-15 00:23:55', '2026-10-11 00:23:55', '2026-12-24 00:23:55'),
(3, 7, 'Single', '2026-10-25', '2027-06-22', 'Single room requested for night study schedule.', 'sample-school-id.pdf', 'sample_school_id_3.pdf', 'sample-coe.pdf', 'sample_coe_3.pdf', 'Approved', 1, NULL, 2, '2026-10-29 00:23:55', '2026-10-25 00:23:55', '2026-12-24 00:23:55'),
(4, 8, 'Quad', '2026-12-14', '2027-07-22', 'Approved and awaiting check-in this week.', 'sample-school-id.pdf', 'sample_school_id_4.pdf', 'sample-coe.pdf', 'sample_coe_4.pdf', 'Approved', 4, NULL, 2, '2026-12-22 00:23:55', '2026-12-16 00:23:55', '2026-12-24 00:23:55'),
(5, 9, 'Double', '2026-12-31', '2027-07-12', 'Looking for a bright double room for 2nd semester.', 'sample-school-id.pdf', 'sample_school_id_5.pdf', 'sample-coe.pdf', 'sample_coe_5.pdf', 'Pending', NULL, NULL, NULL, NULL, '2026-12-22 00:23:55', '2026-12-24 00:23:55'),
(6, 10, 'Dormitory', '2026-12-04', '2027-06-02', 'Submitted incomplete requirements previously.', 'sample-school-id.pdf', 'sample_school_id_6.pdf', NULL, NULL, 'Rejected', NULL, 'Missing Certificate of Enrollment (COE) for the current semester. Please re-apply with complete documents.', 2, '2026-12-10 00:23:55', '2026-12-06 00:23:55', '2026-12-24 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `bills`
--

CREATE TABLE `bills` (
  `id` int(10) UNSIGNED NOT NULL,
  `student_id` int(10) UNSIGNED NOT NULL,
  `occupancy_id` int(10) UNSIGNED DEFAULT NULL,
  `room_id` int(10) UNSIGNED NOT NULL,
  `billing_month` char(7) NOT NULL,
  `amount_due` decimal(10,2) NOT NULL,
  `due_date` date NOT NULL,
  `status` enum('Unpaid','Partial','Paid','Overdue') NOT NULL DEFAULT 'Unpaid',
  `created_by` int(10) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `bills`
--

INSERT INTO `bills` (`id`, `student_id`, `occupancy_id`, `room_id`, `billing_month`, `amount_due`, `due_date`, `status`, `created_by`, `created_at`, `updated_at`) VALUES
(1, 5, 1, 2, '2026-11', 3500.00, '2026-11-29', 'Paid', 2, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(2, 5, 1, 2, '2026-12', 3500.00, '2027-01-03', 'Unpaid', 2, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(3, 6, 2, 2, '2026-10', 3500.00, '2026-10-30', 'Paid', 2, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(4, 6, 2, 2, '2026-11', 3500.00, '2026-12-09', 'Overdue', 2, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(5, 7, 3, 1, '2026-11', 5500.00, '2026-12-04', 'Paid', 2, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(6, 7, 3, 1, '2026-12', 5500.00, '2027-01-03', 'Partial', 2, '2026-12-24 00:23:55', '2026-12-24 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `maintenance_requests`
--

CREATE TABLE `maintenance_requests` (
  `id` int(10) UNSIGNED NOT NULL,
  `student_id` int(10) UNSIGNED NOT NULL,
  `room_id` int(10) UNSIGNED DEFAULT NULL,
  `category` enum('Electrical','Plumbing','Furniture','Appliance','Air Conditioning','Internet/Wi-Fi','Safety/Lock','Other') NOT NULL,
  `description` text NOT NULL,
  `photo_file` varchar(255) DEFAULT NULL,
  `photo_name` varchar(255) DEFAULT NULL,
  `priority` enum('Low','Normal','High','Urgent') NOT NULL DEFAULT 'Normal',
  `status` enum('Open','Assigned','In Progress','Completed') NOT NULL DEFAULT 'Open',
  `assigned_to` int(10) UNSIGNED DEFAULT NULL,
  `assigned_by` int(10) UNSIGNED DEFAULT NULL,
  `assigned_at` datetime DEFAULT NULL,
  `staff_notes` text DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `maintenance_requests`
--

INSERT INTO `maintenance_requests` (`id`, `student_id`, `room_id`, `category`, `description`, `photo_file`, `photo_name`, `priority`, `status`, `assigned_to`, `assigned_by`, `assigned_at`, `staff_notes`, `completed_at`, `created_at`, `updated_at`) VALUES
(1, 5, 2, 'Electrical', 'Ceiling light near study desk flickers intermittently.', NULL, NULL, 'High', 'In Progress', 3, 2, '2026-12-22 00:23:55', 'Ordered LED tube replacement; scheduled today.', NULL, '2026-12-21 00:23:55', '2026-12-24 00:23:55'),
(2, 6, 2, 'Plumbing', 'Bathroom faucet has a slow drip even when fully closed.', NULL, NULL, 'Normal', 'Assigned', 3, 2, '2026-12-23 00:23:55', NULL, NULL, '2026-12-22 00:23:55', '2026-12-24 00:23:55'),
(3, 7, 1, 'Air Conditioning', 'AC unit needs routine filter cleaning and cooling check.', NULL, NULL, 'Normal', 'Completed', 4, 2, '2026-12-12 00:23:55', 'Cleaned filter and flushed drain line. Cooling restored.', '2026-12-14 00:23:55', '2026-12-10 00:23:55', '2026-12-24 00:23:55'),
(4, 7, 1, 'Furniture', 'Closet hinge on left door feels loose.', NULL, NULL, 'Low', 'Open', NULL, NULL, NULL, NULL, NULL, '2026-12-23 00:23:55', '2026-12-24 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `notifications`
--

CREATE TABLE `notifications` (
  `id` int(10) UNSIGNED NOT NULL,
  `user_id` int(10) UNSIGNED NOT NULL,
  `title` varchar(150) NOT NULL,
  `message` text NOT NULL,
  `type` enum('info','success','warning','error') NOT NULL DEFAULT 'info',
  `link` varchar(100) DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `notifications`
--

INSERT INTO `notifications` (`id`, `user_id`, `title`, `message`, `type`, `link`, `is_read`, `created_at`) VALUES
(1, 5, 'Application Approved', 'Your dormitory application has been approved and assigned to Acacia Hall - Room 102.', 'success', 'applications.php', 0, '2026-10-15 00:23:55'),
(2, 7, 'Maintenance Request Completed', 'Your request for Air Conditioning in Acacia Hall - Room 101 has been marked Completed.', 'success', 'maintenance.php', 0, '2026-12-14 00:23:55'),
(3, 10, 'Application Rejected', 'Your dormitory application was rejected: Missing Certificate of Enrollment (COE).', 'error', 'applications.php', 0, '2026-12-10 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `occupancies`
--

CREATE TABLE `occupancies` (
  `id` int(10) UNSIGNED NOT NULL,
  `student_id` int(10) UNSIGNED NOT NULL,
  `application_id` int(10) UNSIGNED NOT NULL,
  `room_id` int(10) UNSIGNED NOT NULL,
  `check_in_date` date DEFAULT NULL,
  `check_out_date` date DEFAULT NULL,
  `status` enum('Assigned','Checked In','Checked Out') NOT NULL DEFAULT 'Assigned',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `occupancies`
--

INSERT INTO `occupancies` (`id`, `student_id`, `application_id`, `room_id`, `check_in_date`, `check_out_date`, `status`, `created_at`, `updated_at`) VALUES
(1, 5, 1, 2, '2026-10-17', NULL, 'Checked In', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(2, 6, 2, 2, '2026-10-18', NULL, 'Checked In', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(3, 7, 3, 1, '2026-10-31', NULL, 'Checked In', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(4, 8, 4, 4, NULL, NULL, 'Assigned', '2026-12-24 00:23:55', '2026-12-24 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `password_resets`
--

CREATE TABLE `password_resets` (
  `id` int(10) UNSIGNED NOT NULL,
  `user_id` int(10) UNSIGNED NOT NULL,
  `token` varchar(100) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `id` int(10) UNSIGNED NOT NULL,
  `bill_id` int(10) UNSIGNED NOT NULL,
  `student_id` int(10) UNSIGNED NOT NULL,
  `proof_id` int(10) UNSIGNED DEFAULT NULL,
  `amount` decimal(10,2) NOT NULL,
  `payment_date` date NOT NULL,
  `payment_method` varchar(50) NOT NULL,
  `receipt_number` varchar(40) NOT NULL,
  `reference_number` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `recorded_by` int(10) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `payments`
--

INSERT INTO `payments` (`id`, `bill_id`, `student_id`, `proof_id`, `amount`, `payment_date`, `payment_method`, `receipt_number`, `reference_number`, `notes`, `recorded_by`, `created_at`) VALUES
(1, 1, 5, 1, 3500.00, '2026-11-28', 'GCash', 'RCP-2026-00001', 'SAMPLE-REF-001', 'Verified proof of payment.', 2, '2026-12-24 00:23:55'),
(2, 3, 6, NULL, 3500.00, '2026-10-29', 'Cash', 'RCP-2026-00002', NULL, 'Walk-in cash payment at dorm office.', 2, '2026-12-24 00:23:55'),
(3, 5, 7, NULL, 5500.00, '2026-12-02', 'Bank Transfer', 'RCP-2026-00003', 'SAMPLE-BT-001', 'Full monthly rent payment.', 2, '2026-12-24 00:23:55'),
(4, 6, 7, NULL, 2500.00, '2026-12-21', 'Maya', 'RCP-2026-00004', 'SAMPLE-MY-001', 'Partial payment ├óÔé¼ÔÇØ balance PHP 3,000.00.', 2, '2026-12-24 00:23:55');

--
-- Triggers `payments`
--
DELIMITER $$
CREATE TRIGGER `trg_payments_immutable_receipt` BEFORE UPDATE ON `payments` FOR EACH ROW BEGIN
  IF NEW.receipt_number <> OLD.receipt_number THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'BR-12: Receipt numbers cannot be edited after generation.';
  END IF;
END
$$
DELIMITER ;
DELIMITER $$
CREATE TRIGGER `trg_payments_no_delete` BEFORE DELETE ON `payments` FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'BR-12: Recorded payments and receipt numbers cannot be deleted.';
END
$$
DELIMITER ;

-- --------------------------------------------------------

--
-- Table structure for table `payment_proofs`
--

CREATE TABLE `payment_proofs` (
  `id` int(10) UNSIGNED NOT NULL,
  `bill_id` int(10) UNSIGNED NOT NULL,
  `student_id` int(10) UNSIGNED NOT NULL,
  `file_path` varchar(255) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `reference_note` varchar(120) DEFAULT NULL,
  `claimed_amount` decimal(10,2) DEFAULT NULL,
  `payment_method` varchar(50) DEFAULT NULL,
  `status` enum('Pending','Verified','Rejected') NOT NULL DEFAULT 'Pending',
  `review_note` text DEFAULT NULL,
  `reviewed_by` int(10) UNSIGNED DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `payment_proofs`
--

INSERT INTO `payment_proofs` (`id`, `bill_id`, `student_id`, `file_path`, `original_name`, `reference_note`, `claimed_amount`, `payment_method`, `status`, `review_note`, `reviewed_by`, `reviewed_at`, `created_at`) VALUES
(1, 1, 5, 'sample-proof-gcash.pdf', 'sample_gcash_prev.pdf', 'SAMPLE-REF-001', 3500.00, 'GCash', 'Verified', 'Verified via sample reference.', 2, '2026-11-28 00:23:55', '2026-12-24 00:23:55'),
(2, 2, 5, 'sample-proof-gcash.pdf', 'sample_gcash_curr.pdf', 'SAMPLE-REF-002', 3500.00, 'GCash', 'Pending', NULL, NULL, NULL, '2026-12-24 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `rooms`
--

CREATE TABLE `rooms` (
  `id` int(10) UNSIGNED NOT NULL,
  `building` varchar(80) NOT NULL,
  `room_number` varchar(20) NOT NULL,
  `room_type` enum('Single','Double','Quad','Dormitory') NOT NULL,
  `bed_capacity` tinyint(3) UNSIGNED NOT NULL,
  `monthly_rate` decimal(10,2) NOT NULL,
  `status` enum('Available','Full','Under Maintenance') NOT NULL DEFAULT 'Available',
  `floor` varchar(40) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `rooms`
--

INSERT INTO `rooms` (`id`, `building`, `room_number`, `room_type`, `bed_capacity`, `monthly_rate`, `status`, `floor`, `description`, `created_at`, `updated_at`) VALUES
(1, 'Acacia Hall', '101', 'Single', 1, 5500.00, 'Full', '1st Floor', 'Quiet private room with study desk, AC, and private bath.', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(2, 'Acacia Hall', '102', 'Double', 2, 3500.00, 'Full', '1st Floor', 'Twin-sharing room with lockers, AC, and ceiling fan.', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(3, 'Acacia Hall', '201', 'Double', 2, 3500.00, 'Available', '2nd Floor', 'Corner double room overlooking the courtyard.', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(4, 'Acacia Hall', '202', 'Quad', 4, 2400.00, 'Available', '2nd Floor', 'Four-bed student room with shared study area.', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(5, 'Molave Residence', '101', 'Double', 2, 3800.00, 'Available', '1st Floor', 'Newly renovated double room near the study lounge.', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(6, 'Molave Residence', '102', 'Quad', 4, 2500.00, 'Available', '1st Floor', 'Spacious quad room with individual reading lamps.', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(7, 'Molave Residence', '201', 'Dormitory', 6, 1800.00, 'Available', '2nd Floor', 'Six-bed dormitory room with locker cabinets.', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(8, 'Narra Wing', '301', 'Double', 2, 3200.00, 'Under Maintenance', '3rd Floor', 'Undergoing plumbing and repainting maintenance.', '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(9, 'Narra Wing', '302', 'Single', 1, 5200.00, 'Available', '3rd Floor', 'Top-floor single suite with balcony.', '2026-12-24 00:23:55', '2026-12-24 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `rule_violations`
--

CREATE TABLE `rule_violations` (
  `id` int(10) UNSIGNED NOT NULL,
  `resident_id` int(10) UNSIGNED NOT NULL,
  `violation_date` date NOT NULL,
  `category` varchar(80) NOT NULL DEFAULT 'General Conduct',
  `severity` enum('Warning','Minor','Major') NOT NULL DEFAULT 'Warning',
  `description` text NOT NULL,
  `action_taken` varchar(255) DEFAULT NULL,
  `recorded_by` int(10) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `rule_violations`
--

INSERT INTO `rule_violations` (`id`, `resident_id`, `violation_date`, `category`, `severity`, `description`, `action_taken`, `recorded_by`, `created_at`) VALUES
(1, 6, '2026-12-18', 'Noise / Quiet Hours', 'Warning', 'Loud speaker usage observed after 10:30 PM during quiet hours.', 'Issued first verbal and written warning.', 2, '2026-12-24 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` int(10) UNSIGNED NOT NULL,
  `username` varchar(60) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `full_name` varchar(120) NOT NULL,
  `email` varchar(150) NOT NULL,
  `student_id_number` varchar(40) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `role` enum('admin','manager','student','maintenance') NOT NULL,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `failed_attempts` tinyint(3) UNSIGNED NOT NULL DEFAULT 0,
  `locked_until` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `username`, `password_hash`, `full_name`, `email`, `student_id_number`, `phone`, `role`, `status`, `failed_attempts`, `locked_until`, `created_at`, `updated_at`) VALUES
(1, 'admin', '$2y$10$p9Xe7qpLTTBJRMSi3UiCz.59r9.Q1zPs2f4E7teOMzUJzyNryl7Ry', 'System Administrator', 'admin@example.edu.ph', NULL, '0900-000-0001', 'admin', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(2, 'manager', '$2y$10$eFrjYhdx/WmN.8oJPEucIOzWJkKX2EKnuMEa.sfP3tFntZUNy1yIK', 'Maria Reyes', 'maria.reyes@example.edu.ph', NULL, '0900-000-0002', 'manager', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(3, 'maintenance', '$2y$10$6OcXDsBTG/FMZmwDSTYZtu9otlDEREEd8YCYkF0BdELpqnJfF9z1K', 'Roberto Cruz', 'roberto.cruz@example.edu.ph', NULL, '0900-000-0003', 'maintenance', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:55:00'),
(4, 'maint_elena', '$2y$10$6OcXDsBTG/FMZmwDSTYZtu9otlDEREEd8YCYkF0BdELpqnJfF9z1K', 'Elena Morales', 'elena.morales@example.edu.ph', NULL, '0900-000-0004', 'maintenance', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(5, 'student', '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'stephen jay manigos', 'stephenjay.manigos@example.edu.ph', '2024-31089', '09929787481', 'student', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 08:28:01'),
(6, 'carlos_s', '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Carlo Bautista', 'carlo.bautista@example.edu.ph', '2024-00102', '0900-100-0002', 'student', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(7, 'david_t', '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'David Torres', 'david.torres@example.edu.ph', '2024-00103', '0900-100-0003', 'student', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(8, 'marco_v', '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Marco Villanueva', 'marco.villanueva@example.edu.ph', '2024-00104', '0900-100-0004', 'student', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(9, 'andrea_s', '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Andrea Santos', 'andrea.santos@example.edu.ph', '2024-00105', '0900-100-0005', 'student', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(10, 'angela_m', '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Angela Mendoza', 'angela.mendoza@example.edu.ph', '2024-00106', '0900-100-0006', 'student', 'active', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55'),
(11, 'former_student', '$2y$10$jOYnwP27BnOl.b9rDo1/uOItLt8MFfg7G0RdwZudlkZGZBrHr4YAC', 'Mark Lim (Alumni)', 'mark.lim@example.edu.ph', '2021-00988', '0900-100-9999', 'student', 'inactive', 0, NULL, '2026-12-24 00:23:55', '2026-12-24 00:23:55');

-- --------------------------------------------------------

--
-- Table structure for table `visitors`
--

CREATE TABLE `visitors` (
  `id` int(10) UNSIGNED NOT NULL,
  `visitor_name` varchar(120) NOT NULL,
  `purpose` varchar(200) DEFAULT NULL,
  `contact_number` varchar(40) DEFAULT NULL,
  `resident_id` int(10) UNSIGNED NOT NULL,
  `room_id` int(10) UNSIGNED DEFAULT NULL,
  `visit_date` date NOT NULL,
  `time_in` time NOT NULL,
  `time_out` time DEFAULT NULL,
  `recorded_by` int(10) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `visitors`
--

INSERT INTO `visitors` (`id`, `visitor_name`, `purpose`, `contact_number`, `resident_id`, `room_id`, `visit_date`, `time_in`, `time_out`, `recorded_by`, `created_at`) VALUES
(1, 'Pedro Dela Cruz', 'Family visit & dropping off groceries', '0900-200-0001', 5, 2, '2026-12-24', '14:15:00', NULL, 2, '2026-12-24 00:23:55'),
(2, 'Sofia Bautista', 'Academic group project notes', '0900-200-0002', 6, 2, '2026-12-24', '10:00:00', '12:30:00', 2, '2026-12-24 00:23:55'),
(3, 'Luis Torres', 'Parent visit', '0900-200-0003', 7, 1, '2026-12-23', '16:00:00', '18:10:00', 2, '2026-12-24 00:23:55');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `activity_logs`
--
ALTER TABLE `activity_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_log_user` (`user_id`);

--
-- Indexes for table `announcements`
--
ALTER TABLE `announcements`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_ann_user` (`posted_by`);

--
-- Indexes for table `applications`
--
ALTER TABLE `applications`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_app_student` (`student_id`),
  ADD KEY `fk_app_room` (`assigned_room_id`),
  ADD KEY `fk_app_reviewer` (`reviewed_by`);

--
-- Indexes for table `bills`
--
ALTER TABLE `bills`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_student_billing_month` (`student_id`,`billing_month`),
  ADD KEY `fk_bill_occ` (`occupancy_id`),
  ADD KEY `fk_bill_room` (`room_id`),
  ADD KEY `fk_bill_creator` (`created_by`);

--
-- Indexes for table `maintenance_requests`
--
ALTER TABLE `maintenance_requests`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_maint_student` (`student_id`),
  ADD KEY `fk_maint_room` (`room_id`),
  ADD KEY `fk_maint_assigned` (`assigned_to`),
  ADD KEY `fk_maint_assigner` (`assigned_by`);

--
-- Indexes for table `notifications`
--
ALTER TABLE `notifications`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_notif_user` (`user_id`);

--
-- Indexes for table `occupancies`
--
ALTER TABLE `occupancies`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_occ_student` (`student_id`),
  ADD KEY `fk_occ_app` (`application_id`),
  ADD KEY `fk_occ_room` (`room_id`);

--
-- Indexes for table `password_resets`
--
ALTER TABLE `password_resets`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `token` (`token`),
  ADD KEY `fk_pw_user` (`user_id`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `receipt_number` (`receipt_number`),
  ADD KEY `fk_pay_bill` (`bill_id`),
  ADD KEY `fk_pay_student` (`student_id`),
  ADD KEY `fk_pay_proof` (`proof_id`),
  ADD KEY `fk_pay_recorder` (`recorded_by`);

--
-- Indexes for table `payment_proofs`
--
ALTER TABLE `payment_proofs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_proof_bill` (`bill_id`),
  ADD KEY `fk_proof_student` (`student_id`),
  ADD KEY `fk_proof_reviewer` (`reviewed_by`);

--
-- Indexes for table `rooms`
--
ALTER TABLE `rooms`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_building_room` (`building`,`room_number`);

--
-- Indexes for table `rule_violations`
--
ALTER TABLE `rule_violations`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_viol_resident` (`resident_id`),
  ADD KEY `fk_viol_recorder` (`recorded_by`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD UNIQUE KEY `email` (`email`),
  ADD UNIQUE KEY `student_id_number` (`student_id_number`);

--
-- Indexes for table `visitors`
--
ALTER TABLE `visitors`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_vis_resident` (`resident_id`),
  ADD KEY `fk_vis_room` (`room_id`),
  ADD KEY `fk_vis_recorder` (`recorded_by`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `activity_logs`
--
ALTER TABLE `activity_logs`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=45;

--
-- AUTO_INCREMENT for table `announcements`
--
ALTER TABLE `announcements`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `applications`
--
ALTER TABLE `applications`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `bills`
--
ALTER TABLE `bills`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `maintenance_requests`
--
ALTER TABLE `maintenance_requests`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `notifications`
--
ALTER TABLE `notifications`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `occupancies`
--
ALTER TABLE `occupancies`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `password_resets`
--
ALTER TABLE `password_resets`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `payment_proofs`
--
ALTER TABLE `payment_proofs`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `rooms`
--
ALTER TABLE `rooms`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `rule_violations`
--
ALTER TABLE `rule_violations`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=12;

--
-- AUTO_INCREMENT for table `visitors`
--
ALTER TABLE `visitors`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `activity_logs`
--
ALTER TABLE `activity_logs`
  ADD CONSTRAINT `fk_log_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `announcements`
--
ALTER TABLE `announcements`
  ADD CONSTRAINT `fk_ann_user` FOREIGN KEY (`posted_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `applications`
--
ALTER TABLE `applications`
  ADD CONSTRAINT `fk_app_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_app_room` FOREIGN KEY (`assigned_room_id`) REFERENCES `rooms` (`id`),
  ADD CONSTRAINT `fk_app_student` FOREIGN KEY (`student_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `bills`
--
ALTER TABLE `bills`
  ADD CONSTRAINT `fk_bill_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_bill_occ` FOREIGN KEY (`occupancy_id`) REFERENCES `occupancies` (`id`),
  ADD CONSTRAINT `fk_bill_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`),
  ADD CONSTRAINT `fk_bill_student` FOREIGN KEY (`student_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `maintenance_requests`
--
ALTER TABLE `maintenance_requests`
  ADD CONSTRAINT `fk_maint_assigned` FOREIGN KEY (`assigned_to`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_maint_assigner` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_maint_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`),
  ADD CONSTRAINT `fk_maint_student` FOREIGN KEY (`student_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `notifications`
--
ALTER TABLE `notifications`
  ADD CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `occupancies`
--
ALTER TABLE `occupancies`
  ADD CONSTRAINT `fk_occ_app` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`),
  ADD CONSTRAINT `fk_occ_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`),
  ADD CONSTRAINT `fk_occ_student` FOREIGN KEY (`student_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `password_resets`
--
ALTER TABLE `password_resets`
  ADD CONSTRAINT `fk_pw_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `payments`
--
ALTER TABLE `payments`
  ADD CONSTRAINT `fk_pay_bill` FOREIGN KEY (`bill_id`) REFERENCES `bills` (`id`),
  ADD CONSTRAINT `fk_pay_proof` FOREIGN KEY (`proof_id`) REFERENCES `payment_proofs` (`id`),
  ADD CONSTRAINT `fk_pay_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_pay_student` FOREIGN KEY (`student_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `payment_proofs`
--
ALTER TABLE `payment_proofs`
  ADD CONSTRAINT `fk_proof_bill` FOREIGN KEY (`bill_id`) REFERENCES `bills` (`id`),
  ADD CONSTRAINT `fk_proof_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_proof_student` FOREIGN KEY (`student_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `rule_violations`
--
ALTER TABLE `rule_violations`
  ADD CONSTRAINT `fk_viol_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_viol_resident` FOREIGN KEY (`resident_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `visitors`
--
ALTER TABLE `visitors`
  ADD CONSTRAINT `fk_vis_recorder` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_vis_resident` FOREIGN KEY (`resident_id`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_vis_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
