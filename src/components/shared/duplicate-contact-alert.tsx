'use client';

import { AlertTriangle, ExternalLink } from 'lucide-react';

export interface DuplicateContactAlertProps {
  field: 'email' | 'phone';
  entityType: 'Lead' | 'Client';
  fullName: string;
  secondaryLabel?: string | null;
  canView?: boolean;
  onView?: () => void;
}

export function DuplicateContactAlert({
  field,
  entityType,
  fullName,
  secondaryLabel,
  canView = true,
  onView,
}: DuplicateContactAlertProps) {
  const collection = entityType === 'Client' ? 'Clients' : 'Leads';
  const headline =
    field === 'email'
      ? 'This email address already exists. Please check the existing record.'
      : 'This phone number already exists. Please check the existing record.';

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
            A record with these details already exists in {collection}:{' '}
            <span className="font-semibold">{fullName}</span>
            {secondaryLabel ? (
              <span className="text-red-700"> ({secondaryLabel})</span>
            ) : null}
            .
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
