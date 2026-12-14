'use client';

import React, { useEffect } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import type { Counsellor } from '@/types';
import { useCRM } from '@/context/crm-context';
import {
  DESTINATION_COUNTRIES,
  LEAD_SOURCES,
  LEAD_STAGES,
  VISA_TYPES,
} from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface LeadFilterValues {
  stage: string;
  destination: string;
  visaCategory: string;
  counsellorId: string;
  source: string;
  createdFrom: string;
  createdTo: string;
}

interface LeadFiltersDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: LeadFilterValues;
  counsellors: Counsellor[];
  onChange: (next: LeadFilterValues) => void;
  onClearAll: () => void;
}

const selectClasses =
  'flex h-9 w-full rounded-lg border border-slate-200/90 bg-white px-3 py-1 text-sm text-slate-900 shadow-2xs transition-all hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/15 focus-visible:border-blue-600 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer';

export function LeadFiltersDrawer({
  open,
  onOpenChange,
  filters,
  counsellors,
  onChange,
  onClearAll,
}: LeadFiltersDrawerProps) {
  const { permissions } = useCRM();
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onOpenChange]);

  if (!open) return null;

  const update = (patch: Partial<LeadFilterValues>) => {
    onChange({ ...filters, ...patch });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/40 dark:bg-black/65 backdrop-blur-[1px]"
        onClick={() => onOpenChange(false)}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Lead Filters"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Filter Leads
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Refine Kanban pipeline cards immediately
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close filters"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="space-y-1.5">
            <Label htmlFor="filter-stage">Lead Stage</Label>
            <select
              id="filter-stage"
              value={filters.stage}
              onChange={(e) => update({ stage: e.target.value })}
              className={selectClasses}
            >
              <option value="ALL">All Stages</option>
              {LEAD_STAGES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="filter-destination">Destination Country</Label>
            <select
              id="filter-destination"
              value={filters.destination}
              onChange={(e) => update({ destination: e.target.value })}
              className={selectClasses}
            >
              <option value="ALL">All Destinations</option>
              {DESTINATION_COUNTRIES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="filter-visa">Visa Category</Label>
            <select
              id="filter-visa"
              value={filters.visaCategory}
              onChange={(e) => update({ visaCategory: e.target.value })}
              className={selectClasses}
            >
              <option value="ALL">All Visa Categories</option>
              {VISA_TYPES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          {permissions.canReassignRecords && (
            <div className="space-y-1.5">
              <Label htmlFor="filter-counsellor">Assigned Employee</Label>
              <select
                id="filter-counsellor"
                value={filters.counsellorId}
                onChange={(e) => update({ counsellorId: e.target.value })}
                className={selectClasses}
              >
                <option value="ALL">All Employees</option>
                {counsellors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="filter-source">Lead Source</Label>
            <select
              id="filter-source"
              value={filters.source}
              onChange={(e) => update({ source: e.target.value })}
              className={selectClasses}
            >
              <option value="ALL">All Sources</option>
              {LEAD_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label>Created Date Range</Label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-slate-500">From</span>
                <Input
                  type="date"
                  aria-label="Created date from"
                  value={filters.createdFrom}
                  onChange={(e) => update({ createdFrom: e.target.value })}
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-500">To</span>
                <Input
                  type="date"
                  aria-label="Created date to"
                  value={filters.createdTo}
                  onChange={(e) => update({ createdTo: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-4 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60">
          <Button type="button" variant="ghost" size="sm" onClick={onClearAll}>
            Clear All
          </Button>
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Apply Filters
          </Button>
        </div>
      </aside>
    </div>
  );
}
