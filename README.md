<<<<<<< HEAD
# DORMLINK: Integrated Dormitory Management and Student Accommodation System

**IT353A · BSIT 3C · Group 1 — DYNAMITE**  
*Leader:* Rowena M. Dynaque  
*Members:* Stephen Jay D. Manigos, Niko Castro, Feliciano Mallari, Jofel Manangot

---

## Tech Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts
- **Backend:** Node.js (v24+), Express, TypeScript, Zod validation, Multer uploads, PDFKit PDF export
- **Database:** Built-in SQLite (`node:sqlite` — zero native build setup required!) stored in `data/dormlink.db`
- **File Uploads:** Stored locally in `uploads/` (`applications/`, `payments/`, `maintenance/`), validated for PDF/JPG/PNG and max 5 MB per file

---

## Quick Start

1. **Install dependencies** (already installed if you ran `npm install`):
   ```bash
   npm install
   ```

2. **Start development mode** (runs Express API on `:3001` and Vite frontend on `:5173`):
   ```bash
   npm run dev
   ```
   Open **http://localhost:5173** in your browser.

3. **Production build & run:**
   ```bash
   npm run build
   npm start
   ```
   Open **http://localhost:3001**.

4. **Reset demo database anytime:**
   ```bash
   npx tsx server/seed.ts --reset
   ```

---

## Demo Accounts (All 4 Roles)

| Role | Username | Password | Notes |
| --- | --- | --- | --- |
| **Administrator** | `admin` | `admin123` | User accounts, activity logs, reports |
| **Dorm Manager** | `manager` | `manager123` | Rooms, applications, check-in/out, billing, visitors, announcements, violations, reports |
| **Student** | `student` | `student123` | Stephen Jay D. Manigos — assigned to Acacia Hall Rm 102 |
| **Student (Pending App)** | `claire` | `student123` | Claire Santos — has a Pending application |
| **Student (No Active App)** | `paolo` | `student123` | Paolo Reyes — previously rejected, ready to re-apply |
| **Maintenance Staff** | `maintenance` | `maint123` | Ramon Villanueva — assigned open/in-progress tickets |
| **Deactivated Account** | `former_student` | `student123` | Demonstrates BR-09 (login blocked, past records preserved) |

---

## FRS Coverage Summary

- **Module 1 (Account Management & Auth):** `FR-01`–`FR-11` — Login, 5-attempt 15-min lockout (`FR-02`), logout, student registration, admin CRUD/deactivation, forgot/reset password with local email preview link (`FR-09`), strict role-based UI & API access (`FR-10`), activity logs (`FR-11`).
- **Module 2 (Room & Dormitory Management):** `FR-12`–`FR-16` — Add/edit rooms, statuses (`Available`, `Full`, `Under Maintenance`), filters, real-time vacant bed counts for Managers & Students.
- **Module 3 (Dorm Application & Room Reservation):** `FR-17`–`FR-24` — Application submission with School ID & COE uploads (PDF/JPG/PNG ≤ 5 MB), review/preview docs, approve & assign room, reject with reason, student cancel while pending, in-app notifications.
- **Module 4 (Occupancy Management):** `FR-25`–`FR-29` — Check-in, check-out (blocked on unpaid/overdue bills), room transfer, room roster, student room & roommate view.
- **Module 5 (Billing & Payments):** `FR-30`–`FR-37` — Batch monthly bill generation, bills & remaining balances, proof of payment upload, manager verify/reject, direct payment recording, immutable unique receipt numbers (`RCP-YYYY-#####`), automatic overdue status after 7 days, payment history.
- **Module 6 (Maintenance Requests):** `FR-38`–`FR-42` — Submit with optional photo, manager assign to Maintenance Staff, assigned-only status update to In Progress / Completed, completion notification.
- **Module 7 (Visitors, Announcements & Violations):** `FR-43`–`FR-47` — Visitor log filtered by date, time-out recording, pinned announcements, dormitory rule violations (`FR-47`).
- **Module 8 (Reports):** `FR-48`–`FR-52` — Occupancy by building for selected date, payment collection report, maintenance status report, real PDF downloads via PDFKit, restricted strictly to Admin & Dorm Manager.

## Business Rules Enforced Server-Side (`BR-01`–`BR-12`)
- **BR-01:** Transactions verify room bed capacity before approve, check-in, and transfer.
- **BR-02:** Blocks duplicate active applications/assignments per student.
- **BR-03:** Rejecting an application requires a non-empty reason.
- **BR-04:** `Full` and `Under Maintenance` rooms cannot be assigned.
- **BR-05:** Check-in requires an `Approved` application with an assigned room.
- **BR-06:** `UNIQUE(student_id, billing_month)` DB constraint + skip logic prevents duplicate monthly bills.
- **BR-07:** Bill becomes `Paid` only when verified payments sum to ≥ amount due.
- **BR-08:** Check-out blocked while any `Unpaid`, `Partial`, or `Overdue` bill exists.
- **BR-09:** Deactivated accounts cannot log in; sessions cleared; historical records preserved.
- **BR-10:** Only the assigned Maintenance Staff member can update or complete a request.
- **BR-11:** Visitor entries allowed only for residents currently `Checked In`.
- **BR-12:** Receipt numbers are `UNIQUE` and protected by SQLite `BEFORE UPDATE` / `BEFORE DELETE` triggers plus no edit/delete endpoints.
=======
# Dormlink_Project
A web-based Dormitory Management and Student Accommodation System designed to manage room reservations, tenant records, payments, maintenance requests, and dormitory information.
>>>>>>> c4b356a03864d25563d758fe5cfc73b8dbadbe58
