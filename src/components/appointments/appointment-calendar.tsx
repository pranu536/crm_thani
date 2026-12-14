'use client';

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Appointment } from '@/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useIsClient } from '@/lib/hooks';

interface AppointmentCalendarProps {
  appointments: Appointment[];
  onSelectAppointment: (appointment: Appointment) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STATUS_DOT: Record<string, string> = {
  Scheduled: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  Rescheduled: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200 line-through dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
};

export function AppointmentCalendar({
  appointments,
  onSelectAppointment,
}: AppointmentCalendarProps) {
  // Static initial month matching sample data (Dec 2026) avoids SSR Date instability
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(11); // 0-indexed: 11 = December
  const isClient = useIsClient();
  const todayISO = isClient ? new Date().toISOString().slice(0, 10) : '';

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(viewYear, viewMonth, 1));
  }, [viewYear, viewMonth]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; isoDate: string | null }> = [];

    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push({ day: null, isoDate: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(viewMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, isoDate: `${viewYear}-${mm}-${dd}` });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, isoDate: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{monthLabel}</h3>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={goPrevMonth}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setViewYear(2026);
              setViewMonth(11);
            }}
          >
            Dec 2026
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={goNextMonth}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[680px] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200 dark:bg-slate-800/70 dark:border-slate-800">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="px-3 py-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
            {calendarDays.map((cell, idx) => {
              const dayAppts = cell.isoDate
                ? appointments.filter((a) => a.date === cell.isoDate)
                : [];
              const isToday = Boolean(todayISO) && cell.isoDate === todayISO;
              return (
                <div
                  key={cell.isoDate ?? `empty-${idx}`}
                  className={cn(
                    'min-h-[108px] p-2 space-y-1.5 transition-colors',
                    cell.day === null && 'bg-slate-50/50 dark:bg-slate-950/40',
                    isToday && 'bg-blue-50/40 dark:bg-blue-950/30'
                  )}
                >
                  {cell.day !== null && (
                    <>
                      <p
                        className={cn(
                          'inline-flex h-6 min-w-[24px] items-center justify-center rounded-md px-1 text-xs font-semibold',
                          isToday ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                        )}
                      >
                        {cell.day}
                      </p>
                      <div className="space-y-1">
                        {dayAppts.map((apt) => (
                          <button
                            key={apt.id}
                            type="button"
                            onClick={() => onSelectAppointment(apt)}
                            className={cn(
                              'w-full rounded border px-1.5 py-1 text-left text-[11px] leading-tight transition-opacity hover:opacity-85 cursor-pointer',
                              STATUS_DOT[apt.status] ?? 'bg-slate-50 text-slate-700 border-slate-200'
                            )}
                          >
                            <p className="font-semibold truncate">{apt.time}</p>
                            <p className="truncate">{apt.customerName}</p>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
