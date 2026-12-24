export type UserRole = 'admin' | 'manager' | 'student' | 'maintenance';

export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string;
  student_id_number: string | null;
  phone: string | null;
  role: UserRole;
  status: 'active' | 'inactive';
  failed_attempts?: number;
  locked_until?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Room {
  id: number;
  building: string;
  room_number: string;
  room_type: 'Single' | 'Double' | 'Quad' | 'Dormitory';
  bed_capacity: number;
  monthly_rate: number;
  status: 'Available' | 'Full' | 'Under Maintenance';
  floor: string | null;
  description: string | null;
  occupied_beds: number;
  checked_in_count?: number;
  vacant_beds: number;
}

export interface Application {
  id: number;
  student_id: number;
  student_name: string;
  student_id_number: string | null;
  student_email: string;
  student_phone: string | null;
  preferred_room_type: 'Single' | 'Double' | 'Quad' | 'Dormitory';
  intended_start_date: string;
  intended_end_date: string;
  notes: string | null;
  school_id_file: string | null;
  school_id_name: string | null;
  coe_file: string | null;
  coe_name: string | null;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  assigned_room_id: number | null;
  assigned_building: string | null;
  assigned_room_number: string | null;
  assigned_room_type: string | null;
  rejection_reason: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  occupancy_status: string | null;
  check_in_date: string | null;
  created_at: string;
}

export interface Occupancy {
  id: number;
  student_id: number;
  application_id: number;
  room_id: number;
  check_in_date: string | null;
  check_out_date: string | null;
  status: 'Assigned' | 'Checked In' | 'Checked Out';
  student_name: string;
  student_id_number: string | null;
  student_email: string;
  student_phone: string | null;
  building: string;
  room_number: string;
  room_type: string;
  monthly_rate: number;
  bed_capacity: number;
  unpaid_bills_count: number;
}

export interface PaymentProof {
  id: number;
  bill_id: number;
  student_id: number;
  file_path: string;
  original_name: string;
  reference_note: string | null;
  claimed_amount: number | null;
  payment_method: string | null;
  status: 'Pending' | 'Verified' | 'Rejected';
  review_note: string | null;
  reviewed_by_name?: string | null;
  reviewed_at: string | null;
  created_at: string;
  billing_month?: string;
  amount_due?: number;
  remaining_balance?: number;
  student_name?: string;
  student_id_number?: string;
  building?: string;
  room_number?: string;
}

export interface Bill {
  id: number;
  student_id: number;
  room_id: number;
  billing_month: string;
  amount_due: number;
  paid_amount: number;
  remaining_balance: number;
  due_date: string;
  status: 'Unpaid' | 'Partial' | 'Paid' | 'Overdue';
  student_name: string;
  student_id_number: string | null;
  building: string;
  room_number: string;
  proofs: PaymentProof[];
}

export interface Payment {
  id: number;
  bill_id: number;
  student_id: number;
  amount: number;
  payment_date: string;
  payment_method: string;
  receipt_number: string;
  reference_number: string | null;
  notes: string | null;
  billing_month: string;
  amount_due: number;
  student_name: string;
  student_id_number: string | null;
  student_email: string;
  building: string;
  room_number: string;
  recorded_by_name: string;
}

export interface MaintenanceRequest {
  id: number;
  student_id: number;
  student_name: string;
  student_id_number: string | null;
  room_id: number | null;
  building: string | null;
  room_number: string | null;
  category: string;
  description: string;
  photo_file: string | null;
  photo_name: string | null;
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  status: 'Open' | 'Assigned' | 'In Progress' | 'Completed';
  assigned_to: number | null;
  assigned_to_name: string | null;
  assigned_at: string | null;
  staff_notes: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface Visitor {
  id: number;
  visitor_name: string;
  purpose: string | null;
  contact_number: string | null;
  resident_id: number;
  resident_name: string;
  student_id_number: string | null;
  building: string | null;
  room_number: string | null;
  visit_date: string;
  time_in: string;
  time_out: string | null;
  recorded_by_name: string;
}

export interface Announcement {
  id: number;
  title: string;
  message: string;
  category: string;
  is_pinned: number;
  posted_by_name: string;
  created_at: string;
}

export interface RuleViolation {
  id: number;
  resident_id: number;
  resident_name: string;
  student_id_number: string | null;
  violation_date: string;
  category: string;
  severity: 'Warning' | 'Minor' | 'Major';
  description: string;
  action_taken: string | null;
  recorded_by_name: string;
}

export interface ActivityLog {
  id: number;
  user_id: number | null;
  user_name: string;
  user_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  details: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  link: string | null;
  is_read: number;
  created_at: string;
}
