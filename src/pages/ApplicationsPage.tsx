import React, { useEffect, useState, useCallback } from 'react';
import { Plus, FileCheck2, Check, XCircle, Ban } from 'lucide-react';
import { api, formatDate, todayISO } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { FilePreviewModal } from '../components/FilePreviewModal';
import type { Application, Room } from '../types';

export function ApplicationsPage() {
  const { user, refreshNotifications } = useAuth();
  const { showToast } = useToast();
  const isStudent = user?.role === 'student';
  const isManager = user?.role === 'manager';

  const [applications, setApplications] = useState<Application[]>([]);
  const [availableRooms, setAvailableRooms] = useState<Room[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [submitOpen, setSubmitOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<Application | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [rejectTarget, setRejectTarget] = useState<Application | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [previewFile, setPreviewFile] = useState<{ title: string; url: string } | null>(null);

  const [appForm, setAppForm] = useState({
    preferred_room_type: 'Double',
    intended_start_date: todayISO(),
    intended_end_date: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    notes: '',
  });
  const [schoolIdFile, setSchoolIdFile] = useState<File | null>(null);
  const [coeFile, setCoeFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const data = await api<{ applications: Application[] }>(`/api/applications${qs}`);
      setApplications(data.applications);
      if (isManager) {
        const roomRes = await api<{ rooms: Room[] }>('/api/rooms?available_only=true');
        setAvailableRooms(roomRes.rooms);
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

  const handleSubmitApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolIdFile || !coeFile) {
      showToast('Please attach both your School ID and Certificate of Enrollment.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('preferred_room_type', appForm.preferred_room_type);
      fd.append('intended_start_date', appForm.intended_start_date);
      fd.append('intended_end_date', appForm.intended_end_date);
      fd.append('notes', appForm.notes);
      fd.append('school_id', schoolIdFile);
      fd.append('coe', coeFile);

      const res = await api('/api/applications', { method: 'POST', body: fd });
      showToast(res.message, 'success');
      setSubmitOpen(false);
      setSchoolIdFile(null);
      setCoeFile(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    try {
      const res = await api(`/api/applications/${approveTarget.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ room_id: Number(selectedRoomId) }),
      });
      showToast(res.message, 'success');
      setApproveTarget(null);
      refreshNotifications();
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      const res = await api(`/api/applications/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason }),
      });
      showToast(res.message, 'success');
      setRejectTarget(null);
      setRejectReason('');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCancel = async (app: Application) => {
    if (!window.confirm('Cancel your pending dormitory application?')) return;
    try {
      const res = await api(`/api/applications/${app.id}/cancel`, { method: 'POST' });
      showToast(res.message, 'success');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Dorm Applications &amp; Reservations</h2>
          <p className="text-xs text-slate-500">
            {isStudent
              ? 'Submit your dorm application with School ID & COE, track status, or cancel while Pending (FR-17 to FR-24).'
              : 'Review student applications, inspect uploaded documents, and assign available rooms (BR-01 to BR-04).'}
          </p>
        </div>
        {isStudent && (
          <button
            onClick={() => setSubmitOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold w-fit"
          >
            <Plus className="w-4 h-4" /> Submit Application
          </button>
        )}
      </div>

      <div className="flex gap-2 flex-wrap">
        {['all', 'Pending', 'Approved', 'Rejected', 'Cancelled'].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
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
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">Loading applications...</div>
        ) : applications.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No dormitory applications found.
          </div>
        ) : (
          applications.map((a) => (
            <div key={a.id} className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-xs font-bold text-slate-500">APP #{a.id}</span>
                    <h3 className="text-base font-bold text-slate-900">{a.student_name}</h3>
                    {a.student_id_number && <span className="text-xs text-slate-500">({a.student_id_number})</span>}
                    <StatusBadge value={a.status} />
                  </div>

                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600">
                    <span><strong>Preferred:</strong> {a.preferred_room_type}</span>
                    <span><strong>Stay:</strong> {formatDate(a.intended_start_date)} → {formatDate(a.intended_end_date)}</span>
                    <span><strong>Submitted:</strong> {formatDate(a.created_at)}</span>
                  </div>

                  {a.notes && <p className="text-xs text-slate-500 italic">“{a.notes}”</p>}

                  {a.assigned_building && (
                    <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 w-fit">
                      Assigned Room: {a.assigned_building} — Room {a.assigned_room_number} ({a.assigned_room_type})
                      {a.occupancy_status ? ` · ${a.occupancy_status}` : ''}
                    </p>
                  )}

                  {a.status === 'Rejected' && a.rejection_reason && (
                    <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                      <strong>Reason for rejection:</strong> {a.rejection_reason}
                    </p>
                  )}

                  {/* Uploaded documents */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {a.school_id_file && (
                      <button
                        onClick={() => setPreviewFile({ title: `School ID — ${a.student_name}`, url: `/api/applications/files/${a.school_id_file}` })}
                        className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 text-[#1E3A5F]" /> School ID: {a.school_id_name || 'View'}
                      </button>
                    )}
                    {a.coe_file && (
                      <button
                        onClick={() => setPreviewFile({ title: `Certificate of Enrollment — ${a.student_name}`, url: `/api/applications/files/${a.coe_file}` })}
                        className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 text-[#1E3A5F]" /> COE: {a.coe_name || 'View'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isManager && a.status === 'Pending' && (
                    <>
                      <button
                        onClick={() => {
                          setApproveTarget(a);
                          const match = availableRooms.find((r) => r.room_type === a.preferred_room_type) || availableRooms[0];
                          setSelectedRoomId(match ? String(match.id) : '');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve &amp; Assign
                      </button>
                      <button
                        onClick={() => {
                          setRejectTarget(a);
                          setRejectReason('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {isStudent && a.status === 'Pending' && (
                    <button
                      onClick={() => handleCancel(a)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
                    >
                      <Ban className="w-3.5 h-3.5" /> Cancel Application
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Submit Application Modal (FR-17, FR-18) */}
      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Submit Dormitory Application"
        subtitle="Upload School ID and Certificate of Enrollment (PDF, JPG, or PNG, max 5 MB per file)."
      >
        <form onSubmit={handleSubmitApp} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Room Type *</label>
            <select
              value={appForm.preferred_room_type}
              onChange={(e) => setAppForm({ ...appForm, preferred_room_type: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="Single">Single</option>
              <option value="Double">Double</option>
              <option value="Quad">Quad</option>
              <option value="Dormitory">Dormitory</option>
            </select>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Intended Start Date *</label>
              <input
                type="date"
                required
                value={appForm.intended_start_date}
                onChange={(e) => setAppForm({ ...appForm, intended_start_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Intended End Date *</label>
              <input
                type="date"
                required
                value={appForm.intended_end_date}
                onChange={(e) => setAppForm({ ...appForm, intended_end_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">School ID Copy (PDF/JPG/PNG) *</label>
              <input
                type="file"
                required
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setSchoolIdFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700 file:font-semibold hover:file:bg-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Certificate of Enrollment *</label>
              <input
                type="file"
                required
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setCoeFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700 file:font-semibold hover:file:bg-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Additional Notes</label>
            <textarea
              rows={2}
              value={appForm.notes}
              onChange={(e) => setAppForm({ ...appForm, notes: e.target.value })}
              placeholder="Optional roommate or floor preferences..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSubmitOpen(false)} className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white disabled:opacity-60">
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Approve Modal (FR-20, BR-01, BR-04) */}
      <Modal
        open={!!approveTarget}
        onClose={() => setApproveTarget(null)}
        title={`Approve Application #${approveTarget?.id}`}
        subtitle={`Assign an available room to ${approveTarget?.student_name} (Full & Maintenance rooms excluded per BR-04).`}
      >
        <form onSubmit={handleApprove} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Available Room * (Preferred: {approveTarget?.preferred_room_type})
            </label>
            {availableRooms.length === 0 ? (
              <p className="text-xs text-rose-700 bg-rose-50 p-3 rounded-xl border border-rose-200">
                No available rooms with vacant beds right now.
              </p>
            ) : (
              <select
                required
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">— Select a room —</option>
                {availableRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.building} — Room {r.room_number} ({r.room_type}) · {r.vacant_beds} vacant bed(s) · ₱{r.monthly_rate}/mo
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setApproveTarget(null)} className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" disabled={!selectedRoomId} className="px-4 py-2 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
              Confirm Approval &amp; Assign
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Modal (FR-21, BR-03) */}
      <Modal
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        title={`Reject Application #${rejectTarget?.id}`}
        subtitle={`Record the required reason for rejecting ${rejectTarget?.student_name}'s application (BR-03).`}
      >
        <form onSubmit={handleReject} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Rejection *</label>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Missing Certificate of Enrollment or no available rooms for the chosen dates..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700">
              Reject Application
            </button>
          </div>
        </form>
      </Modal>

      <FilePreviewModal
        open={!!previewFile}
        onClose={() => setPreviewFile(null)}
        title={previewFile?.title || 'Document Preview'}
        url={previewFile?.url || null}
      />
    </div>
  );
}
