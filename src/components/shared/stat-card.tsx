import React from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate' | 'indigo';
  href?: string;
  compact?: boolean;
}

const TONE_CLASSES: Record<NonNullable<StatCardProps['tone']>, string> = {
  blue: 'bg-blue-50 text-blue-600 border-blue-100 ring-blue-50/70 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-900/60 dark:ring-blue-950/40',
  indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100 ring-indigo-50/70 dark:bg-indigo-950/60 dark:text-indigo-400 dark:border-indigo-900/60 dark:ring-indigo-950/40',
  emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100 ring-emerald-50/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-900/60 dark:ring-emerald-950/40',
  amber: 'bg-amber-50 text-amber-600 border-amber-100 ring-amber-50/70 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-900/60 dark:ring-amber-950/40',
  rose: 'bg-rose-50 text-rose-600 border-rose-100 ring-rose-50/70 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-900/60 dark:ring-rose-950/40',
  slate: 'bg-slate-100 text-slate-700 border-slate-200 ring-slate-100/70 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 dark:ring-slate-800/50',
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'blue',
  href,
  compact = false,
}: StatCardProps) {
  const cardBody = (
    <Card
      className={cn(
        'h-full transition-all duration-150',
        href
          ? 'hover:border-blue-300/80 dark:hover:border-blue-700/80 hover:shadow-[0_6px_18px_-6px_rgba(37,99,235,0.14)]'
          : 'hover:border-slate-300/90 dark:hover:border-slate-700'
      )}
    >
      <CardContent className={cn(compact ? 'p-4' : 'p-5')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {title}
            </p>
            <p
              className={cn(
                'font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums',
                compact ? 'text-xl' : 'text-2xl'
              )}
            >
              {value}
            </p>
          </div>
          <div
            className={cn(
              'flex shrink-0 items-center justify-center rounded-xl border ring-4',
              compact ? 'h-9 w-9' : 'h-10 w-10',
              TONE_CLASSES[tone]
            )}
          >
            <Icon className={cn(compact ? 'h-4 w-4' : 'h-5 w-5')} />
          </div>
        </div>
        {(subtitle || href) && (
          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{subtitle}</span>
            {href && <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full focus:outline-none">
        {cardBody}
      </Link>
    );
  }

  return cardBody;
}
