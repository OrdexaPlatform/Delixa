import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string;
  hint?: string;
  delta?: { value: string; direction: 'up' | 'down'; tone?: 'good' | 'bad' };
  icon?: React.ReactNode;
  accent?: 'brand' | 'ok' | 'warn' | 'danger' | 'neutral';
  className?: string;
}

const accentRing: Record<string, string> = {
  brand: 'bg-blue-50 text-blue-700',
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  danger: 'bg-rose-50 text-rose-700',
  neutral: 'bg-slate-100 text-slate-600',
};

/**
 * KPI tile used across the admin and company dashboards: one number, one label,
 * an optional sub-hint and a trend chip. Numbers are always Latin digits.
 */
export const KpiCard: React.FC<KpiCardProps> = ({ label, value, hint, delta, icon, accent = 'brand', className = '' }) => (
  <div className={`card-surface p-4 sm:p-5 ${className}`}>
    <div className="flex items-start justify-between gap-2">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      {icon && <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${accentRing[accent]}`}>{icon}</span>}
    </div>
    <div className="mt-2 flex items-baseline gap-2 flex-wrap">
      <span className="num text-2xl sm:text-[26px] font-bold text-slate-900 leading-none">{value}</span>
      {delta && (
        <span
          className={`inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded-md ${
            delta.tone === 'bad' ? 'text-rose-600 bg-rose-50' : 'text-emerald-600 bg-emerald-50'
          }`}
        >
          {delta.direction === 'up' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
          <span className="num">{delta.value}</span>
        </span>
      )}
    </div>
    {hint && <div className="mt-1.5 text-[11px] text-slate-500">{hint}</div>}
  </div>
);

interface PanelCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

/** White card with a header row, used for charts, lists and tables. */
export const PanelCard: React.FC<PanelCardProps> = ({
  title,
  subtitle,
  action,
  children,
  className = '',
  bodyClassName = '',
}) => (
  <section className={`card-surface overflow-hidden ${className}`}>
    <header className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 pb-2">
      <div>
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </header>
    <div className={bodyClassName || 'px-4 sm:px-5 pb-4'}>{children}</div>
  </section>
);

interface StatusPillProps {
  status: 'pending' | 'approved' | 'rejected' | 'active' | 'expired' | 'suspended' | string;
  label?: string;
}

const pillStyles: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  expired: 'bg-slate-100 text-slate-600 border-slate-200',
  suspended: 'bg-rose-50 text-rose-700 border-rose-200',
};

const defaultLabels: Record<string, string> = {
  pending: 'بانتظار المراجعة',
  approved: 'تم التحويل',
  rejected: 'مرفوض',
  active: 'نشطة',
  expired: 'منتهية',
  suspended: 'موقوفة',
};

export const StatusPill: React.FC<StatusPillProps> = ({ status, label }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
      pillStyles[status] || pillStyles.expired
    }`}
  >
    <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
    {label || defaultLabels[status] || status}
  </span>
);

interface BarRowProps {
  label: string;
  value: number;
  max: number;
  hint?: string;
  tone?: 'brand' | 'ok' | 'warn' | 'danger';
}

const barTone: Record<string, string> = {
  brand: 'bg-blue-600',
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  danger: 'bg-rose-500',
};

/** Horizontal proportion row (payment methods, courier load, ...). */
export const BarRow: React.FC<BarRowProps> = ({ label, value, max, hint, tone = 'brand' }) => {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-600">{label}</span>
        <span className="num font-bold text-slate-900">{pct}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${barTone[tone]}`} style={{ width: `${pct}%` }} />
      </div>
      {hint && <div className="text-[10px] text-slate-400">{hint}</div>}
    </div>
  );
};
