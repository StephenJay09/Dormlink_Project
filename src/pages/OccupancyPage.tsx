import React, { useEffect, useState, useCallback } from 'react';
import { LogIn, LogOut, ArrowLeftRight, BedDouble, Users, AlertCircle } from 'lucide-react';
import { api, formatDate, formatPeso, todayISO } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import type { Occupancy, Room } from '../types';

export function OccupancyPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isStudent = user?.role === 'student';
  const isManager = user?.role === 'manager';

  const [occupancies, setOccupancies] = useState<Occupancy[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomFilter, setRoomFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Student view state (FR-29)
  const [myRoomData, setMyRoomData] = useState<{ current: any; roommates: any[]; history: any[] } | null>(null);

  // Modals
  const [checkInTarget, setCheckInTarget] = useState<Occupancy | null>(null);
  const [checkOutTarget, setCheckOutTarget] = useState<Occupancy | null>(null);
  const [transferTarget, setTransferTarget] = useState<Occupancy | null>(null);
  const [actionDate, setActionDate] = useState(todayISO());
  const [transferRoomId, setTransferRoomId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (isStudent) {
        const data = await api('/api/occupancy/my-room');
        setMyRoomData(data);
      } else {
        const qs = new URLSearchParams({ room_id: roomFilter, status: statusFilter });
        const [occRes, roomRes] = await Promise.all([
          api<{ occupancies: Occupancy[] }>(`/api/occupancy?${qs.toString()}`),
          api<{ rooms: Room[] }>('/api/rooms'),
        ]);
        setOccupancies(occRes.occupancies);
        setRooms(roomRes.rooms);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [isStudent, roomFilter, statusFilter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInTarget) return;
    try {
      const res = await api(`/api/occupancy/${checkInTarget.id}/check-in`, {
        method: 'POST',
        body: JSON.stringify({ check_in_date: actionDate }),
      });
      showToast(res.message, 'success');
      setCheckInTarget(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkOutTarget) return;
    try {
      const res = await api(`/api/occupancy/${checkOutTarget.id}/check-out`, {
        method: 'POST',
        body: JSON.stringify({ check_out_date: actionDate }),
      });
      showToast(res.message, 'success');
      setCheckOutTarget(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    try {
      const res = await api(`/api/occupancy/${transferTarget.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({ new_room_id: Number(transferRoomId) }),
      });
      showToast(res.message, 'success');
      setTransferTarget(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // ==================== STUDENT VIEW (FR-29) ====================
  if (isStudent) {
    if (loading) return <div className="p-8 text-center text-sm text-slate-500">Loading your room details...</div>;
    const current = myRoomData?.current;
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Room Assignment</h2>
          <p className="text-xs text-slate-500">Your current building, room number, check-in date, and roommates (FR-29).</p>
        </div>

        {!current ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <BedDouble className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-800">No Active Room Assignment</p>
            <p className="text-xs text-slate-500">Submit a dormitory application on the Applications page to reserve a bed.</p>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{current.building}{current.floor ? ` · ${current.floor}` : ''}</p>
                  <h3 className="text-2xl font-bold text-slate-900 mt-0.5">Room {current.room_number}</h3>
                </div>
                <StatusBadge value={current.status} />
              </div>

              <dl className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Room Type</dt>
                  <dd className="font-semibold text-slate-900">{current.room_type} ({current.bed_capacity} beds)</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Monthly Rate</dt>
                  <dd className="font-semibold text-[#1E3A5F] tabular-nums">{formatPeso(current.monthly_rate)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Check-In Date</dt>
                  <dd className="font-semibold text-slate-900">{current.check_in_date ? formatDate(current.check_in_date) : 'Awaiting check-in'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Intended Stay</dt>
                  <dd className="font-medium text-slate-800 text-xs">{formatDate(current.intended_start_date)} – {formatDate(current.intended_end_date)}</dd>
                </div>
              </dl>
              {current.description && <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">{current.description}</p>}
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-4 h-4 text-[#1E3A5F]" />
                <h3 className="font-bold text-slate-900">Roommates</h3>
              </div>
              {myRoomData?.roommates.length === 0 ? (
                <p className="text-xs text-slate-500">No other residents assigned to this room right now.</p>
              ) : (
                <div className="space-y-3">
                  {myRoomData?.roommates.map((rm, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{rm.full_name}</p>
                        <p className="text-xs text-slate-500">{rm.student_id_number || 'Student'}</p>
                      </div>
                      <StatusBadge value={rm.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== MANAGER / ADMIN VIEW (FR-25..FR-28) ====================
  const transferOptions = rooms.filter(
    (r) => r.status === 'Available' && r.vacant_beds > 0 && r.id !== transferTarget?.room_id
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Occupancy Management</h2>
        <p className="text-xs text-slate-500">
          Record check-ins (BR-05), check-outs (blocked with unpaid/overdue bills per BR-08), room transfers (FR-27), and view room rosters (FR-28).
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center">
        <select value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
          <option value="all">All Rooms</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>{r.building} — Room {r.room_number} ({r.occupied_beds}/{r.bed_capacity})</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
          <option value="all">All Statuses</option>
          <option value="Assigned">Assigned (Awaiting Check-In)</option>
          <option value="Checked In">Checked In</option>
          <option value="Checked Out">Checked Out</option>
        </select>
        <span className="ml-auto text-xs text-slate-500 font-medium">{occupancies.length} record(s)</span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3 text-left">Resident</th>
                <th className="px-5 py-3 text-left">Room</th>
                <th className="px-5 py-3 text-left">Check-In</th>
                <th className="px-5 py-3 text-left">Check-Out</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading occupancy records...</td></tr>
              ) : occupancies.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-500">No residents found for the selected filters.</td></tr>
              ) : (
                occupancies.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{o.student_name}</p>
                      <p className="text-xs text-slate-500">{o.student_id_number || o.student_email}</p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{o.building} — Room {o.room_number}</p>
                      <p className="text-xs text-slate-500">{o.room_type} · {formatPeso(o.monthly_rate)}/mo</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-700">{formatDate(o.check_in_date)}</td>
                    <td className="px-5 py-3 text-xs text-slate-700">{formatDate(o.check_out_date)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge value={o.status} />
                        {o.status === 'Checked In' && o.unpaid_bills_count > 0 && (
                          <span title="Has unpaid/overdue bills — check-out blocked (BR-08)" className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                            <AlertCircle className="w-3 h-3" /> {o.unpaid_bills_count} unpaid
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {isManager && (
                        <div className="inline-flex gap-1.5">
                          {o.status === 'Assigned' && (
                            <button
                              onClick={() => { setCheckInTarget(o); setActionDate(todayISO()); }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              <LogIn className="w-3.5 h-3.5" /> Check In
                            </button>
                          )}
                          {(o.status === 'Assigned' || o.status === 'Checked In') && (
                            <button
                              onClick={() => {
                                setTransferTarget(o);
                                setTransferRoomId('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" /> Transfer
                            </button>
                          )}
                          {o.status === 'Checked In' && (
                            <button
                              onClick={() => { setCheckOutTarget(o); setActionDate(todayISO()); }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                            >
                              <LogOut className="w-3.5 h-3.5" /> Check Out
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Check-In Modal */}
      <Modal open={!!checkInTarget} onClose={() => setCheckInTarget(null)} title="Record Resident Check-In" subtitle={`${checkInTarget?.student_name} → ${checkInTarget?.building} Room ${checkInTarget?.room_number}`} size="sm">
        <form onSubmit={handleCheckIn} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Check-In Date *</label>
            <input type="date" required value={actionDate} onChange={(e) => setActionDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCheckInTarget(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-emerald-600 text-white">Confirm Check-In</button>
          </div>
        </form>
      </Modal>

      {/* Check-Out Modal */}
      <Modal open={!!checkOutTarget} onClose={() => setCheckOutTarget(null)} title="Record Resident Check-Out" subtitle={`${checkOutTarget?.student_name} — ${checkOutTarget?.building} Room ${checkOutTarget?.room_number}`} size="sm">
        <form onSubmit={handleCheckOut} className="space-y-4">
          {checkOutTarget && checkOutTarget.unpaid_bills_count > 0 && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <strong>BR-08 Warning:</strong> This resident has {checkOutTarget.unpaid_bills_count} unpaid/partial/overdue bill(s). Check-out will be blocked until all balances are cleared.
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Check-Out Date *</label>
            <input type="date" required value={actionDate} onChange={(e) => setActionDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCheckOutTarget(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-rose-600 text-white">Confirm Check-Out</button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal open={!!transferTarget} onClose={() => setTransferTarget(null)} title="Transfer Resident to Another Room" subtitle={`Currently in ${transferTarget?.building} Room ${transferTarget?.room_number}`} size="sm">
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Destination Available Room *</label>
            <select required value={transferRoomId} onChange={(e) => setTransferRoomId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
              <option value="">— Select room —</option>
              {transferOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.building} — Room {r.room_number} ({r.vacant_beds} vacant · ₱{r.monthly_rate}/mo)
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTransferTarget(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" disabled={!transferRoomId} className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white disabled:opacity-50">Confirm Transfer</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
