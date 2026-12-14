'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NoticeBannerProps {
  message: string | null;
  onDismiss: () => void;
  action?: React.ReactNode;
  variant?: 'success' | 'info' | 'warning' | 'error';
}

const VARIANT_STYLES: Record<
  NonNullable<NoticeBannerProps['variant']>,
  { wrapper: string; iconColor: string; dismissBtn: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    wrapper: 'border-emerald-200/90 bg-emerald-50/90 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    dismissBtn: 'text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/60',
    Icon: CheckCircle2,
  },
  info: {
    wrapper: 'border-blue-200/90 bg-blue-50/90 text-blue-950 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200',
    iconColor: 'text-blue-600 dark:text-blue-400',
    dismissBtn: 'text-blue-700 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900/60',
    Icon: Info,
  },
  warning: {
    wrapper: 'border-amber-200/90 bg-amber-50/90 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200',
    iconColor: 'text-amber-600 dark:text-amber-400',
    dismissBtn: 'text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/60',
    Icon: AlertTriangle,
  },
  error: {
    wrapper: 'border-rose-200/90 bg-rose-50/90 text-rose-950 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200',
    iconColor: 'text-rose-600 dark:text-rose-400',
    dismissBtn: 'text-rose-700 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/60',
    Icon: AlertTriangle,
  },
};

export function NoticeBanner({
  message,
  onDismiss,
  action,
  variant = 'success',
}: NoticeBannerProps) {
  if (!message) return null;
  const styles = VARIANT_STYLES[variant];
  const Icon = styles.Icon;

  return (
    <div
      role="status"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm shadow-2xs',
        styles.wrapper
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon className={cn('h-4 w-4 shrink-0', styles.iconColor)} />
        <span className="font-medium leading-snug">{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {action}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className={cn('rounded-md p-1 transition-colors cursor-pointer', styles.dismissBtn)}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
