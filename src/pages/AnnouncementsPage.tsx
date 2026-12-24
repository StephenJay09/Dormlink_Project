import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Pin, Trash2, Megaphone } from 'lucide-react';
import { api, formatDateTime } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import type { Announcement } from '../types';

export function AnnouncementsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isManager = user?.role === 'manager';

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    message: '',
    category: 'General',
    is_pinned: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<{ announcements: Announcement[] }>('/api/campus/announcements');
      setAnnouncements(data.announcements);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/campus/announcements', { method: 'POST', body: JSON.stringify(form) });
      showToast('Announcement posted.', 'success');
      setOpen(false);
      setForm({ title: '', message: '', category: 'General', is_pinned: false });
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this announcement?')) return;
    try {
      await api(`/api/campus/announcements/${id}`, { method: 'DELETE' });
      showToast('Announcement deleted.', 'success');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Announcements</h2>
          <p className="text-xs text-slate-500">Official dormitory notices, schedules, and reminders (FR-45, FR-46).</p>
        </div>
        {isManager && (
          <button
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold w-fit"
          >
            <Plus className="w-4 h-4" /> Post Announcement
          </button>
        )}
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">Loading announcements...</div>
        ) : announcements.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">No announcements posted yet.</div>
        ) : (
          announcements.map((a) => (
            <div key={a.id} className={`bg-white rounded-2xl border p-6 ${a.is_pinned ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200'}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {a.is_pinned ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        <Pin className="w-3 h-3" /> Pinned
                      </span>
                    ) : null}
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">{a.category}</span>
                    <span className="text-xs text-slate-400">{formatDateTime(a.created_at)} · Posted by {a.posted_by_name}</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#1E3A5F] shrink-0" /> {a.title}
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{a.message}</p>
                </div>
                {isManager && (
                  <button
                    onClick={() => handleDelete(a.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Delete announcement"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Post New Announcement">
        <form onSubmit={handlePost} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                <option value="General">General</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Billing">Billing</option>
                <option value="Policy">Policy</option>
                <option value="Event">Event</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-5 cursor-pointer">
              <input type="checkbox" checked={form.is_pinned} onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })} className="rounded border-slate-300" />
              Pin to top
            </label>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
            <textarea required minLength={5} rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white">Post Announcement</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
