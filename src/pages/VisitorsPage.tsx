import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Clock, LogOut } from 'lucide-react';
import { api, formatDate, todayISO } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import type { Visitor } from '../types';

export function VisitorsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isManager = user?.role === 'manager';

  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [activeResidents, setActiveResidents] = useState<any[]>([]);
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const nowTime = () => new Date().toTimeString().slice(0, 5);
  const [form, setForm] = useState({
    visitor_name: '',
    resident_id: '',
    visit_date: todayISO(),
    time_in: nowTime(),
    time_out: '',
    purpose: '',
    contact_number: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = dateFilter ? `?date=${dateFilter}` : '';
      const [visRes, resRes] = await Promise.all([
        api<{ visitors: Visitor[] }>(`/api/campus/visitors${qs}`),
        api<{ residents: any[] }>('/api/occupancy/active-residents'),
      ]);
      setVisitors(visRes.visitors);
      setActiveResidents(resRes.residents);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [dateFilter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/campus/visitors', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          resident_id: Number(form.resident_id),
          time_out: form.time_out || undefined,
        }),
      });
      showToast('Visitor entry recorded.', 'success');
      setOpen(false);
      setForm({ visitor_name: '', resident_id: '', visit_date: todayISO(), time_in: nowTime(), time_out: '', purpose: '', contact_number: '' });
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleTimeOut = async (v: Visitor) => {
    try {
      await api(`/api/campus/visitors/${v.id}/timeout`, {
        method: 'PATCH',
        body: JSON.stringify({ time_out: nowTime() }),
      });
      showToast(`Recorded time out for ${v.visitor_name}.`, 'success');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Visitor Log</h2>
          <p className="text-xs text-slate-500">
            Track dormitory visitors by date. Entries can only be recorded for currently checked-in residents (FR-43, FR-44, BR-11).
          </p>
        </div>
        {isManager && (
          <button
            onClick={() => {
              setForm((f) => ({ ...f, time_in: nowTime(), resident_id: activeResidents[0] ? String(activeResidents[0].student_id) : '' }));
              setOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold w-fit"
          >
            <Plus className="w-4 h-4" /> Log Visitor Entry
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center">
        <label className="text-xs font-semibold text-slate-600">Filter by Date:</label>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm"
        />
        {dateFilter && (
          <button onClick={() => setDateFilter('')} className="text-xs font-medium text-[#1E3A5F] hover:underline">
            Clear filter
          </button>
        )}
        <span className="ml-auto text-xs text-slate-500 font-medium">{visitors.length} entry(ies)</span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3 text-left">Visitor</th>
                <th className="px-5 py-3 text-left">Resident Visited</th>
                <th className="px-5 py-3 text-left">Purpose</th>
                <th className="px-5 py-3 text-left">Date</th>
                <th className="px-5 py-3 text-left">Time In / Out</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading visitor log...</td></tr>
              ) : visitors.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-500">No visitor entries found.</td></tr>
              ) : (
                visitors.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{v.visitor_name}</p>
                      {v.contact_number && <p className="text-xs text-slate-500">{v.contact_number}</p>}
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{v.resident_name}</p>
                      <p className="text-xs text-slate-500">{v.building ? `${v.building} Rm ${v.room_number}` : '—'}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">{v.purpose || '—'}</td>
                    <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">{formatDate(v.visit_date)}</td>
                    <td className="px-5 py-3 text-xs font-mono whitespace-nowrap">
                      <span className="text-emerald-700 font-semibold">{v.time_in}</span>
                      {' → '}
                      {v.time_out ? (
                        <span className="text-slate-700">{v.time_out}</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-sans font-semibold">
                          <Clock className="w-3 h-3" /> Inside
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {isManager && !v.time_out && (
                        <button
                          onClick={() => handleTimeOut(v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <LogOut className="w-3.5 h-3.5" /> Record Time Out
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Log Visitor Entry" subtitle="Only currently checked-in residents are selectable (BR-11).">
        <form onSubmit={handleLog} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Visitor's Full Name *</label>
            <input required value={form.visitor_name} onChange={(e) => setForm({ ...form, visitor_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Resident Visited (Checked In Only) *</label>
            <select required value={form.resident_id} onChange={(e) => setForm({ ...form, resident_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
              <option value="">— Select checked-in resident —</option>
              {activeResidents.map((r) => (
                <option key={r.student_id} value={r.student_id}>
                  {r.full_name} ({r.building} Rm {r.room_number})
                </option>
              ))}
            </select>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
              <input type="date" required value={form.visit_date} onChange={(e) => setForm({ ...form, visit_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Time In *</label>
              <input type="time" required value={form.time_in} onChange={(e) => setForm({ ...form, time_in: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Time Out (optional)</label>
              <input type="time" value={form.time_out} onChange={(e) => setForm({ ...form, time_out: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose</label>
              <input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="e.g. Family visit" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Number</label>
              <input value={form.contact_number} onChange={(e) => setForm({ ...form, contact_number: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white">Save Entry</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
