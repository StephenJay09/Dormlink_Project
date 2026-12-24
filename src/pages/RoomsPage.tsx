import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Edit3, BedDouble, Building2 } from 'lucide-react';
import { api, formatPeso } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import type { Room } from '../types';

export function RoomsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isManager = user?.role === 'manager';

  const [rooms, setRooms] = useState<Room[]>([]);
  const [buildings, setBuildings] = useState<string[]>([]);
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Room | null>(null);
  const [form, setForm] = useState({
    building: 'Acacia Hall',
    room_number: '',
    room_type: 'Double' as Room['room_type'],
    bed_capacity: 2,
    monthly_rate: 3500,
    floor: '',
    description: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        building: buildingFilter,
        room_type: typeFilter,
        status: statusFilter,
      });
      const data = await api<{ rooms: Room[]; buildings: string[] }>(`/api/rooms?${qs.toString()}`);
      setRooms(data.rooms);
      setBuildings(data.buildings);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [buildingFilter, typeFilter, statusFilter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm({ building: 'Acacia Hall', room_number: '', room_type: 'Double', bed_capacity: 2, monthly_rate: 3500, floor: '', description: '' });
    setModalOpen(true);
  };

  const openEdit = (r: Room) => {
    setEditing(r);
    setForm({
      building: r.building,
      room_number: r.room_number,
      room_type: r.room_type,
      bed_capacity: r.bed_capacity,
      monthly_rate: r.monthly_rate,
      floor: r.floor || '',
      description: r.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api(`/api/rooms/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        showToast('Room details updated.', 'success');
      } else {
        await api('/api/rooms', { method: 'POST', body: JSON.stringify(form) });
        showToast('Room added successfully.', 'success');
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleStatusChange = async (r: Room, status: Room['status']) => {
    try {
      const res = await api(`/api/rooms/${r.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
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
          <h2 className="text-xl font-bold text-slate-900">Rooms &amp; Dormitory Buildings</h2>
          <p className="text-xs text-slate-500">
            {isManager
              ? 'Add rooms, edit details, update status, and monitor real-time vacant beds (FR-12 to FR-16).'
              : 'Browse dormitory rooms, monthly rates, and current vacant bed availability (FR-16).'}
          </p>
        </div>
        {isManager && (
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold w-fit"
          >
            <Plus className="w-4 h-4" /> Add Room
          </button>
        )}
      </div>

      {/* Filters (FR-15) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center">
        <select value={buildingFilter} onChange={(e) => setBuildingFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
          <option value="all">All Buildings</option>
          {buildings.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
          <option value="all">All Room Types</option>
          <option value="Single">Single</option>
          <option value="Double">Double</option>
          <option value="Quad">Quad</option>
          <option value="Dormitory">Dormitory</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
          <option value="all">All Statuses</option>
          <option value="Available">Available</option>
          <option value="Full">Full</option>
          <option value="Under Maintenance">Under Maintenance</option>
        </select>
        <span className="ml-auto text-xs text-slate-500 font-medium">{rooms.length} room(s)</span>
      </div>

      {/* Room Cards Grid */}
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">Loading rooms...</div>
      ) : rooms.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No rooms match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {rooms.map((r) => {
            const fillPct = r.bed_capacity > 0 ? Math.min(100, Math.round((r.occupied_beds / r.bed_capacity) * 100)) : 0;
            return (
              <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5" /> {r.building}{r.floor ? ` · ${r.floor}` : ''}
                      </p>
                      <h3 className="text-lg font-bold text-slate-900 mt-0.5">Room {r.room_number}</h3>
                    </div>
                    <StatusBadge value={r.status} />
                  </div>

                  <div className="flex items-center gap-2 mt-3">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">{r.room_type}</span>
                    <span className="text-sm font-bold text-[#1E3A5F] tabular-nums ml-auto">
                      {formatPeso(r.monthly_rate)}<span className="text-xs font-normal text-slate-500">/mo</span>
                    </span>
                  </div>

                  {r.description && <p className="text-xs text-slate-500 mt-2.5 line-clamp-2">{r.description}</p>}

                  {/* Vacant Beds Indicator (FR-16) */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-600 font-medium flex items-center gap-1">
                        <BedDouble className="w-3.5 h-3.5" /> {r.occupied_beds} / {r.bed_capacity} occupied
                      </span>
                      <span className={`font-bold tabular-nums ${r.vacant_beds > 0 && r.status === 'Available' ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {r.vacant_beds} vacant bed{r.vacant_beds === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          r.status === 'Under Maintenance' ? 'bg-rose-400' : fillPct >= 100 ? 'bg-slate-400' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {isManager && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <select
                      value={r.status}
                      onChange={(e) => handleStatusChange(r, e.target.value as Room['status'])}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium bg-white"
                    >
                      <option value="Available">Available</option>
                      <option value="Full">Full</option>
                      <option value="Under Maintenance">Under Maintenance</option>
                    </select>
                    <button
                      onClick={() => openEdit(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Room Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.building} Room ${editing.room_number}` : 'Add New Dormitory Room'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Building *</label>
              <input required value={form.building} onChange={(e) => setForm({ ...form, building: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Room Number *</label>
              <input required value={form.room_number} onChange={(e) => setForm({ ...form, room_number: e.target.value })} placeholder="e.g. 204" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Room Type *</label>
              <select value={form.room_type} onChange={(e) => setForm({ ...form, room_type: e.target.value as any })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                <option value="Single">Single</option>
                <option value="Double">Double</option>
                <option value="Quad">Quad</option>
                <option value="Dormitory">Dormitory</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bed Capacity *</label>
              <input type="number" min={1} max={20} required value={form.bed_capacity} onChange={(e) => setForm({ ...form, bed_capacity: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Rate (₱) *</label>
              <input type="number" min={0} step="0.01" required value={form.monthly_rate} onChange={(e) => setForm({ ...form, monthly_rate: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Floor</label>
            <input value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} placeholder="e.g. 2nd Floor" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 text-slate-700">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white hover:bg-[#294d7a]">
              {editing ? 'Save Changes' : 'Add Room'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
