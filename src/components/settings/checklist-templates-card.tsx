'use client';

import React, { useState } from 'react';
import { FileCheck2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { DocumentChecklistServiceKey, DocumentTypeOption } from '@/types';
import {
  ALL_CHECKLIST_DOCUMENT_TYPES,
  DOCUMENT_SERVICE_KEYS,
} from '@/lib/document-management';
import { useCRM } from '@/context/crm-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export function ChecklistTemplatesCard({
  onNotice,
}: {
  onNotice: (message: string) => void;
}) {
  const { checklistTemplates, updateChecklistTemplate, resetChecklistTemplates } = useCRM();
  const [selectedService, setSelectedService] =
    useState<DocumentChecklistServiceKey>('Work Permit');
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<DocumentTypeOption>('Other');
  const [newRequired, setNewRequired] = useState(true);

  const items = checklistTemplates[selectedService] ?? [];

  const handleToggleRequired = (id: string) => {
    const next = items.map((item) =>
      item.id === id ? { ...item, required: !item.required } : item
    );
    updateChecklistTemplate(selectedService, next);
    onNotice(`Updated required flag in ${selectedService} demo checklist.`);
  };

  const handleDeleteItem = (id: string) => {
    updateChecklistTemplate(
      selectedService,
      items.filter((i) => i.id !== id)
    );
    onNotice(`Removed item from ${selectedService} demo checklist.`);
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newLabel.trim() || newType;
    const id = `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    updateChecklistTemplate(selectedService, [
      ...items,
      { id, label, documentType: newType, required: newRequired },
    ]);
    setNewLabel('');
    onNotice(`Added "${label}" to ${selectedService} demo checklist.`);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Immigration Service Document Checklists (Demo Config)
            </CardTitle>
            <CardDescription>
              Customize required vs. optional checklist templates for Work Permit, Visit Visa, and Permanent Residency (PR). Only required items count toward Document Completion %.
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              resetChecklistTemplates();
              onNotice('Reset checklist templates to default configurations.');
            }}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset Defaults
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {DOCUMENT_SERVICE_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedService(key)}
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                selectedService === key
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              )}
            >
              {key} ({checklistTemplates[key]?.filter((i) => i.required).length ?? 0} required)
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {item.label}
                </span>
                <span className="ml-2 text-slate-500">({item.documentType})</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleRequired(item.id)}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer border',
                    item.required
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  )}
                >
                  {item.required ? 'Required' : 'Optional'}
                </button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                  onClick={() => handleDeleteItem(item.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddItem}
          className="grid gap-2 rounded-lg border border-dashed border-slate-300 p-3 sm:grid-cols-4 dark:border-slate-700"
        >
          <Input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Checklist label (e.g., Police Clearance)"
            className="h-8 text-xs"
          />
          <Select
            value={newType}
            onValueChange={(val) => setNewType(val as DocumentTypeOption)}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ALL_CHECKLIST_DOCUMENT_TYPES.map((dt) => (
                <SelectItem key={dt} value={dt}>
                  {dt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={newRequired ? 'required' : 'optional'}
            onValueChange={(val) => setNewRequired(val === 'required')}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="required">Required</SelectItem>
              <SelectItem value="optional">Optional</SelectItem>
            </SelectContent>
          </Select>
          <Button type="submit" size="sm" className="h-8 text-xs">
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add Item
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
