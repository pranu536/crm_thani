'use client';

import { AlertTriangle, ExternalLink } from 'lucide-react';
import type { DuplicateEntityType } from '@/lib/contact-duplicate-rpc';

export interface DuplicateContactAlertProps {
  field: 'email' | 'loginEmail' | 'phone';
  entityType: DuplicateEntityType;
  fullName: string;
  recordId?: string | null;
  recordCode?: string | null;
  secondaryLabel?: string | null;
  canView?: boolean;
  onView?: () => void;
}

function getCollectionName(entityType: DuplicateEntityType): string {
  if (entityType === 'Client') return 'Clients';
  if (entityType === 'Employee') return 'Employees';
  return 'Leads';
}

export function DuplicateContactAlert({
  field,
  entityType,
  fullName,
  recordId,
  recordCode,
  secondaryLabel,
  canView = true,
  onView,
}: DuplicateContactAlertProps) {
  const collection = getCollectionName(entityType);
  const headline =
    field === 'phone'
      ? `This phone number already exists in ${collection}.`
      : field === 'loginEmail'
        ? `This login email address already exists in ${collection}.`
        : `This email address already exists in ${collection}.`;

  const displayId = recordCode || recordId;

  return (
    <div
      role="alert"
      className="mt-2 rounded-lg border border-red-200 bg-red-50/90 px-3 py-2.5 text-xs text-red-950"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold text-red-900">{headline}</p>
          <p className="text-red-800">
            Existing {entityType}: <span className="font-semibold">{fullName}</span>
            {displayId ? (
              <span className="font-mono text-[11px] text-red-700"> (ID: {displayId})</span>
            ) : null}
            {secondaryLabel ? (
              <span className="text-red-700"> · {secondaryLabel}</span>
            ) : null}
          </p>
          {onView ? (
            <button
              type="button"
              onClick={onView}
              className="inline-flex items-center gap-1 pt-0.5 font-semibold text-red-800 underline underline-offset-2 hover:text-red-950"
            >
              View Existing {entityType}
              <ExternalLink className="h-3 w-3" />
            </button>
          ) : canView === false ? (
            <p className="text-[11px] text-red-700">
              Restricted by role permissions — contact an Admin to inspect this record.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export interface DuplicateSummaryEntry {
  entityType: DuplicateEntityType;
  id: string | null;
  fullName: string;
  recordCode?: string | null;
}

export function DuplicateSummaryBanner({
  emailMatch,
  loginEmailMatch,
  phoneMatch,
  onViewMatch,
}: {
  emailMatch: DuplicateSummaryEntry | null;
  loginEmailMatch?: DuplicateSummaryEntry | null;
  phoneMatch: DuplicateSummaryEntry | null;
  onViewMatch: (match: DuplicateSummaryEntry) => void;
}) {
  if (!emailMatch && !loginEmailMatch && !phoneMatch) return null;

  const entries: Array<{ label: string; item: DuplicateSummaryEntry }> = [];
  if (emailMatch) entries.push({ label: 'Email', item: emailMatch });
  if (loginEmailMatch) entries.push({ label: 'Login Email', item: loginEmailMatch });
  if (phoneMatch) entries.push({ label: 'Phone', item: phoneMatch });

  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
      <div className="space-y-0.5">
        <p className="font-semibold">
          Save blocked: a record with these contact details already exists.
        </p>
        {entries.map(({ label, item }) => {
          const displayId = item.recordCode || item.id;
          return (
            <p key={label}>
              {label} matches existing {item.entityType}: <strong>{item.fullName}</strong>
              {displayId ? (
                <span className="font-mono text-[11px]"> (ID: {displayId})</span>
              ) : null}
              {item.id && (
                <>
                  {' · '}
                  <button
                    type="button"
                    onClick={() => onViewMatch(item)}
                    className="font-semibold underline underline-offset-2"
                  >
                    View {item.entityType}
                  </button>
                </>
              )}
            </p>
          );
        })}
      </div>
    </div>
  );
}
