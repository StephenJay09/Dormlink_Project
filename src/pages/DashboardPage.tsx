import { useEffect, useState } from 'react';
import {
  Users,
  BedDouble,
  FileText,
  Receipt,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  Megaphone,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { api, formatDate, formatDateTime, formatPeso } from '../api';
import { useAuth } from '../context/AuthContext';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import type { NavKey } from '../components/Layout';

export function DashboardPage({ onNavigate }: { onNavigate: (page: NavKey) => void }) {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, [user?.id]);

  if (loading || !data) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading dashboard...</div>;
  }

  // ==================== ADMINISTRATOR ====================
  if (data.role === 'admin') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Welcome, {user?.full_name}</h2>
            <p className="text-sm text-slate-500">System-wide overview of user accounts, occupancy, collections, and audit activity.</p>
          </div>
          <button
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-sm font-semibold hover:bg-[#294d7a] w-fit"
          >
            View Reports <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Active Users" value={`${s.active_users} / ${s.total_users}`} sublabel={`${s.students} students · ${s.managers} manager(s)`} icon={<Users className="w-5 h-5" />} accent="navy" />
          <StatCard label="Bed Occupancy" value={`${s.occupied_beds} / ${s.total_beds}`} sublabel={`${Math.max(0, s.total_beds - s.occupied_beds)} beds vacant`} icon={<BedDouble className="w-5 h-5" />} accent="teal" />
          <StatCard label="Total Collected" value={formatPeso(s.total_collected)} sublabel="All verified receipts" icon={<Receipt className="w-5 h-5" />} accent="indigo" />
          <StatCard label="Open Maintenance" value={s.open_maintenance} sublabel="Awaiting completion" icon={<Wrench className="w-5 h-5" />} accent="amber" />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Recent System Activity</h3>
            <button onClick={() => onNavigate('activity')} className="text-xs font-semibold text-[#1E3A5F] hover:underline">
              View all logs →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                <tr>
                  <th className="px-6 py-3 text-left">User</th>
                  <th className="px-6 py-3 text-left">Action</th>
                  <th className="px-6 py-3 text-left">Details</th>
                  <th className="px-6 py-3 text-left">Date / Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_logs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-medium text-slate-900 whitespace-nowrap">{log.user_name}</td>
                    <td className="px-6 py-3 whitespace-nowrap">
                      <span className="font-mono text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded">{log.action}</span>
                    </td>
                    <td className="px-6 py-3 text-slate-600">{log.details}</td>
                    <td className="px-6 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==================== DORM MANAGER ====================
  if (data.role === 'manager') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Operations Dashboard</h2>
            <p className="text-sm text-slate-500">Live dormitory status, pending applications, payment verifications, and maintenance.</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onNavigate('applications')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Review Apps ({s.pending_applications})
            </button>
            <button
              onClick={() => onNavigate('billing')}
              className="px-3.5 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#294d7a]"
            >
              Verify Proofs ({s.pending_proofs})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Checked-In Residents" value={s.checked_in_residents} sublabel={`${s.awaiting_checkin} approved awaiting check-in`} icon={<DoorOpen className="w-5 h-5" />} accent="teal" />
          <StatCard label="Pending Applications" value={s.pending_applications} sublabel={`${s.total_beds - (s.checked_in_residents + s.awaiting_checkin)} vacant beds available`} icon={<FileText className="w-5 h-5" />} accent="amber" />
          <StatCard label="Monthly Collections" value={formatPeso(s.month_collected)} sublabel={`${s.pending_proofs} proof(s) awaiting review`} icon={<Receipt className="w-5 h-5" />} accent="navy" />
          <StatCard label="Overdue / Maintenance" value={`${s.overdue_bills} / ${s.open_maintenance}`} sublabel="Overdue bills · Active repairs" icon={<AlertTriangle className="w-5 h-5" />} accent="rose" />
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
            <h3 className="font-bold text-slate-900 mb-4">Bed Occupancy by Building</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.occupancy_by_building} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="building" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="occupied_beds" name="Occupied / Reserved" fill="#1E3A5F" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="vacant_beds" name="Vacant Beds" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Pending Applications</h3>
              <button onClick={() => onNavigate('applications')} className="text-xs font-semibold text-[#1E3A5F] hover:underline">
                Manage →
              </button>
            </div>
            <div className="divide-y divide-slate-100 flex-1">
              {data.pending_applications.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500">All applications have been reviewed.</p>
              ) : (
                data.pending_applications.map((a: any) => (
                  <div key={a.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{a.student_name}</p>
                      <p className="text-xs text-slate-500">
                        {a.preferred_room_type} · Start {formatDate(a.intended_start_date)}
                      </p>
                    </div>
                    <StatusBadge value="Pending" />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== STUDENT ====================
  if (data.role === 'student') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Hello, {user?.full_name}</h2>
          <p className="text-sm text-slate-500">Your dormitory accommodation summary, balance, and campus announcements.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Room Assignment"
            value={data.my_room ? `Rm ${data.my_room.room_number}` : 'Unassigned'}
            sublabel={data.my_room ? `${data.my_room.building} · ${data.my_room.status}` : 'Apply for a dorm room'}
            icon={<BedDouble className="w-5 h-5" />}
            accent="navy"
          />
          <StatCard
            label="Application Status"
            value={data.latest_application?.status || 'None'}
            sublabel={data.latest_application ? `Preferred: ${data.latest_application.preferred_room_type}` : 'No application submitted'}
            icon={<FileText className="w-5 h-5" />}
            accent="teal"
          />
          <StatCard
            label="Remaining Balance"
            value={formatPeso(data.balance_due)}
            sublabel={data.overdue_count > 0 ? `${data.overdue_count} overdue bill(s)` : 'All accounts current'}
            icon={<Receipt className="w-5 h-5" />}
            accent={data.overdue_count > 0 ? 'rose' : 'indigo'}
          />
          <StatCard
            label="Open Requests"
            value={data.open_maintenance}
            sublabel="Active maintenance tickets"
            icon={<Wrench className="w-5 h-5" />}
            accent="amber"
          />
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#1E3A5F]" />
                <h3 className="font-bold text-slate-900">Dormitory Announcements</h3>
              </div>
              <button onClick={() => onNavigate('announcements')} className="text-xs font-semibold text-[#1E3A5F] hover:underline">
                View all →
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {data.announcements.map((a: any) => (
                <div key={a.id} className="px-6 py-4">
                  <div className="flex items-center gap-2 mb-1">
                    {a.is_pinned ? (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Pinned</span>
                    ) : null}
                    <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{a.category}</span>
                    <span className="text-xs text-slate-400 ml-auto">{formatDate(a.created_at)}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{a.title}</p>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">{a.message}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <h3 className="font-bold text-slate-900 mb-2">Quick Actions</h3>
            {[
              { key: 'rooms' as NavKey, title: 'Browse Available Rooms', desc: 'View buildings, rates, and vacant bed counts' },
              { key: 'applications' as NavKey, title: 'Dorm Application', desc: 'Submit or track your room application' },
              { key: 'billing' as NavKey, title: 'Bills & Payment History', desc: 'Upload proof of payment or view receipts' },
              { key: 'maintenance' as NavKey, title: 'Report Maintenance Issue', desc: 'Request repairs for your room' },
            ].map((item) => (
              <button
                key={item.key}
                onClick={() => onNavigate(item.key)}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-[#1E3A5F]/40 hover:bg-slate-50 flex items-center justify-between transition-colors"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-500">{item.desc}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== MAINTENANCE STAFF ====================
  const s = data.stats;
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Maintenance Workspace</h2>
        <p className="text-sm text-slate-500">Requests assigned to you by the Dorm Manager (BR-10).</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Assigned" value={s.total_assigned} icon={<Wrench className="w-5 h-5" />} accent="navy" />
        <StatCard label="Pending Start" value={s.assigned} icon={<Clock className="w-5 h-5" />} accent="amber" />
        <StatCard label="In Progress" value={s.in_progress} icon={<AlertTriangle className="w-5 h-5" />} accent="indigo" />
        <StatCard label="Completed" value={s.completed} icon={<CheckCircle2 className="w-5 h-5" />} accent="teal" />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900">Active Work Queue</h3>
          <button onClick={() => onNavigate('maintenance')} className="text-xs font-semibold text-[#1E3A5F] hover:underline">
            Manage all →
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {data.queue.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No active maintenance requests assigned right now.</p>
          ) : (
            data.queue.map((req: any) => (
              <div key={req.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-500">#{req.id}</span>
                    <span className="text-sm font-bold text-slate-900">{req.category}</span>
                    <StatusBadge value={req.priority} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{req.description}</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {req.building ? `${req.building} Room ${req.room_number}` : 'No room'} · Reported by {req.student_name}
                  </p>
                </div>
                <StatusBadge value={req.status} />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
