import React, { useEffect, useState, useCallback } from 'react';
import { Plus, ShieldAlert } from 'lucide-react';
import { api, formatDate, todayISO } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import type { RuleViolation } from '../types';

export function ViolationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isManager = user?.role === 'manager';
  const isStudent = user?.role === 'student';

  const [violations, setViolations] = useState<RuleViolation[]>([]);
  const [residents, setResidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    resident_id: '',
    violation_date: todayISO(),
    category: 'Noise / Quiet Hours',
    severity: 'Warning' as 'Warning' | 'Minor' | 'Major',
    description: '',
    action_taken: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<{ violations: RuleViolation[] }>('/api/campus/violations');
      setViolations(data.violations);
      if (isManager) {
        const sRes = await api<{ students: any[] }>('/api/users/students');
        setResidents(sRes.students);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [isManager, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/campus/violations', {
        method: 'POST',
        body: JSON.stringify({ ...form, resident_id: Number(form.resident_id) }),
      });
      showToast('Rule violation recorded.', 'success');
      setOpen(false);
      setForm({ resident_id: '', violation_date: todayISO(), category: 'Noise / Quiet Hours', severity: 'Warning', description: '', action_taken: '' });
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Dormitory Rule Violations</h2>
          <p className="text-xs text-slate-500">
            {isStudent ? 'Your personal record of dormitory rule notices.' : 'Record and track resident dormitory rule violations (FR-47).'}
          </p>
        </div>
        {isManager && (
          <button
            onClick={() => {
              setForm((f) => ({ ...f, resident_id: residents[0] ? String(residents[0].id) : '' }));
              setOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold w-fit"
          >
            <Plus className="w-4 h-4" /> Record Violation
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3 text-left">Date</th>
                {!isStudent && <th className="px-5 py-3 text-left">Resident</th>}
                <th className="px-5 py-3 text-left">Category</th>
                <th className="px-5 py-3 text-left">Severity</th>
                <th className="px-5 py-3 text-left">Description</th>
                <th className="px-5 py-3 text-left">Action Taken</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading records...</td></tr>
              ) : violations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-slate-500">
                    <ShieldAlert className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No dormitory rule violations recorded.
                  </td>
                </tr>
              ) : (
                violations.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">{formatDate(v.violation_date)}</td>
                    {!isStudent && (
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">{v.resident_name}</p>
                        <p className="text-xs text-slate-500">{v.student_id_number || '—'}</p>
                      </td>
                    )}
                    <td className="px-5 py-3 text-xs font-medium text-slate-800">{v.category}</td>
                    <td className="px-5 py-3"><StatusBadge value={v.severity} /></td>
                    <td className="px-5 py-3 text-xs text-slate-700">{v.description}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{v.action_taken || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Record Rule Violation (FR-47)">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Resident *</label>
            <select required value={form.resident_id} onChange={(e) => setForm({ ...form, resident_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
              <option value="">— Select resident —</option>
              {residents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} {s.building ? `(${s.building} Rm ${s.room_number})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
              <input type="date" required value={form.violation_date} onChange={(e) => setForm({ ...form, violation_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                <option>Noise / Quiet Hours</option>
                <option>Curfew</option>
                <option>Unauthorized Guest</option>
                <option>Cleanliness</option>
                <option>Property Damage</option>
                <option>General Conduct</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Severity</label>
              <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as any })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                <option value="Warning">Warning</option>
                <option value="Minor">Minor</option>
                <option value="Major">Major</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
            <textarea required minLength={5} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Action Taken</label>
            <input value={form.action_taken} onChange={(e) => setForm({ ...form, action_taken: e.target.value })} placeholder="e.g. Issued verbal and written warning" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white">Save Violation</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
