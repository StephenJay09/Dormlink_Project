# DORMLINK: An Integrated Dormitory Management and Student Accommodation System

**IT353A · BSIT 3C · Group 1 — DYNAMITE**  
**Presentation Schedule:** December 29, 2026 (Tuesday), 10:00 AM – 11:00 AM  
**Tech Stack:** PHP 8 · MySQL / MariaDB (InnoDB, PDO) · HTML5 · CSS3 · Vanilla JavaScript

DORMLINK is a web-based dormitory management system designed to digitize room availability tracking, student applications and document uploads, check-in/check-out occupancy records, monthly billing with immutable receipts, maintenance requests, visitor logging, announcements, rule violations, and PDF reporting with strict role-based access control.

---

## Prerequisites
- **XAMPP** (Apache + MySQL/MariaDB + phpMyAdmin + PHP 8.0 or newer)
- Any modern web browser (Chrome, Edge, Firefox)

No Composer or Node.js installation is required.

---

## Installation & Setup Guide

### 1. Place the project in XAMPP `htdocs`
Clone this repository (or copy its contents) into:
```
C:\xampp\htdocs\dormlink
```
Make sure `index.php` is directly inside `C:\xampp\htdocs\dormlink\`.

### 2. Start Apache and MySQL
1. Open the **XAMPP Control Panel**.
2. Start **Apache**.
3. Start **MySQL**.

### 3. Import the MySQL database in phpMyAdmin
1. Open **http://localhost/phpmyadmin** in your browser.
2. Click the **Import** tab.
3. Select the SQL file included in this repository:
   ```
   database/dormlink.sql
   ```
4. Click **Import** (or **Go**).

This automatically creates the **`dormlink_db`** database with **14 InnoDB tables**, foreign keys, `UNIQUE` constraints, MySQL triggers for receipt immutability (`BR-12`), and fictional sample data.

### 4. Configure database credentials (if needed)
Default XAMPP settings are already configured in `config/config.php` (`host: 127.0.0.1`, `db: dormlink_db`, `user: root`, `password: ''`).  
If your local MySQL uses different credentials, copy `config/config.example.php` to `config/config.local.php` and update your local values (ignored by `.gitignore` so secrets are never pushed to GitHub).

### 5. Open DORMLINK
Visit:
```
http://localhost/dormlink
```

---

## Sample Accounts (Fictional Data for Testing Only)

All accounts and records in `database/dormlink.sql` use **fictional names, placeholder emails, and local test passwords** — no real student information, real passwords, or API keys are included. **Change all passwords before any production deployment.**

| Role | Username | Password | Notes |
| --- | --- | --- | --- |
| **Administrator** | `admin` | `admin123` | User accounts, activity logs, reports |
| **Dorm Manager** | `manager` | `manager123` | Rooms, applications, occupancy, billing, visitors, announcements, violations, reports |
| **Student** | `student` | `student123` | Fictional resident (`Juan Dela Cruz`, Acacia Hall Rm 102) |
| **Student (Pending App)** | `andrea_s` | `student123` | Fictional applicant with Pending application |
| **Student (Can Re-apply)** | `angela_m` | `student123` | Fictional applicant with previously Rejected application |
| **Maintenance Staff** | `maintenance` | `maint123` | Fictional staff (`Roberto Cruz`) with assigned repair tickets |
| **Maintenance Staff 2** | `maint_elena` | `maint123` | Fictional staff (`Elena Morales`) for testing `BR-10` |
| **Deactivated Account** | `former_student` | `student123` | Demonstrates `BR-09` (login blocked, past records kept) |

---

## FRS Implementation Checklist (`FR-01` – `FR-52`)

Every **Must** and **Should** requirement (plus the **Could** requirement `FR-47`) is implemented:

| Module | Implemented Requirements | Key Files |
| --- | --- | --- |
| **1. Account Management & Auth** | `FR-01`–`FR-11` (all Must & Should, incl. 5-attempt 15-min lockout, password reset link, RBAC, audit logs) | `index.php`, `register.php`, `logout.php`, `forgot_password.php`, `reset_password.php`, `users.php`, `activity_logs.php` |
| **2. Room & Dormitory Management** | `FR-12`–`FR-16` (all Must: add/edit room, status, filters, vacant beds for Manager & Student) | `rooms.php` |
| **3. Dorm Application & Reservation** | `FR-17`–`FR-24` (all Must & Should: PDF/JPG/PNG ≤ 5 MB uploads, approve/reject with reason, cancel, notifications) | `applications.php`, `download.php` |
| **4. Occupancy Management** | `FR-25`–`FR-29` (all Must & Should: check-in, check-out, room transfer, room roster, student room view) | `occupancy.php` |
| **5. Billing & Payments** | `FR-30`–`FR-37` (all Must & Should: monthly bills, balances, proof upload, verify/reject, receipts, 7-day overdue, history) | `billing.php`, `receipt.php` |
| **6. Maintenance Requests** | `FR-38`–`FR-42` (all Must & Should: submit w/ photo, assign staff, status updates, completion notification) | `maintenance.php` |
| **7. Visitors & Announcements** | `FR-43`–`FR-47` (all Should + Could `FR-47` rule violations) | `visitors.php`, `announcements.php`, `violations.php` |
| **8. Reports** | `FR-48`–`FR-52` (all Must & Should: occupancy, payment collection, maintenance reports, PDF export, Admin/Manager only) | `reports.php`, `export_pdf.php`, `includes/simple_pdf.php` |

## Business Rules Enforced (`BR-01` – `BR-12`)
- **BR-01:** Bed capacity checked inside transactions before approval, check-in, and transfer.
- **BR-02:** One active application or room assignment per student at a time.
- **BR-03:** Rejected applications require a recorded reason.
- **BR-04:** `Full` and `Under Maintenance` rooms cannot be assigned.
- **BR-05:** Check-in requires an `Approved` application with an assigned room.
- **BR-06:** `UNIQUE(student_id, billing_month)` DB constraint + skip logic prevents duplicate monthly bills.
- **BR-07:** A bill is marked `Paid` only when verified payments total at least the amount due.
- **BR-08:** Check-out is blocked while any `Unpaid`, `Partial`, or `Overdue` bill exists.
- **BR-09:** Deactivated accounts cannot log in; all historical records are preserved.
- **BR-10:** Only the Maintenance Staff member assigned to a request can update or complete it.
- **BR-11:** Visitor entries can only be recorded for currently `Checked In` residents.
- **BR-12:** Receipt numbers are unique and protected by MySQL `BEFORE UPDATE` / `BEFORE DELETE` triggers on `payments`.

---

## Security & Privacy Notes
- Passwords hashed using PHP `password_hash()` (`PASSWORD_BCRYPT`).
- All SQL queries use PDO prepared statements (SQL injection prevention).
- State-changing forms include CSRF token verification.
- Uploaded files validated for extension (`pdf`, `jpg`, `jpeg`, `png`), actual MIME type (`finfo`), and 5 MB limit; direct PHP execution inside `uploads/` is blocked via `.htaccess`, and files are served through role-checked `download.php`.
- **Offline Password Reset (`FR-09`):** No real SMTP or API keys are committed. When SMTP is not configured locally, `forgot_password.php` displays a localhost reset link preview after creating a real expiring token in `password_resets`.
