'use client';

import React from 'react';
import { CheckSquare, Lock, ShieldCheck, Square, Users } from 'lucide-react';
import type {
  EmployeePermissionMap,
  GlobalModuleAvailability,
  PermissionAction,
} from '@/types';
import {
  CRM_MODULE_REGISTRY,
  EMPTY_ACTIONS,
  LEAD_MANAGE_ALL_KEY,
  LEAD_MANAGE_ALL_LABEL,
  PERMISSION_ACTION_LABELS,
  buildAllPermittedEmployeePermissions,
  buildClearedEmployeePermissions,
  hasLeadManageAllPermission,
} from '@/lib/permissions';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const ALL_ACTIONS: readonly PermissionAction[] = ['view', 'create', 'edit', 'delete'];

interface PermissionMatrixEditorProps {
  value: EmployeePermissionMap;
  onChange: (next: EmployeePermissionMap) => void;
  globalAvailability?: GlobalModuleAvailability;
  disabled?: boolean;
  compact?: boolean;
}

export function PermissionMatrixEditor({
  value,
  onChange,
  globalAvailability,
  disabled = false,
  compact = false,
}: PermissionMatrixEditorProps) {
  const accessibleModules = CRM_MODULE_REGISTRY.filter(
    (mod) => !mod.adminOnly && globalAvailability?.[mod.key] !== false && Boolean(value[mod.key]?.view)
  );
  const manageAllLeads = hasLeadManageAllPermission(value);
  const leadsGloballyDisabled = globalAvailability?.leads === false;

  const handleToggle = (moduleKey: string, action: PermissionAction) => {
    if (disabled) return;
    const modDef = CRM_MODULE_REGISTRY.find((m) => m.key === moduleKey);
    if (!modDef || modDef.adminOnly || !modDef.allowedActions.includes(action)) return;

    const current = value[moduleKey] ?? { ...EMPTY_ACTIONS };
    const nextVal = !current[action];

    const updated = { ...current, [action]: nextVal };
    if (action === 'view' && !nextVal) {
      updated.create = false;
      updated.edit = false;
      updated.delete = false;
    } else if (action !== 'view' && nextVal) {
      updated.view = true;
    }

    const nextValue: EmployeePermissionMap = {
      ...value,
      [moduleKey]: updated,
    };

    if (
      moduleKey === 'leads' &&
      !nextVal &&
      (action === 'view' || action === 'create' || action === 'edit')
    ) {
      nextValue[LEAD_MANAGE_ALL_KEY] = { ...EMPTY_ACTIONS };
    }

    onChange(nextValue);
  };

  const handleToggleManageAllLeads = () => {
    if (disabled || leadsGloballyDisabled) return;
    const nextEnabled = !manageAllLeads;
    const currentLeads = value.leads ?? { ...EMPTY_ACTIONS };

    onChange({
      ...value,
      [LEAD_MANAGE_ALL_KEY]: nextEnabled
        ? { view: true, create: true, edit: true, delete: false }
        : { ...EMPTY_ACTIONS },
      ...(nextEnabled
        ? {
            leads: {
              view: true,
              create: true,
              edit: true,
              delete: Boolean(currentLeads.delete),
            },
          }
        : {}),
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Accessible modules ({accessibleModules.length}):
          </span>
          {accessibleModules.length === 0 ? (
            <span className="text-xs text-rose-600 dark:text-rose-400">
              None selected (no CRM modules accessible)
            </span>
          ) : (
            <>
              {accessibleModules.map((mod) => (
                <span
                  key={mod.key}
                  className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  {mod.label}
                </span>
              ))}
              {manageAllLeads && !leadsGloballyDisabled && (
                <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
                  <Users className="h-3 w-3" />
                  {LEAD_MANAGE_ALL_LABEL}
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onChange(buildAllPermittedEmployeePermissions(globalAvailability))}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            Select All Permitted
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => onChange(buildClearedEmployeePermissions())}
          >
            <Square className="h-3.5 w-3.5" />
            Clear All
          </Button>
        </div>
      </div>

      {/* Desktop / Tablet Matrix Table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
            <tr>
              <th className="px-4 py-2.5">Module</th>
              {ALL_ACTIONS.map((action) => (
                <th key={action} className="px-3 py-2.5 text-center w-20">
                  {PERMISSION_ACTION_LABELS[action]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {CRM_MODULE_REGISTRY.map((mod) => {
              const entry = value[mod.key] ?? EMPTY_ACTIONS;
              const isGloballyDisabled = !mod.adminOnly && globalAvailability?.[mod.key] === false;

              return (
                <tr
                  key={mod.key}
                  className={cn(
                    'transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40',
                    mod.adminOnly && 'bg-slate-50/40 dark:bg-slate-900/40'
                  )}
                >
                  <td className={cn('px-4', compact ? 'py-2' : 'py-3')}>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {mod.label}
                      </span>
                      {mod.adminOnly && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
                          <Lock className="h-2.5 w-2.5" />
                          Admin-Only
                        </span>
                      )}
                      {isGloballyDisabled && (
                        <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                          Disabled Globally
                        </span>
                      )}
                    </div>
                    {!compact && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {mod.description}
                      </p>
                    )}
                  </td>

                  {ALL_ACTIONS.map((action) => {
                    const supported = mod.allowedActions.includes(action);
                    if (!supported) {
                      return (
                        <td key={action} className="px-3 text-center text-xs text-slate-300 dark:text-slate-600">
                          —
                        </td>
                      );
                    }
                    const locked = disabled || Boolean(mod.adminOnly);
                    const checked = !mod.adminOnly && Boolean(entry[action]);
                    return (
                      <td key={action} className="px-3 text-center">
                        <label className="inline-flex items-center justify-center p-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => handleToggle(mod.key, action)}
                            aria-label={`${mod.label} ${PERMISSION_ACTION_LABELS[action]}`}
                            className={cn(
                              'h-4 w-4 rounded border-slate-300 text-[#0258B6] focus:ring-2 focus:ring-blue-500/30 dark:border-slate-600 dark:bg-slate-900',
                              locked ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
                            )}
                          />
                        </label>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="space-y-2.5 md:hidden">
        {CRM_MODULE_REGISTRY.map((mod) => {
          const entry = value[mod.key] ?? EMPTY_ACTIONS;
          const isGloballyDisabled = !mod.adminOnly && globalAvailability?.[mod.key] === false;

          return (
            <div
              key={mod.key}
              className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {mod.label}
                    </span>
                    {mod.adminOnly && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
                        <ShieldCheck className="h-2.5 w-2.5" />
                        Admin-Only
                      </span>
                    )}
                    {isGloballyDisabled && (
                      <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                        Disabled Globally
                      </span>
                    )}
                  </div>
                  {!compact && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {mod.description}
                    </p>
                  )}
                </div>
              </div>

              {!mod.adminOnly && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {mod.allowedActions.map((action) => {
                    const checked = Boolean(entry[action]);
                    return (
                      <label
                        key={action}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium dark:border-slate-700',
                          checked
                            ? 'bg-blue-50/70 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800'
                            : 'text-slate-600 dark:text-slate-300',
                          disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => handleToggle(mod.key, action)}
                          aria-label={`${mod.label} ${PERMISSION_ACTION_LABELS[action]}`}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#0258B6]"
                        />
                        <span>{PERMISSION_ACTION_LABELS[action]}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Special Lead Scope & Assignment Permission */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 text-[#0258B6] dark:bg-blue-950/60 dark:text-sky-400">
                <Users className="h-3.5 w-3.5" />
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {LEAD_MANAGE_ALL_LABEL}
              </span>
              {leadsGloballyDisabled && (
                <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                  Leads Disabled Globally
                </span>
              )}
              {manageAllLeads && !leadsGloballyDisabled && (
                <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
                  Full Lead Access &amp; Assignment
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Allows this employee to view, create, edit, and monitor all CRM leads, manage lead follow-ups and pipeline stages, and assign or reassign leads to any active employee. When disabled, they only access their own assigned leads.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={manageAllLeads}
            aria-label={LEAD_MANAGE_ALL_LABEL}
            disabled={disabled || leadsGloballyDisabled}
            onClick={handleToggleManageAllLeads}
            className={cn(
              'relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30',
              manageAllLeads && !leadsGloballyDisabled
                ? 'bg-[#0258B6]'
                : 'bg-slate-200 dark:bg-slate-700',
              disabled || leadsGloballyDisabled
                ? 'cursor-not-allowed opacity-50'
                : 'cursor-pointer'
            )}
          >
            <span
              className={cn(
                'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform',
                manageAllLeads && !leadsGloballyDisabled ? 'translate-x-5' : 'translate-x-0'
              )}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
