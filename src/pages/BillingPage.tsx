import React, { useEffect, useState, useCallback } from 'react';
import {
  Receipt,
  Upload,
  CheckCircle2,
  XCircle,
  Plus,
  FileText,
  RefreshCw,
  CalendarPlus,
} from 'lucide-react';
import { api, currentMonthISO, formatDate, formatPeso, todayISO } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { FilePreviewModal } from '../components/FilePreviewModal';
import { ReceiptModal } from '../components/ReceiptModal';
import type { Bill, Payment, PaymentProof } from '../types';

export function BillingPage() {
  const { user, refreshNotifications } = useAuth();
  const { showToast } = useToast();
  const isStudent = user?.role === 'student';
  const isManager = user?.role === 'manager';

  const [tab, setTab] = useState<'bills' | 'proofs' | 'payments'>('bills');
  const [bills, setBills] = useState<Bill[]>([]);
  const [proofs, setProofs] = useState<PaymentProof[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Modals
  const [generateOpen, setGenerateOpen] = useState(false);
  const [genForm, setGenForm] = useState({
    billing_month: currentMonthISO(),
    due_date: `${currentMonthISO()}-15`,
  });

  const [proofUploadBill, setProofUploadBill] = useState<Bill | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofMeta, setProofMeta] = useState({
    claimed_amount: '',
    payment_method: 'GCash',
    reference_note: '',
  });

  const [reviewProof, setReviewProof] = useState<PaymentProof | null>(null);
  const [reviewForm, setReviewForm] = useState({
    decision: 'verify' as 'verify' | 'reject',
    amount: '',
    payment_date: todayISO(),
    payment_method: 'GCash',
    reference_number: '',
    review_note: '',
  });

  const [recordPayBill, setRecordPayBill] = useState<Bill | null>(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    payment_date: todayISO(),
    payment_method: 'Cash',
    reference_number: '',
    notes: '',
  });

  const [previewFile, setPreviewFile] = useState<{ title: string; url: string } | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<Payment | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const billQs = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const reqs: Promise<any>[] = [
        api<{ bills: Bill[] }>(`/api/billing/bills${billQs}`),
        api<{ payments: Payment[] }>('/api/billing/payments'),
      ];
      if (!isStudent) {
        reqs.push(api<{ proofs: PaymentProof[] }>('/api/billing/proofs'));
      }
      const [billsRes, payRes, proofRes] = await Promise.all(reqs);
      setBills(billsRes.bills);
      setPayments(payRes.payments);
      if (proofRes) setProofs(proofRes.proofs);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, isStudent, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const pendingProofCount = proofs.filter((p) => p.status === 'Pending').length;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api('/api/billing/bills/generate', {
        method: 'POST',
        body: JSON.stringify(genForm),
      });
      showToast(res.message, 'success');
      setGenerateOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleRefreshOverdue = async () => {
    try {
      const res = await api('/api/billing/bills/refresh-overdue', { method: 'POST' });
      showToast(res.message, 'info');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleUploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofUploadBill || !proofFile) return;
    try {
      const fd = new FormData();
      fd.append('proof', proofFile);
      fd.append('claimed_amount', proofMeta.claimed_amount);
      fd.append('payment_method', proofMeta.payment_method);
      fd.append('reference_note', proofMeta.reference_note);
      const res = await api(`/api/billing/bills/${proofUploadBill.id}/proof`, {
        method: 'POST',
        body: fd,
      });
      showToast(res.message, 'success');
      setProofUploadBill(null);
      setProofFile(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleReviewProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewProof) return;
    try {
      const res = await api(`/api/billing/proofs/${reviewProof.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision: reviewForm.decision,
          amount: reviewForm.decision === 'verify' ? Number(reviewForm.amount) : undefined,
          payment_date: reviewForm.payment_date,
          payment_method: reviewForm.payment_method,
          reference_number: reviewForm.reference_number,
          review_note: reviewForm.review_note,
        }),
      });
      showToast(res.message, 'success');
      setReviewProof(null);
      refreshNotifications();
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordPayBill) return;
    try {
      const res = await api('/api/billing/payments', {
        method: 'POST',
        body: JSON.stringify({
          bill_id: recordPayBill.id,
          amount: Number(payForm.amount),
          payment_date: payForm.payment_date,
          payment_method: payForm.payment_method,
          reference_number: payForm.reference_number,
          notes: payForm.notes,
        }),
      });
      showToast(res.message, 'success');
      setRecordPayBill(null);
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
          <h2 className="text-xl font-bold text-slate-900">Billing &amp; Payments</h2>
          <p className="text-xs text-slate-500">
            {isStudent
              ? 'View monthly bills, remaining balances, upload payment proofs, and download official receipts (FR-31, FR-32, FR-35, FR-37).'
              : 'Generate monthly bills (BR-06), verify proofs (BR-07), record payments, and issue immutable receipts (BR-12).'}
          </p>
        </div>
        {isManager && (
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={handleRefreshOverdue}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Check Overdue (FR-36)
            </button>
            <button
              onClick={() => setGenerateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold"
            >
              <CalendarPlus className="w-4 h-4" /> Generate Monthly Bills
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-200/70 p-1 rounded-xl w-fit">
        <button
          onClick={() => setTab('bills')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            tab === 'bills' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Bills ({bills.length})
        </button>
        {!isStudent && (
          <button
            onClick={() => setTab('proofs')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'proofs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Payment Proofs {pendingProofCount > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px]">{pendingProofCount}</span>}
          </button>
        )}
        <button
          onClick={() => setTab('payments')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            tab === 'payments' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {isStudent ? 'Payment History & Receipts' : 'Payments & Receipts'} ({payments.length})
        </button>
      </div>

      {/* BILLS TAB */}
      {tab === 'bills' && (
        <div className="space-y-3">
          <div className="flex gap-2 flex-wrap">
            {['all', 'Unpaid', 'Partial', 'Overdue', 'Paid'].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                  statusFilter === s
                    ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {s === 'all' ? 'All Bills' : s}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-5 py-3 text-left">Month</th>
                    {!isStudent && <th className="px-5 py-3 text-left">Resident</th>}
                    <th className="px-5 py-3 text-left">Room</th>
                    <th className="px-5 py-3 text-right">Amount Due</th>
                    <th className="px-5 py-3 text-right">Paid</th>
                    <th className="px-5 py-3 text-right">Balance</th>
                    <th className="px-5 py-3 text-left">Due Date</th>
                    <th className="px-5 py-3 text-left">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={9} className="p-8 text-center text-slate-500">Loading bills...</td></tr>
                  ) : bills.length === 0 ? (
                    <tr><td colSpan={9} className="p-8 text-center text-slate-500">No bills found.</td></tr>
                  ) : (
                    bills.map((b) => {
                      const hasPendingProof = b.proofs?.some((p) => p.status === 'Pending');
                      return (
                        <tr key={b.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3 font-mono font-semibold text-slate-900">{b.billing_month}</td>
                          {!isStudent && (
                            <td className="px-5 py-3">
                              <p className="font-semibold text-slate-900">{b.student_name}</p>
                              <p className="text-xs text-slate-500">{b.student_id_number || '—'}</p>
                            </td>
                          )}
                          <td className="px-5 py-3 text-xs text-slate-700 whitespace-nowrap">{b.building} Rm {b.room_number}</td>
                          <td className="px-5 py-3 text-right tabular-nums font-medium">{formatPeso(b.amount_due)}</td>
                          <td className="px-5 py-3 text-right tabular-nums text-emerald-700 font-medium">{formatPeso(b.paid_amount)}</td>
                          <td className="px-5 py-3 text-right tabular-nums font-bold text-slate-900">{formatPeso(b.remaining_balance)}</td>
                          <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">{formatDate(b.due_date)}</td>
                          <td className="px-5 py-3">
                            <div className="flex flex-col gap-1 items-start">
                              <StatusBadge value={b.status} />
                              {hasPendingProof && (
                                <span className="text-[10px] font-semibold text-amber-700">Proof pending review</span>
                              )}
                            </div>
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            {isStudent && b.status !== 'Paid' && (
                              <button
                                onClick={() => {
                                  setProofUploadBill(b);
                                  setProofMeta({
                                    claimed_amount: String(b.remaining_balance),
                                    payment_method: 'GCash',
                                    reference_note: '',
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#294d7a]"
                              >
                                <Upload className="w-3.5 h-3.5" /> Upload Proof
                              </button>
                            )}
                            {isManager && b.status !== 'Paid' && (
                              <button
                                onClick={() => {
                                  setRecordPayBill(b);
                                  setPayForm({
                                    amount: String(b.remaining_balance),
                                    payment_date: todayISO(),
                                    payment_method: 'Cash',
                                    reference_number: '',
                                    notes: '',
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                              >
                                <Plus className="w-3.5 h-3.5" /> Record Payment
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT PROOFS TAB (Manager/Admin) */}
      {tab === 'proofs' && !isStudent && (
        <div className="space-y-3">
          {proofs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              No uploaded payment proofs yet.
            </div>
          ) : (
            proofs.map((p) => (
              <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-slate-500">PROOF #{p.id}</span>
                    <span className="font-bold text-slate-900">{p.student_name}</span>
                    <StatusBadge value={p.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    Bill: <strong>{p.billing_month}</strong> ({p.building} Rm {p.room_number}) · Claimed: <strong>{formatPeso(p.claimed_amount || p.amount_due)}</strong> · Method: {p.payment_method || '—'} · Ref: <span className="font-mono">{p.reference_note || 'N/A'}</span>
                  </p>
                  {p.review_note && <p className="text-xs text-slate-500 italic">Note: {p.review_note}</p>}
                  <button
                    onClick={() => setPreviewFile({ title: `Payment Proof — ${p.student_name} (${p.billing_month})`, url: `/api/billing/proofs/files/${p.file_path}` })}
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 mt-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                  >
                    <FileText className="w-3.5 h-3.5" /> View Uploaded File: {p.original_name}
                  </button>
                </div>

                {isManager && p.status === 'Pending' && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => {
                        setReviewProof(p);
                        setReviewForm({
                          decision: 'verify',
                          amount: String(p.claimed_amount || p.remaining_balance || p.amount_due),
                          payment_date: todayISO(),
                          payment_method: p.payment_method || 'GCash',
                          reference_number: p.reference_note || '',
                          review_note: '',
                        });
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verify &amp; Issue Receipt
                    </button>
                    <button
                      onClick={() => {
                        setReviewProof(p);
                        setReviewForm({
                          decision: 'reject',
                          amount: '',
                          payment_date: todayISO(),
                          payment_method: p.payment_method || 'GCash',
                          reference_number: '',
                          review_note: '',
                        });
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* PAYMENTS & RECEIPTS TAB */}
      {tab === 'payments' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                <tr>
                  <th className="px-5 py-3 text-left">Receipt No.</th>
                  <th className="px-5 py-3 text-left">Date</th>
                  {!isStudent && <th className="px-5 py-3 text-left">Resident</th>}
                  <th className="px-5 py-3 text-left">Month</th>
                  <th className="px-5 py-3 text-left">Method</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-slate-500">No payments recorded yet.</td></tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-bold text-[#1E3A5F]">{p.receipt_number}</td>
                      <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">{formatDate(p.payment_date)}</td>
                      {!isStudent && (
                        <td className="px-5 py-3">
                          <p className="font-semibold text-slate-900">{p.student_name}</p>
                          <p className="text-xs text-slate-500">{p.building} Rm {p.room_number}</p>
                        </td>
                      )}
                      <td className="px-5 py-3 font-mono text-xs text-slate-700">{p.billing_month}</td>
                      <td className="px-5 py-3 text-xs text-slate-700">{p.payment_method}</td>
                      <td className="px-5 py-3 text-right font-bold tabular-nums text-emerald-700">{formatPeso(p.amount)}</td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => setActiveReceipt(p)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Receipt className="w-3.5 h-3.5" /> View Receipt
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Generate Monthly Bills Modal (FR-30, BR-06) */}
      <Modal
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="Generate Monthly Bills"
        subtitle="Creates one bill per checked-in resident based on assigned room rate. Existing bills for the same month are skipped (BR-06)."
        size="sm"
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Month (YYYY-MM) *</label>
            <input type="month" required value={genForm.billing_month} onChange={(e) => setGenForm({ ...genForm, billing_month: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date *</label>
            <input type="date" required value={genForm.due_date} onChange={(e) => setGenForm({ ...genForm, due_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setGenerateOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white">Generate Bills</button>
          </div>
        </form>
      </Modal>

      {/* Upload Payment Proof Modal (FR-32) */}
      <Modal
        open={!!proofUploadBill}
        onClose={() => setProofUploadBill(null)}
        title={`Upload Proof of Payment — ${proofUploadBill?.billing_month}`}
        subtitle={`Remaining balance: ${formatPeso(proofUploadBill?.remaining_balance)} (JPG, PNG, or PDF, max 5 MB)`}
      >
        <form onSubmit={handleUploadProof} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount Paid (₱) *</label>
              <input type="number" step="0.01" min="1" required value={proofMeta.claimed_amount} onChange={(e) => setProofMeta({ ...proofMeta, claimed_amount: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
              <select value={proofMeta.payment_method} onChange={(e) => setProofMeta({ ...proofMeta, payment_method: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                <option value="GCash">GCash</option>
                <option value="Maya">Maya</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reference Number / Note</label>
            <input value={proofMeta.reference_note} onChange={(e) => setProofMeta({ ...proofMeta, reference_note: e.target.value })} placeholder="e.g. GC-123456789" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Proof File (JPG, PNG, or PDF) *</label>
            <input type="file" required accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => setProofFile(e.target.files?.[0] || null)} className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700 file:font-semibold" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setProofUploadBill(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1E3A5F] text-white">Submit Proof</button>
          </div>
        </form>
      </Modal>

      {/* Review Proof Modal (FR-33, BR-07) */}
      <Modal
        open={!!reviewProof}
        onClose={() => setReviewProof(null)}
        title={reviewForm.decision === 'verify' ? 'Verify Payment Proof & Issue Receipt' : 'Reject Payment Proof'}
        subtitle={`${reviewProof?.student_name} — ${reviewProof?.billing_month}`}
      >
        <form onSubmit={handleReviewProof} className="space-y-4">
          {reviewForm.decision === 'verify' ? (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Verified Amount (₱) *</label>
                  <input type="number" step="0.01" min="1" required value={reviewForm.amount} onChange={(e) => setReviewForm({ ...reviewForm, amount: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date *</label>
                  <input type="date" required value={reviewForm.payment_date} onChange={(e) => setReviewForm({ ...reviewForm, payment_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Method *</label>
                  <select value={reviewForm.payment_method} onChange={(e) => setReviewForm({ ...reviewForm, payment_method: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                    <option value="GCash">GCash</option>
                    <option value="Maya">Maya</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Reference No.</label>
                  <input value={reviewForm.reference_number} onChange={(e) => setReviewForm({ ...reviewForm, reference_number: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
                </div>
              </div>
            </>
          ) : null}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {reviewForm.decision === 'verify' ? 'Verification Note' : 'Reason for Rejection *'}
            </label>
            <textarea
              rows={2}
              required={reviewForm.decision === 'reject'}
              value={reviewForm.review_note}
              onChange={(e) => setReviewForm({ ...reviewForm, review_note: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReviewProof(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button
              type="submit"
              className={`px-4 py-2 text-sm font-semibold rounded-xl text-white ${
                reviewForm.decision === 'verify' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {reviewForm.decision === 'verify' ? 'Verify & Generate Receipt' : 'Confirm Rejection'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Direct Payment Modal (FR-34, FR-35) */}
      <Modal
        open={!!recordPayBill}
        onClose={() => setRecordPayBill(null)}
        title={`Record Payment — ${recordPayBill?.billing_month}`}
        subtitle={`${recordPayBill?.student_name} · Remaining balance: ${formatPeso(recordPayBill?.remaining_balance)}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₱) *</label>
              <input type="number" step="0.01" min="1" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date *</label>
              <input type="date" required value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method *</label>
              <select value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                <option value="Cash">Cash</option>
                <option value="GCash">GCash</option>
                <option value="Maya">Maya</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Check">Check</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reference No.</label>
              <input value={payForm.reference_number} onChange={(e) => setPayForm({ ...payForm, reference_number: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <input value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRecordPayBill(null)} className="px-4 py-2 text-sm rounded-xl border border-slate-200">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">Record &amp; Issue Receipt</button>
          </div>
        </form>
      </Modal>

      <FilePreviewModal open={!!previewFile} onClose={() => setPreviewFile(null)} title={previewFile?.title || 'Preview'} url={previewFile?.url || null} />
      <ReceiptModal payment={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
