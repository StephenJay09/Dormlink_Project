import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Edit3, Power, Unlock, Search } from 'lucide-react';
import { api, formatDate } from '../api';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import type { User } from '../types';

export function UsersPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState({
    username: '',
    full_name: '',
    email: '',
    phone: '',
    student_id_number: '',
    role: 'manager' as 'admin' | 'manager' | 'student' | 'maintenance',
    password: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ role: roleFilter, status: statusFilter, search });
      const data = await api<{ users: User[] }>(`/api/users?${qs.toString()}`);
      setUsers(data.users);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, search, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ username: '', full_name: '', email: '', phone: '', student_id_number: '', role: 'manager', password: '' });
    setCreateOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setForm({
      username: u.username,
      full_name: u.full_name,
      email: u.email,
      phone: u.phone || '',
      student_id_number: u.student_id_number || '',
      role: u.role,
      password: '',
    });
    setCreateOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        const payload: any = {
          full_name: form.full_name,
          email: form.email,
          phone: form.phone || null,
          student_id_number: form.student_id_number || null,
          role: form.role,
        };
        if (form.password.trim()) payload.password = form.password.trim();
        await api(`/api/users/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('User account updated.', 'success');
      } else {
        await api('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            username: form.username,
            full_name: form.full_name,
            email: form.email,
            phone: form.phone || undefined,
            role: form.role === 'student' ? 'manager' : form.role,
            password: form.password,
          }),
        });
        showToast('Staff account created successfully.', 'success');
      }
      setCreateOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const toggleStatus = async (u: User) => {
    const next = u.status === 'active' ? 'inactive' : 'active';
    const msg =
      next === 'inactive'
        ? `Deactivate ${u.full_name}? They will no longer be able to log in, and all past records will be kept (BR-09).`
        : `Reactivate ${u.full_name}?`;
    if (!window.confirm(msg)) return;
    try {
      const res = await api(`/api/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      showToast(res.message, 'success');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleUnlock = async (u: User) => {
    try {
      await api(`/api/users/${u.id}/unlock`, { method: 'POST' });
      showToast(`Unlocked ${u.full_name}'s account.`, 'success');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">User Accounts</h2>
          <p className="text-xs text-slate-500">Create Dorm Manager &amp; Maintenance Staff accounts, edit details, or deactivate accounts (past records preserved).</p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold w-fit"
        >
          <UserPlus className="w-4 h-4" /> Create Staff Account
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, username, email, or student ID..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">All Roles</option>
          <option value="admin">Administrator</option>
          <option value="manager">Dorm Manager</option>
          <option value="student">Student</option>
          <option value="maintenance">Maintenance Staff</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3 text-left">User</th>
                <th className="px-5 py-3 text-left">Username / ID</th>
                <th className="px-5 py-3 text-left">Role</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-left">Created</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">Loading accounts...</td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">No matching accounts found.</td>
                </tr>
              ) : (
                users.map((u) => {
                  const isLocked = u.locked_until && new Date(u.locked_until).getTime() > Date.now();
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">{u.full_name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-5 py-3">
                        <p className="font-mono text-xs text-slate-800">@{u.username}</p>
                        {u.student_id_number && <p className="text-xs text-slate-500">{u.student_id_number}</p>}
                      </td>
                      <td className="px-5 py-3"><StatusBadge value={u.role} /></td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <StatusBadge value={u.status} />
                          {isLocked && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                              Locked
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(u.created_at)}</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isLocked && (
                            <button
                              onClick={() => handleUnlock(u)}
                              title="Unlock account"
                              className="p-1.5 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => openEdit(u)}
                            title="Edit account"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => toggleStatus(u)}
                            title={u.status === 'active' ? 'Deactivate account' : 'Reactivate account'}
                            className={`p-1.5 rounded-lg border ${
                              u.status === 'active'
                                ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editing ? 'Edit User Account' : 'Create Staff Account'}
        subtitle={editing ? 'Update account details or leave password blank to keep current.' : 'Create a Dorm Manager, Maintenance Staff, or Administrator account (FR-05).'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {!editing && (
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Username *</label>
                <input
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role *</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="manager">Dorm Manager</option>
                  <option value="maintenance">Maintenance Staff</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
            <input
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {editing && (
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="admin">Administrator</option>
                  <option value="manager">Dorm Manager</option>
                  <option value="student">Student</option>
                  <option value="maintenance">Maintenance Staff</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student ID (if applicable)</label>
                <input
                  value={form.student_id_number}
                  onChange={(e) => setForm({ ...form, student_id_number: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {editing ? 'New Password (optional)' : 'Password *'}
            </label>
            <input
              type="password"
              required={!editing}
              minLength={6}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={editing ? 'Leave blank to keep unchanged' : 'At least 6 characters'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white hover:bg-[#294d7a]"
            >
              {editing ? 'Save Changes' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
