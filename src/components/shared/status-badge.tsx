import React from 'react';
import { cn } from '@/lib/utils';
import { STATUS_BADGE_MAP } from '@/lib/constants';

interface StatusBadgeProps {
  status: string;
  className?: string;
}

const DOT_MAP: Record<string, string> = {
  Won: 'bg-emerald-500',
  Converted: 'bg-emerald-500',
  Completed: 'bg-emerald-500',
  Accepted: 'bg-emerald-500',
  Paid: 'bg-emerald-500',
  Active: 'bg-emerald-500',
  New: 'bg-blue-500',
  Qualified: 'bg-blue-500',
  Sent: 'bg-blue-500',
  Scheduled: 'bg-blue-500',
  Contacted: 'bg-sky-500',
  Negotiation: 'bg-indigo-500',
  'Follow-up': 'bg-amber-500',
  Pending: 'bg-amber-500',
  'On Hold': 'bg-amber-500',
  'On Leave': 'bg-amber-500',
  Rescheduled: 'bg-amber-500',
  'Partially Paid': 'bg-amber-500',
  Expired: 'bg-orange-500',
  Rejected: 'bg-rose-500',
  Overdue: 'bg-rose-500',
  Lost: 'bg-rose-500',
  Cancelled: 'bg-rose-500',
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const colorClasses =
    STATUS_BADGE_MAP[status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  const dotClass = DOT_MAP[status] ?? 'bg-slate-400';

  const displayLabel = status === 'Won' ? 'Confirm' : status === 'Lost' ? 'Reject' : status;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        colorClasses,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotClass)} aria-hidden="true" />
      <span>{displayLabel}</span>
    </span>
  );
}
