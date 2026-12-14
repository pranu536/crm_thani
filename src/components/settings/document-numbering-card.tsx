'use client';

import React, { useState } from 'react';
import { FileSpreadsheet, Receipt, Save } from 'lucide-react';
import type {
  DocumentNumberingConfig,
  DocumentSeparator,
  DocumentSequencePlacement,
} from '@/types';
import { formatDocumentNumberPreview } from '@/lib/document-numbering';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/shared/form-field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface DocumentNumberingCardProps {
  title: string;
  description: string;
  config: DocumentNumberingConfig;
  onSave: (
    next: Omit<DocumentNumberingConfig, 'nextSequence' | 'lastSequenceYear'>
  ) => Promise<void>;
  onNotice: (message: string) => void;
}

export function DocumentNumberingCard({
  title,
  description,
  config,
  onSave,
  onNotice,
}: DocumentNumberingCardProps) {
  const [prevConfig, setPrevConfig] = useState<DocumentNumberingConfig>(config);
  const [draft, setDraft] = useState<DocumentNumberingConfig>(config);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (prevConfig !== config) {
    setPrevConfig(config);
    setDraft(config);
  }

  const isQuotation = config.docType === 'quotation';
  const Icon = isQuotation ? FileSpreadsheet : Receipt;

  const livePreview = formatDocumentNumberPreview(draft);
  const nextYearDate = `${new Date().getUTCFullYear() + 1}-01-15`;
  const nextYearPreview = formatDocumentNumberPreview(draft, {
    date: nextYearDate,
    sequence: draft.resetYearly ? draft.startingSequence : Math.max(draft.nextSequence, draft.startingSequence),
  });

  const handleCancel = () => {
    setDraft(config);
    setErrorMsg(null);
    onNotice(`Discarded unsaved ${config.docType} numbering changes.`);
  };

  const handleSave = async () => {
    const cleanPrefix = draft.prefix.trim();
    const cleanSuffix = draft.suffix.trim();

    if (!cleanPrefix) {
      setErrorMsg('Document prefix is required.');
      return;
    }
    if (!/^[A-Za-z0-9_-]+$/.test(cleanPrefix)) {
      setErrorMsg('Prefix may only contain letters, numbers, hyphens, and underscores.');
      return;
    }
    if (cleanSuffix && !/^[A-Za-z0-9_-]+$/.test(cleanSuffix)) {
      setErrorMsg('Suffix may only contain letters, numbers, hyphens, and underscores.');
      return;
    }
    if (!Number.isInteger(draft.startingSequence) || draft.startingSequence < 1) {
      setErrorMsg('Starting sequence must be a whole number of 1 or higher.');
      return;
    }

    setErrorMsg(null);
    setSaving(true);
    try {
      await onSave({
        docType: config.docType,
        prefix: cleanPrefix,
        includeYear: draft.includeYear,
        includeMonth: draft.includeMonth,
        separator: draft.separator,
        sequenceDigits: draft.sequenceDigits,
        sequencePlacement: draft.sequencePlacement,
        suffix: cleanSuffix,
        startingSequence: draft.startingSequence,
        resetYearly: draft.resetYearly,
      });
      onNotice(`${title} updated. Future ${config.docType}s will use "${livePreview}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save configuration.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>{title}</CardTitle>
              <CardDescription>{description}</CardDescription>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Live Preview Box */}
        <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 p-4 dark:border-blue-900/70 dark:bg-blue-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                Live Format Preview
              </p>
              <p className="mt-1 whitespace-nowrap font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
                {livePreview}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Next year ({new Date().getUTCFullYear() + 1}):
              </p>
              <p className="whitespace-nowrap font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                {nextYearPreview}
              </p>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            Current active sequence: <span className="font-mono font-semibold">{config.nextSequence}</span> · Existing document numbers are never altered.
          </p>
        </div>

        {/* Pattern Fields */}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Document Prefix" htmlFor={`doc-prefix-${config.docType}`} required>
            <Input
              id={`doc-prefix-${config.docType}`}
              value={draft.prefix}
              maxLength={24}
              placeholder={isQuotation ? 'e.g. QTN, QUOTE, THANI-QTN' : 'e.g. INV, INVOICE, BILL'}
              onChange={(e) => setDraft((prev) => ({ ...prev, prefix: e.target.value }))}
            />
          </FormField>

          <FormField label="Separator">
            <Select
              value={draft.separator === '' ? 'NONE' : draft.separator}
              onValueChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  separator: (val === 'NONE' ? '' : val) as DocumentSeparator,
                }))
              }
            >
              <SelectTrigger aria-label={`${title} Separator`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="-">Hyphen (-)</SelectItem>
                <SelectItem value="/">Slash (/)</SelectItem>
                <SelectItem value="NONE">No Separator</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Sequence Digit Length">
            <Select
              value={String(draft.sequenceDigits)}
              onValueChange={(val) =>
                setDraft((prev) => ({ ...prev, sequenceDigits: Number(val) }))
              }
            >
              <SelectTrigger aria-label={`${title} Digits`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2">2 digits (01)</SelectItem>
                <SelectItem value="3">3 digits (001)</SelectItem>
                <SelectItem value="4">4 digits (0001)</SelectItem>
                <SelectItem value="5">5 digits (00001)</SelectItem>
                <SelectItem value="6">6 digits (000001)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Sequence Position">
            <Select
              value={draft.sequencePlacement}
              onValueChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  sequencePlacement: val as DocumentSequencePlacement,
                }))
              }
            >
              <SelectTrigger aria-label={`${title} Placement`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="after_date">After Year / Month</SelectItem>
                <SelectItem value="before_date">Before Year / Month</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Optional Suffix" htmlFor={`doc-suffix-${config.docType}`}>
            <Input
              id={`doc-suffix-${config.docType}`}
              value={draft.suffix}
              maxLength={24}
              placeholder="Optional (e.g. HYD, IND)"
              onChange={(e) => setDraft((prev) => ({ ...prev, suffix: e.target.value }))}
            />
          </FormField>

          <FormField label="Starting Sequence Number" htmlFor={`doc-start-${config.docType}`} required>
            <Input
              id={`doc-start-${config.docType}`}
              type="number"
              min={1}
              max={9999999}
              value={draft.startingSequence}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  startingSequence: Math.max(1, Number(e.target.value) || 1),
                }))
              }
            />
          </FormField>
        </div>

        {/* Date & Reset Toggles */}
        <div className="grid gap-2.5 sm:grid-cols-3">
          {[
            {
              key: 'includeYear' as const,
              label: 'Include Year',
              sub: 'e.g. 2026',
              checked: draft.includeYear,
            },
            {
              key: 'includeMonth' as const,
              label: 'Include Month',
              sub: 'e.g. 01–12',
              checked: draft.includeMonth,
            },
            {
              key: 'resetYearly' as const,
              label: 'Reset Yearly',
              sub: 'Restart each year',
              checked: draft.resetYearly,
            },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              role="switch"
              aria-checked={item.checked}
              onClick={() => setDraft((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
              className={cn(
                'flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors cursor-pointer',
                item.checked
                  ? 'border-blue-300 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/30'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              )}
            >
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {item.label}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.sub}</p>
              </div>
              <span
                className={cn(
                  'inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
                  item.checked ? 'bg-blue-600 justify-end' : 'bg-slate-200 dark:bg-slate-700 justify-start'
                )}
              >
                <span className="h-4 w-4 rounded-full bg-white shadow-2xs" />
              </span>
            </button>
          ))}
        </div>

        {errorMsg && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={handleCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
