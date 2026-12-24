import React, { useState } from 'react';
import { Building2, ShieldCheck, BedDouble, Receipt, Wrench, MailCheck, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../api';
import { Modal } from '../components/Modal';

const DEMO_ACCOUNTS = [
  { role: 'Administrator', username: 'admin', pass: 'admin123', badge: 'bg-purple-100 text-purple-800', desc: 'Accounts, Logs & Reports' },
  { role: 'Dorm Manager', username: 'manager', pass: 'manager123', badge: 'bg-blue-100 text-blue-800', desc: 'Rooms, Apps, Billing, Visitors' },
  { role: 'Student Resident', username: 'student', pass: 'student123', badge: 'bg-teal-100 text-teal-800', desc: 'Apply, Bills, Maintenance' },
  { role: 'Maintenance Staff', username: 'maintenance', pass: 'maint123', badge: 'bg-amber-100 text-amber-800', desc: 'Assigned Repair Queue' },
];

export function LoginPage({ onOpenReset }: { onOpenReset: (token: string) => void }) {
  const { login, register } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Registration state (FR-04)
  const [regForm, setRegForm] = useState({
    student_id_number: '',
    full_name: '',
    email: '',
    username: '',
    phone: '',
    password: '',
  });

  // Forgot password state (FR-09)
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [resetPreview, setResetPreview] = useState<{
    to: string;
    subject: string;
    reset_path: string;
    expires_at: string;
  } | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(username.trim(), password);
      showToast(`Welcome back, ${user.full_name}!`, 'success');
    } catch (err: any) {
      setError(err.message || 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register({
        student_id_number: regForm.student_id_number.trim(),
        full_name: regForm.full_name.trim(),
        email: regForm.email.trim(),
        username: regForm.username.trim() || undefined,
        phone: regForm.phone.trim() || undefined,
        password: regForm.password,
      });
      showToast(`Account created! Welcome to DORMLINK, ${user.full_name}.`, 'success');
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotSending(true);
    setResetPreview(null);
    try {
      const res = await api('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      showToast(res.message, 'success');
      if (res.demo_email_preview) {
        setResetPreview(res.demo_email_preview);
      }
    } catch (err: any) {
      showToast(err.message || 'Could not process request.', 'error');
    } finally {
      setForgotSending(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F6F8FB]">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-6 bg-[#10243D] text-white flex-col justify-between p-10 xl:p-14 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #34d399 0%, transparent 45%), radial-gradient(circle at 80% 80%, #38bdf8 0%, transparent 45%)',
          }}
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
            <Building2 className="w-6 h-6 text-emerald-300" />
          </div>
          <div>
            <p className="text-xl font-extrabold font-display tracking-tight">DORMLINK</p>
            <p className="text-xs text-slate-300">IT353A · BSIT 3C · Group 1 DYNAMITE</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 my-auto py-10">
          <h1 className="text-3xl xl:text-4xl font-extrabold font-display leading-tight">
            Integrated Dormitory Management &amp; Student Accommodation
          </h1>
          <p className="text-slate-300 text-sm xl:text-base max-w-lg leading-relaxed">
            Manage room availability, student applications, check-in/check-out records, monthly billing with immutable receipts, maintenance requests, visitor logs, and PDF reports in one unified portal.
          </p>

          <div className="grid grid-cols-2 gap-3 max-w-lg pt-2">
            {[
              { icon: BedDouble, label: 'Real-time Bed Tracking' },
              { icon: Receipt, label: 'Auto Billing & Receipts' },
              { icon: Wrench, label: 'Maintenance Dispatch' },
              { icon: ShieldCheck, label: 'Role-Based Access Control' },
            ].map((f) => (
              <div
                key={f.label}
                className="flex items-center gap-2.5 bg-white/8 border border-white/10 rounded-xl px-3.5 py-2.5"
              >
                <f.icon className="w-4 h-4 text-emerald-300 shrink-0" />
                <span className="text-xs font-medium text-slate-100">{f.label}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          University Student Housing System · Secure Local SQLite Deployment
        </p>
      </div>

      {/* Right Auth Panel */}
      <div className="lg:col-span-7 xl:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 justify-center">
            <div className="w-10 h-10 rounded-xl bg-[#10243D] flex items-center justify-center">
              <Building2 className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <p className="text-lg font-extrabold font-display text-[#10243D] leading-none">DORMLINK</p>
              <p className="text-[11px] text-slate-500">Dormitory Management System</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div className="flex rounded-xl bg-slate-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError('');
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${
                  tab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError('');
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${
                  tab === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Student Sign Up
              </button>
            </div>

            {error && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                {error}
              </div>
            )}

            {tab === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. manager, student, admin"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotOpen(true);
                        setResetPreview(null);
                      }}
                      className="text-xs font-medium text-[#1E3A5F] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Student ID Number *</label>
                    <input
                      type="text"
                      required
                      value={regForm.student_id_number}
                      onChange={(e) => setRegForm({ ...regForm, student_id_number: e.target.value })}
                      placeholder="2026-00201"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Username (optional)</label>
                    <input
                      type="text"
                      value={regForm.username}
                      onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                      placeholder="Defaults to ID no."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={regForm.full_name}
                    onChange={(e) => setRegForm({ ...regForm, full_name: e.target.value })}
                    placeholder="Juan Dela Cruz"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="student@dormlink.edu.ph"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    placeholder="At least 6 characters"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Creating account...' : 'Create Student Account'}
                </button>
              </form>
            )}
          </div>

          {/* Demo Account Quick-Fill */}
          {tab === 'login' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2.5">
                Quick-Fill Demo Accounts (All 4 Roles)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword(acc.pass);
                      setError('');
                    }}
                    className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-[#1E3A5F]/40 hover:bg-slate-50 transition-colors"
                  >
                    <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ${acc.badge}`}>
                      {acc.role}
                    </span>
                    <p className="text-xs font-mono text-slate-700 mt-1">
                      {acc.username} / {acc.pass}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">{acc.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Forgot Password Modal (FR-09) */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Your Password"
        subtitle="Enter your registered email address to receive a password reset link (FR-09)."
        size="sm"
      >
        <form onSubmit={handleForgot} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Registered Email Address</label>
            <input
              type="email"
              required
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="e.g. stephen.manigos@dormlink.edu.ph"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 focus:border-[#1E3A5F]"
            />
          </div>
          <button
            type="submit"
            disabled={forgotSending}
            className="w-full py-2.5 rounded-xl bg-[#1E3A5F] hover:bg-[#294d7a] text-white text-sm font-semibold disabled:opacity-60"
          >
            {forgotSending ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        {resetPreview && (
          <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
            <div className="flex items-center gap-2 text-emerald-800 text-xs font-bold">
              <MailCheck className="w-4 h-4" />
              Simulated Email Inbox Preview
            </div>
            <p className="text-xs text-emerald-900">
              <strong>To:</strong> {resetPreview.to}
            </p>
            <p className="text-xs text-emerald-900">
              <strong>Subject:</strong> {resetPreview.subject}
            </p>
            <button
              type="button"
              onClick={() => {
                const token = new URLSearchParams(resetPreview.reset_path.split('?')[1]).get('token') || '';
                setForgotOpen(false);
                onOpenReset(token);
              }}
              className="inline-flex items-center gap-1.5 mt-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              Open Reset Link <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
