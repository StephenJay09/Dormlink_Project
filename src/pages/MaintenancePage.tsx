import React, { useEffect, useState, useCallback } from 'react';
import { Plus, UserPlus, CheckCircle2, Image as ImageIcon, PlayCircle } from 'lucide-react';
import { api, formatDate } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { FilePreviewModal } from '../components/FilePreviewModal';
import type { MaintenanceRequest } from '../types';

const CATEGORIES = ['Electrical', 'Plumbing', 'Furniture', 'Appliance', 'Air Conditioning', 'Internet/Wi-Fi', 'Safety/Lock', 'Other'];

export function MaintenancePage() {
  const { user, refreshNotifications } = useAuth();
  const { showToast } = useToast();
  const isStudent = user?.role === 'student';
  const isManager = user?.role === 'manager';
  const isStaff = user?.role === 'maintenance';

  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [staffList, setStaffList] = useState<Array<{ id: number; full_name: string }>>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [submitOpen, setSubmitOpen] = useState(false);
  const [form, setForm] = useState({ category: 'Electrical', priority: 'Normal', description: '' });
  const [photo, setPhoto] = useState<File | null>(null);

  const [assignTarget, setAssignTarget] = useState<MaintenanceRequest | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState('');

  const [updateTarget, setUpdateTarget] = useState<MaintenanceRequest | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'In Progress' | 'Completed'>('In Progress');
  const [staffNotes, setStaffNotes] = useState('');

  const [previewFile, setPreviewFile] = useState<{ title: string; url: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const data = await api<{ requests: MaintenanceRequest[] }>(`/api/maintenance${qs}`);
      setRequests(data.requests);
      if (isManager) {
        const sRes = await api<{ staff: any[] }>('/api/users/maintenance-staff');
        setStaffList(sRes.staff);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, isManager, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('category', form.category);
      fd.append('priority', form.priority);
      fd.append('description', form.description);
      if (photo) fd.append('photo', photo);
      const res = await api('/api/maintenance', { method: 'POST', body: fd });
      showToast(res.message, 'success');
      setSubmitOpen(false);
      setForm({ category: 'Electrical', priority: 'Normal', description: '' });
      setPhoto(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    try {
      const res = await api(`/api/maintenance/${assignTarget.id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ staff_id: Number(selectedStaffId) }),
      });
      showToast(res.message, 'success');
      setAssignTarget(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateTarget) return;
    try {
      const res = await api(`/api/maintenance/${updateTarget.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: updateStatus, staff_notes: staffNotes }),
      });
      showToast(res.message, 'success');
      setUpdateTarget(null);
      setStaffNotes('');
      refreshNotifications();
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Maintenance Requests</h2>
          <p className="text-xs text-slate-500">
            {isStudent && 'Submit repair requests with optional photos and track their status (FR-38, FR-41, FR-42).'}
            {isManager && 'Review resident maintenance tickets and assign them to Maintenance Staff (FR-39).'}
            {isStaff && 'View your assigned requests and update status to In Progress or Completed (FR-40, BR-10).'}
            {user?.role === 'admin' && 'Read-only overview of all dormitory maintenance requests.'}
          </p>
        </div>
        {isStudent && (
          <button
            onClick={() => setSubmitOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold w-fit"
          >
            <Plus className="w-4 h-4" /> New Request
          </button>
        )}
      </div>

      <div className="flex gap-2 flex-wrap">
        {['all', 'Open', 'Assigned', 'In Progress', 'Completed'].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
              statusFilter === s
                ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {s === 'all' ? 'All' : s}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">Loading requests...</div>
        ) : requests.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">No maintenance requests found.</div>
        ) : (
          requests.map((r) => (
            <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-slate-500">REQ #{r.id}</span>
                  <h3 className="font-bold text-slate-900">{r.category}</h3>
                  <StatusBadge value={r.priority} />
                  <StatusBadge value={r.status} />
                </div>
                <p className="text-sm text-slate-700">{r.description}</p>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500 pt-1">
                  <span><strong>Room:</strong> {r.building ? `${r.building} — Room ${r.room_number}` : 'N/A'}</span>
                  <span><strong>Reported by:</strong> {r.student_name}</span>
                  <span><strong>Submitted:</strong> {formatDate(r.created_at)}</span>
                  <span><strong>Assigned to:</strong> {r.assigned_to_name || 'Unassigned'}</span>
                </div>
                {r.staff_notes && (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 mt-1">
                    <strong>Staff notes:</strong> {r.staff_notes}
                  </p>
                )}
                {r.photo_file && (
                  <button
                    onClick={() => setPreviewFile({ title: `Maintenance Photo — REQ #${r.id}`, url: `/api/maintenance/files/${r.photo_file}` })}
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 mt-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                  >
                    <ImageIcon className="w-3.5 h-3.5" /> View Attached Photo
                  </button>
                )}
              </div>

              <div className="flex gap-2 shrink-0">
                {isManager && r.status !== 'Completed' && (
                  <button
                    onClick={() => {
                      setAssignTarget(r);
                      setSelectedStaffId(r.assigned_to ? String(r.assigned_to) : String(staffList[0]?.id || ''));
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> {r.assigned_to ? 'Reassign' : 'Assign Staff'}
                  </button>
                )}
                {isStaff && r.status !== 'Completed' && (
                  <>
                    {r.status !== 'In Progress' && (
                      <button
                        onClick={() => {
                          setUpdateTarget(r);
                          setUpdateStatus('In Progress');
                          setStaffNotes(r.staff_notes || '');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                      >
                        <PlayCircle className="w-3.5 h-3.5" /> Start Work
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setUpdateTarget(r);
                        setUpdateStatus('Completed');
                        setStaffNotes(r.staff_notes || '');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Completed
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Submit Request Modal (FR-38) */}
      <Modal open={submitOpen} onClose={() => setSubmitOpen(false)} title="Submit Maintenance Request" subtitle="Describe the issue and attach an optional photo (JPG, PNG, or PDF, max 5 MB).">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                <option value="Low">Low</option>
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
            <textarea required minLength={5} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe what needs repair..." className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Optional Photo</label>
            <input type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => setPhoto(e.target.files?.[0] || null)} className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700 file:font-semibold" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSubmitOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white">Submit Request</button>
          </div>
        </form>
      </Modal>

      {/* Assign Staff Modal (FR-39) */}
      <Modal open={!!assignTarget} onClose={() => setAssignTarget(null)} title={`Assign Request #${assignTarget?.id}`} subtitle="Only the assigned Maintenance Staff can update or complete this request (BR-10)." size="sm">
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Maintenance Staff Member *</label>
            <select required value={selectedStaffId} onChange={(e) => setSelectedStaffId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
              <option value="">— Select staff —</option>
              {staffList.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignTarget(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" disabled={!selectedStaffId} className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white">Assign</button>
          </div>
        </form>
      </Modal>

      {/* Staff Update Status Modal (FR-40) */}
      <Modal open={!!updateTarget} onClose={() => setUpdateTarget(null)} title={`Mark Request #${updateTarget?.id} as ${updateStatus}`} size="sm">
        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Work Notes (optional)</label>
            <textarea rows={3} value={staffNotes} onChange={(e) => setStaffNotes(e.target.value)} placeholder="Describe work done or parts replaced..." className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUpdateTarget(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className={`px-4 py-2 text-sm font-semibold rounded-xl text-white ${updateStatus === 'Completed' ? 'bg-emerald-600' : 'bg-indigo-600'}`}>
              Confirm {updateStatus}
            </button>
          </div>
        </form>
      </Modal>

      <FilePreviewModal open={!!previewFile} onClose={() => setPreviewFile(null)} title={previewFile?.title || 'Photo'} url={previewFile?.url || null} />
    </div>
  );
}
