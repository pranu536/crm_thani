'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, X } from 'lucide-react';
import {
  formatTime24To12Hour,
  parseTimeTo24Hour,
} from '@/lib/followup-analytics';
import { cn } from '@/lib/utils';

interface TimePickerInputProps {
  id?: string;
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  allowClear?: boolean;
  className?: string;
}

const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const MINUTES_ALL = Array.from({ length: 60 }, (_, idx) => String(idx).padStart(2, '0'));
const PERIODS: Array<'AM' | 'PM'> = ['AM', 'PM'];

function decompose24ToParts(value?: string): {
  hour: string;
  minute: string;
  period: 'AM' | 'PM' | '';
} {
  const parsed = parseTimeTo24Hour(value);
  if (!parsed || parsed === '00:00') {
    return { hour: '', minute: '', period: '' };
  }
  const [hStr, mStr] = parsed.split(':');
  const h = Number(hStr);
  const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return {
    hour: String(h12).padStart(2, '0'),
    minute: mStr,
    period,
  };
}

function partsTo24Hour(hour: string, minute: string, period: 'AM' | 'PM'): string {
  let h = Number(hour);
  if (period === 'AM') {
    if (h === 12) h = 0;
  } else if (h !== 12) {
    h += 12;
  }
  return `${String(h).padStart(2, '0')}:${minute}`;
}

export function TimePickerInput({
  id,
  value,
  onChange,
  placeholder = 'Select time',
  ariaLabel = 'Time',
  disabled = false,
  allowClear = false,
  className,
}: TimePickerInputProps) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [draftHour, setDraftHour] = useState('');
  const [draftMinute, setDraftMinute] = useState('');
  const [draftPeriod, setDraftPeriod] = useState<'AM' | 'PM' | ''>('');
  const [touched, setTouched] = useState<{
    hour: boolean;
    minute: boolean;
    period: boolean;
  }>({ hour: false, minute: false, period: false });
  const [zeroWarning, setZeroWarning] = useState(false);

  const formattedDisplay = useMemo(() => {
    const parsed = parseTimeTo24Hour(value);
    if (!parsed || parsed === '00:00') return '';
    return formatTime24To12Hour(parsed);
  }, [value]);

  const openPopover = () => {
    if (disabled) return;
    const parts = decompose24ToParts(value);
    setDraftHour(parts.hour);
    setDraftMinute(parts.minute);
    setDraftPeriod(parts.period);
    setTouched({ hour: false, minute: false, period: false });
    setZeroWarning(false);

    if (containerRef.current && typeof window !== 'undefined') {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < 245 && rect.top > spaceBelow);
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const commitIfComplete = (
    nextHour: string,
    nextMinute: string,
    nextPeriod: 'AM' | 'PM' | '',
    nextTouched: { hour: boolean; minute: boolean; period: boolean }
  ) => {
    if (!nextHour || !nextMinute || !nextPeriod) return;
    const next24 = partsTo24Hour(nextHour, nextMinute, nextPeriod);
    if (next24 === '00:00') {
      setZeroWarning(true);
      return;
    }
    setZeroWarning(false);
    onChange(next24);

    if (nextTouched.hour && nextTouched.minute && nextTouched.period) {
      setOpen(false);
    }
  };

  const handleSelectHour = (h: string) => {
    const nextTouched = { ...touched, hour: true };
    setDraftHour(h);
    setTouched(nextTouched);
    commitIfComplete(h, draftMinute, draftPeriod, nextTouched);
  };

  const handleSelectMinute = (m: string) => {
    const nextTouched = { ...touched, minute: true };
    setDraftMinute(m);
    setTouched(nextTouched);
    commitIfComplete(draftHour, m, draftPeriod, nextTouched);
  };

  const handleSelectPeriod = (p: 'AM' | 'PM') => {
    const nextTouched = { ...touched, period: true };
    setDraftPeriod(p);
    setTouched(nextTouched);
    commitIfComplete(draftHour, draftMinute, p, nextTouched);
  };

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => (open ? setOpen(false) : openPopover())}
          className={cn(
            'flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-sm text-slate-900 shadow-2xs transition-all hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer',
            !formattedDisplay && 'text-slate-400 dark:text-slate-500',
            allowClear && formattedDisplay && 'pr-14'
          )}
        >
          <span className="truncate text-left font-medium">
            {formattedDisplay || placeholder}
          </span>
          <Clock className="h-4 w-4 shrink-0 text-slate-400" />
        </button>

        {allowClear && formattedDisplay && !disabled && (
          <button
            type="button"
            aria-label={`Clear ${ariaLabel}`}
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setDraftHour('');
              setDraftMinute('');
              setDraftPeriod('');
            }}
            className="absolute right-8 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={`${ariaLabel} selector`}
          className={cn(
            'absolute left-0 z-50 w-64 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900',
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          )}
        >
          <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800">
            <span>Hr</span>
            <span>Min</span>
            <span>Period</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <div className="max-h-44 space-y-0.5 overflow-y-auto pr-1" aria-label="Hour">
              {HOURS_12.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleSelectHour(h)}
                  className={cn(
                    'w-full rounded-md py-1 text-center text-xs font-medium transition-colors cursor-pointer',
                    draftHour === h
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  )}
                >
                  {h}
                </button>
              ))}
            </div>

            <div className="max-h-44 space-y-0.5 overflow-y-auto pr-1" aria-label="Minute">
              {MINUTES_ALL.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleSelectMinute(m)}
                  className={cn(
                    'w-full rounded-md py-1 text-center text-xs font-medium transition-colors cursor-pointer',
                    draftMinute === m
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  )}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5" aria-label="AM or PM">
              {PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleSelectPeriod(p)}
                  className={cn(
                    'w-full rounded-md py-2 text-center text-xs font-semibold transition-colors cursor-pointer',
                    draftPeriod === p
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                  )}
                >
                  {p}
                </button>
              ))}
              {draftHour && draftMinute && draftPeriod && !zeroWarning && (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="mt-auto rounded-md bg-slate-100 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Done
                </button>
              )}
            </div>
          </div>

          {zeroWarning && (
            <p className="mt-2 text-[11px] font-medium text-rose-600 dark:text-rose-400">
              00:00 (12:00 AM) is not valid. Please choose an active follow-up time.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
