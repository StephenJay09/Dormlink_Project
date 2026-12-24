import { useEffect, useState, useCallback } from 'react';
import { Download, BedDouble, Receipt, Wrench } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { api, formatDate, formatPeso, todayISO } from '../api';
import { useToast } from '../components/Toast';
import { StatusBadge } from '../components/StatusBadge';

type ReportType = 'occupancy' | 'payments' | 'maintenance';

export function ReportsPage() {
  const { showToast } = useToast();
  const [reportType, setReportType] = useState<ReportType>('occupancy');
  const [date, setDate] = useState(todayISO());
  const [startDate, setStartDate] = useState(
    new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(todayISO());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        reportType === 'occupancy'
          ? `date=${date}`
          : `start_date=${startDate}&end_date=${endDate}`;
      const res = await api(`/api/reports/${reportType}?${qs}`);
      setData(res);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [reportType, date, startDate, endDate, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const pdfUrl =
    reportType === 'occupancy'
      ? `/api/reports/occupancy/pdf?date=${date}`
      : `/api/reports/${reportType}/pdf?start_date=${startDate}&end_date=${endDate}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Reports &amp; PDF Exports</h2>
          <p className="text-xs text-slate-500">
            Generate occupancy, payment collection, and maintenance reports with PDF export. Restricted to Admin &amp; Dorm Manager (FR-48 to FR-52).
          </p>
        </div>
        <a
          href={pdfUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold w-fit"
        >
          <Download className="w-4 h-4" /> Export PDF
        </a>
      </div>

      {/* Report Selector + Date Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex gap-1 bg-slate-100 p-1 rounded-xl w-fit flex-wrap">
          {[
            { key: 'occupancy' as ReportType, label: 'Occupancy', icon: BedDouble },
            { key: 'payments' as ReportType, label: 'Payment Collection', icon: Receipt },
            { key: 'maintenance' as ReportType, label: 'Maintenance', icon: Wrench },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setReportType(t.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                reportType === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs">
          {reportType === 'occupancy' ? (
            <>
              <label className="font-semibold text-slate-600">As of Date:</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm" />
            </>
          ) : (
            <>
              <label className="font-semibold text-slate-600">From:</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm" />
              <label className="font-semibold text-slate-600">To:</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm" />
            </>
          )}
        </div>
      </div>

      {loading || !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">Generating report...</div>
      ) : reportType === 'occupancy' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-xs text-slate-500 font-semibold">Total Beds</p><p className="text-2xl font-bold mt-1 tabular-nums">{data.totals.total_beds}</p></div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-xs text-slate-500 font-semibold">Occupied / Reserved</p><p className="text-2xl font-bold mt-1 text-[#1E3A5F] tabular-nums">{data.totals.occupied_beds}</p></div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-xs text-slate-500 font-semibold">Vacant Beds</p><p className="text-2xl font-bold mt-1 text-emerald-700 tabular-nums">{data.totals.vacant_beds}</p></div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-xs text-slate-500 font-semibold">Occupancy Rate</p><p className="text-2xl font-bold mt-1 tabular-nums">{data.totals.occupancy_rate}%</p></div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h3 className="font-bold text-slate-900 mb-4">Occupied vs. Vacant Beds by Building ({formatDate(date)})</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.rows} barSize={32}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="building" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="occupied_beds" name="Occupied Beds" fill="#1E3A5F" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="vacant_beds" name="Vacant Beds" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Building</th>
                  <th className="px-5 py-3 text-right">Rooms</th>
                  <th className="px-5 py-3 text-right">Total Beds</th>
                  <th className="px-5 py-3 text-right">Occupied</th>
                  <th className="px-5 py-3 text-right">Vacant</th>
                  <th className="px-5 py-3 text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.map((r: any) => (
                  <tr key={r.building}>
                    <td className="px-5 py-3 font-semibold text-slate-900">{r.building}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{r.total_rooms}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{r.total_beds}</td>
                    <td className="px-5 py-3 text-right tabular-nums font-medium text-[#1E3A5F]">{r.occupied_beds}</td>
                    <td className="px-5 py-3 text-right tabular-nums font-medium text-emerald-700">{r.vacant_beds}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{r.occupancy_rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : reportType === 'payments' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-xs text-slate-500 font-semibold">Total Collected</p><p className="text-2xl font-bold mt-1 text-emerald-700 tabular-nums">{formatPeso(data.totals.total_collected)}</p></div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-xs text-slate-500 font-semibold">Transactions</p><p className="text-2xl font-bold mt-1 tabular-nums">{data.totals.transaction_count}</p></div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4"><p className="text-xs text-slate-500 font-semibold">Date Range</p><p className="text-sm font-bold mt-2 text-slate-800">{formatDate(startDate)} — {formatDate(endDate)}</p></div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="px-5 py-3 text-left">Receipt #</th>
                    <th className="px-5 py-3 text-left">Date</th>
                    <th className="px-5 py-3 text-left">Resident</th>
                    <th className="px-5 py-3 text-left">Room</th>
                    <th className="px-5 py-3 text-left">Method</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.length === 0 ? (
                    <tr><td colSpan={6} className="p-8 text-center text-slate-500">No payments in this date range.</td></tr>
                  ) : (
                    data.rows.map((r: any) => (
                      <tr key={r.receipt_number}>
                        <td className="px-5 py-3 font-mono text-xs font-bold text-[#1E3A5F]">{r.receipt_number}</td>
                        <td className="px-5 py-3 text-xs text-slate-600">{formatDate(r.payment_date)}</td>
                        <td className="px-5 py-3 font-medium text-slate-900">{r.student_name}</td>
                        <td className="px-5 py-3 text-xs text-slate-600">{r.building} Rm {r.room_number}</td>
                        <td className="px-5 py-3 text-xs">{r.payment_method}</td>
                        <td className="px-5 py-3 text-right font-bold tabular-nums text-emerald-700">{formatPeso(r.amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {data.by_status.map((s: any) => (
              <div key={s.status} className="bg-white rounded-2xl border border-slate-200 p-4">
                <StatusBadge value={s.status} />
                <p className="text-2xl font-bold mt-2 tabular-nums text-slate-900">{s.count}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="px-5 py-3 text-left">ID</th>
                    <th className="px-5 py-3 text-left">Date</th>
                    <th className="px-5 py-3 text-left">Category</th>
                    <th className="px-5 py-3 text-left">Room</th>
                    <th className="px-5 py-3 text-left">Assigned Staff</th>
                    <th className="px-5 py-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.length === 0 ? (
                    <tr><td colSpan={6} className="p-8 text-center text-slate-500">No requests in this date range.</td></tr>
                  ) : (
                    data.rows.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3 font-mono text-xs text-slate-500">#{r.id}</td>
                        <td className="px-5 py-3 text-xs text-slate-600">{formatDate(r.created_date)}</td>
                        <td className="px-5 py-3 font-medium text-slate-900">{r.category}</td>
                        <td className="px-5 py-3 text-xs text-slate-600">{r.building ? `${r.building} Rm ${r.room_number}` : 'N/A'}</td>
                        <td className="px-5 py-3 text-xs text-slate-600">{r.assigned_to_name || 'Unassigned'}</td>
                        <td className="px-5 py-3"><StatusBadge value={r.status} /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
