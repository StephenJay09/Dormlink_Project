const styleMap: Record<string, string> = {
  // Positive
  Available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Checked In': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  // Warning / Pending
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Partial: 'bg-amber-50 text-amber-700 border-amber-200',
  Assigned: 'bg-sky-50 text-sky-700 border-sky-200',
  'In Progress': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Open: 'bg-amber-50 text-amber-700 border-amber-200',
  Warning: 'bg-amber-50 text-amber-700 border-amber-200',
  Minor: 'bg-orange-50 text-orange-700 border-orange-200',
  High: 'bg-orange-50 text-orange-700 border-orange-200',
  Full: 'bg-slate-100 text-slate-700 border-slate-300',

  // Danger
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
  'Under Maintenance': 'bg-rose-50 text-rose-700 border-rose-200',
  Major: 'bg-rose-50 text-rose-700 border-rose-200',
  Urgent: 'bg-rose-50 text-rose-700 border-rose-200',
  inactive: 'bg-slate-100 text-slate-500 border-slate-200',
  Inactive: 'bg-slate-100 text-slate-500 border-slate-200',

  // Neutral
  Unpaid: 'bg-slate-100 text-slate-700 border-slate-200',
  Cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
  'Checked Out': 'bg-slate-100 text-slate-600 border-slate-200',
  Low: 'bg-slate-100 text-slate-600 border-slate-200',
  Normal: 'bg-sky-50 text-sky-700 border-sky-200',

  // Roles
  admin: 'bg-purple-50 text-purple-700 border-purple-200',
  manager: 'bg-blue-50 text-blue-700 border-blue-200',
  student: 'bg-teal-50 text-teal-700 border-teal-200',
  maintenance: 'bg-amber-50 text-amber-700 border-amber-200',
};

const labelMap: Record<string, string> = {
  admin: 'Administrator',
  manager: 'Dorm Manager',
  student: 'Student',
  maintenance: 'Maintenance Staff',
  active: 'Active',
  inactive: 'Inactive',
};

export function StatusBadge({ value }: { value: string }) {
  const cls = styleMap[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  const label = labelMap[value] || value;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${cls}`}>
      {label}
    </span>
  );
}
