import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: 'navy' | 'teal' | 'amber' | 'rose' | 'indigo';
}

const accentStyles = {
  navy: 'bg-[#E7EEF6] text-[#1E3A5F]',
  teal: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
  indigo: 'bg-indigo-50 text-indigo-700',
};

export function StatCard({ label, value, sublabel, icon, accent = 'navy' }: StatCardProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex items-start justify-between gap-4 hover:border-slate-300 transition-colors">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums truncate">{value}</p>
        {sublabel && <p className="text-xs text-slate-500 mt-1">{sublabel}</p>}
      </div>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${accentStyles[accent]}`}>
        {icon}
      </div>
    </div>
  );
}
