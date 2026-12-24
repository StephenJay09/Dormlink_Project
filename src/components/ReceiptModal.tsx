import { Printer, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Modal } from './Modal';
import { formatDate, formatPeso } from '../api';
import type { Payment } from '../types';

export function ReceiptModal({
  payment,
  onClose,
}: {
  payment: Payment | null;
  onClose: () => void;
}) {
  if (!payment) return null;

  return (
    <Modal open={!!payment} onClose={onClose} title="Official Payment Receipt" subtitle="Immutable system-generated receipt (BR-12)" size="md">
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
        <div className="bg-[#1E3A5F] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-lg font-extrabold tracking-tight font-display">DORMLINK</p>
            <p className="text-xs text-slate-300">Dormitory Management Office</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] uppercase tracking-wider text-slate-300">Receipt No.</p>
            <p className="font-mono text-sm font-bold text-emerald-300">{payment.receipt_number}</p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-dashed border-slate-200">
            <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
              <CheckCircle2 className="w-4 h-4" />
              Payment Verified & Recorded
            </div>
            <span className="text-xs text-slate-500">{formatDate(payment.payment_date)}</span>
          </div>

          <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Resident Name</dt>
              <dd className="font-semibold text-slate-900">{payment.student_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Student ID</dt>
              <dd className="font-medium text-slate-800">{payment.student_id_number || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Room Assignment</dt>
              <dd className="font-medium text-slate-800">
                {payment.building} — Room {payment.room_number}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Billing Month</dt>
              <dd className="font-medium text-slate-800">{payment.billing_month}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Payment Method</dt>
              <dd className="font-medium text-slate-800">{payment.payment_method}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Reference No.</dt>
              <dd className="font-medium text-slate-800 font-mono text-xs">{payment.reference_number || 'N/A'}</dd>
            </div>
          </dl>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600">Amount Paid</span>
            <span className="text-2xl font-bold text-[#1E3A5F] tabular-nums">{formatPeso(payment.amount)}</span>
          </div>

          {payment.notes && (
            <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
              <span className="font-semibold">Notes:</span> {payment.notes}
            </p>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-500">
            <span>Recorded by: {payment.recorded_by_name}</span>
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" /> Read-only receipt
            </span>
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2 mt-4 no-print">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          Close
        </button>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#1E3A5F] text-white hover:bg-[#294d7a]"
        >
          <Printer className="w-4 h-4" /> Print Receipt
        </button>
      </div>
    </Modal>
  );
}
