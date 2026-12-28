'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  CRMDocument,
  DocumentChecklistServiceKey,
  DocumentEntityType,
  DocumentTypeOption,
} from '@/types';
import {
  DEFAULT_MAX_FILE_SIZE_LABEL,
  DOCUMENT_SERVICE_KEYS,
  STANDARD_DOCUMENT_TYPES,
  computeChecklistSummary,
  evaluateDocumentExpiry,
  formatFileSize,
  mapServiceToChecklistKey,
  validateSelectedFiles,
} from '@/lib/document-management';
import { cn, formatDate } from '@/lib/utils';
import { useCRM } from '@/context/crm-context';
import { useIsClient } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/shared/form-field';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';

interface EntityDocumentsTabProps {
  entityType: DocumentEntityType;
  entityId: string;
  entityName: string;
  visaCategory?: string;
  serviceCategory?: string;
}

export function EntityDocumentsTab({
  entityType,
  entityId,
  entityName,
  visaCategory,
  serviceCategory,
}: EntityDocumentsTabProps) {
  const {
    documents,
    documentActivityLogs,
    checklistTemplates,
    permissions,
    uploadDocuments,
    requestDocument,
    verifyDocument,
    rejectDocument,
    updateDocumentExpiry,
    recordDocumentDownload,
  } = useCRM();

  const isClient = useIsClient();
  const now = useMemo(
    () => (isClient ? new Date() : new Date('2026-12-01T10:00:00')),
    [isClient]
  );

  const defaultServiceKey = mapServiceToChecklistKey(visaCategory, serviceCategory);
  const [selectedServiceKey, setSelectedServiceKey] = useState<DocumentChecklistServiceKey>(
    defaultServiceKey
  );
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Upload modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadDocType, setUploadDocType] = useState<DocumentTypeOption>('Passport');
  const [uploadCustomName, setUploadCustomName] = useState('');
  const [uploadChecklistId, setUploadChecklistId] = useState<string>('');
  const [uploadIsRequired, setUploadIsRequired] = useState<boolean>(false);
  const [uploadIssueDate, setUploadIssueDate] = useState('');
  const [uploadExpiryDate, setUploadExpiryDate] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [fileValidationErrors, setFileValidationErrors] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);

  // Replace workflow confirmation state
  const [pendingReplaceDoc, setPendingReplaceDoc] = useState<CRMDocument | null>(null);
  const [replacingDocTarget, setReplacingDocTarget] = useState<CRMDocument | null>(null);

  // Reject modal state
  const [rejectTargetDoc, setRejectTargetDoc] = useState<CRMDocument | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Preview / Details modal state
  const [previewDoc, setPreviewDoc] = useState<CRMDocument | null>(null);

  // Edit Expiry modal state
  const [expiryTargetDoc, setExpiryTargetDoc] = useState<CRMDocument | null>(null);
  const [editIssueDate, setEditIssueDate] = useState('');
  const [editExpiryDate, setEditExpiryDate] = useState('');

  const entityDocs = useMemo(
    () =>
      documents
        .filter((d) => !d.isArchivedVersion && d.entityType === entityType && d.entityId === entityId)
        .sort((a, b) => (b.uploadDate || b.requestedDate || '').localeCompare(a.uploadDate || a.requestedDate || '')),
    [documents, entityType, entityId]
  );

  const archivedDocs = useMemo(
    () =>
      documents.filter(
        (d) => d.isArchivedVersion && d.entityType === entityType && d.entityId === entityId
      ),
    [documents, entityType, entityId]
  );

  const entityHistory = useMemo(
    () =>
      documentActivityLogs.filter(
        (l) => l.entityType === entityType && l.entityId === entityId
      ),
    [documentActivityLogs, entityType, entityId]
  );

  const checklistSummary = useMemo(
    () =>
      computeChecklistSummary(
        entityType,
        entityId,
        selectedServiceKey,
        checklistTemplates,
        documents
      ),
    [entityType, entityId, selectedServiceKey, checklistTemplates, documents]
  );

  const expiryReminders = useMemo(
    () =>
      entityDocs
        .map((doc) => evaluateDocumentExpiry(doc, now))
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => a.daysRemaining - b.daysRemaining),
    [entityDocs, now]
  );

  const pendingOrRejectedDocs = useMemo(() => {
    const checklistAlerts = checklistSummary.items.filter(
      (i) => (i.template.required && i.status === 'Pending') || i.status === 'Rejected'
    );
    const nonChecklistRejected = entityDocs.filter(
      (d) =>
        d.status === 'Rejected' &&
        !checklistAlerts.some((c) => c.matchedDocument?.id === d.id)
    );
    return { checklistAlerts, nonChecklistRejected };
  }, [checklistSummary, entityDocs]);

  const openUploadDialog = (opts?: {
    docType?: DocumentTypeOption;
    customName?: string;
    checklistItemId?: string;
    isRequired?: boolean;
    replacingDoc?: CRMDocument | null;
  }) => {
    setUploadDocType(opts?.docType ?? 'Passport');
    setUploadCustomName(opts?.customName ?? '');
    setUploadChecklistId(opts?.checklistItemId ?? '');
    setUploadIsRequired(Boolean(opts?.isRequired));
    setUploadIssueDate('');
    setUploadExpiryDate('');
    setSelectedFiles([]);
    setFileValidationErrors([]);
    setUploadProgress(0);
    setReplacingDocTarget(opts?.replacingDoc ?? null);
    setUploadModalOpen(true);
  };

  const handleFilesChosen = (fileList: FileList | null) => {
    const raw = fileList ? Array.from(fileList) : [];
    const { validFiles, errors } = validateSelectedFiles(raw);
    setSelectedFiles(validFiles);
    setFileValidationErrors(errors);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);

    if (uploadDocType === 'Other' && !uploadCustomName.trim()) {
      setFileValidationErrors(['Please enter a custom document name when selecting "Other".']);
      return;
    }

    const { validFiles, errors } = validateSelectedFiles(selectedFiles);
    if (errors.length > 0 || validFiles.length === 0) {
      setFileValidationErrors(
        errors.length > 0 ? errors : ['Select at least one supported file (PDF, JPG, JPEG, PNG).']
      );
      return;
    }

    setIsUploading(true);
    setUploadProgress(35);
    await new Promise((res) => setTimeout(res, 180));
    setUploadProgress(75);
    await new Promise((res) => setTimeout(res, 180));

    try {
      const result = await uploadDocuments({
        entityType,
        entityId,
        files: validFiles,
        documentType: uploadDocType,
        customDocumentName: uploadCustomName.trim() || undefined,
        checklistItemId: uploadChecklistId || undefined,
        isRequired: uploadIsRequired,
        issueDate: uploadIssueDate || undefined,
        expiryDate: uploadExpiryDate || undefined,
        replacesDocumentId: replacingDocTarget?.id,
      });
      setUploadProgress(100);
      setUploadModalOpen(false);
      setBannerMsg({
        type: 'success',
        text: replacingDocTarget
          ? `Uploaded replacement file for "${replacingDocTarget.documentName}". Previous version preserved in history.`
          : `Uploaded ${result.uploaded.length} document${result.uploaded.length === 1 ? '' : 's'} with Demo Scan completed.`,
      });
    } catch (err) {
      setFileValidationErrors([
        err instanceof Error ? err.message : 'Unable to upload documents.',
      ]);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTargetDoc) return;
    if (rejectReason.trim().length < 3) {
      setRejectError('Rejection reason is mandatory (enter at least 3 characters).');
      return;
    }
    try {
      await rejectDocument(rejectTargetDoc.id, rejectReason.trim());
      setBannerMsg({
        type: 'success',
        text: `Rejected "${rejectTargetDoc.documentName}" and recorded mandatory reason.`,
      });
      setRejectTargetDoc(null);
      setRejectReason('');
      setRejectError(null);
    } catch (err) {
      setRejectError(err instanceof Error ? err.message : 'Unable to reject document.');
    }
  };

  const renderStatusBadge = (status: CRMDocument['status']) => {
    switch (status) {
      case 'Verified':
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            Verified
          </span>
        );
      case 'Received':
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300">
            <Clock className="h-3 w-3" />
            Received
          </span>
        );
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300">
            <XCircle className="h-3 w-3" />
            Rejected
          </span>
        );
      case 'Pending':
      default:
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-50/80 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="h-3 w-3" />
            Pending
          </span>
        );
    }
  };

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Frontend-Only & Access Notice */}
      <div className="flex flex-col gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900 sm:flex-row sm:items-center sm:justify-between dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
        <div className="flex min-w-0 items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-semibold break-words">
              Local Demo Document Vault ({entityName})
            </p>
            <p className="text-blue-800/90 dark:text-blue-300 leading-relaxed">
              Files use temporary browser object URLs and local React state (may reset on refresh). Real private cloud storage, backend authorization, and server-side antivirus scanning must be integrated later.
            </p>
          </div>
        </div>
        <Button type="button" size="sm" onClick={() => openUploadDialog()} className="w-full sm:w-auto shrink-0">
          <Upload className="mr-1.5 h-3.5 w-3.5" />
          Upload Documents
        </Button>
      </div>

      {bannerMsg && (
        <div
          className={cn(
            'flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium',
            bannerMsg.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
          )}
        >
          <span>{bannerMsg.text}</span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. Document Overview */}
      <section className="w-full min-w-0 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            1. Document Overview
          </h4>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Service Checklist:
            </span>
            <Select
              value={selectedServiceKey}
              onValueChange={(val) =>
                setSelectedServiceKey(val as DocumentChecklistServiceKey)
              }
            >
              <SelectTrigger className="h-8 w-full sm:w-[220px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOCUMENT_SERVICE_KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {key}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          <Card className="h-full min-w-0">
            <CardContent className="flex h-full flex-col justify-between p-3">
              <p className="text-[11px] font-medium text-slate-500">Required</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                {checklistSummary.totalRequired}
              </p>
            </CardContent>
          </Card>
          <Card className="h-full min-w-0 border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <CardContent className="flex h-full flex-col justify-between p-3">
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Verified
              </p>
              <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-300">
                {checklistSummary.verifiedRequired}
              </p>
            </CardContent>
          </Card>
          <Card className="h-full min-w-0 border-blue-200 bg-blue-50/40 dark:border-blue-900/60 dark:bg-blue-950/20">
            <CardContent className="flex h-full flex-col justify-between p-3">
              <p className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
                Received
              </p>
              <p className="mt-1 text-lg font-bold text-blue-700 dark:text-blue-300">
                {checklistSummary.receivedCount}
              </p>
            </CardContent>
          </Card>
          <Card className="h-full min-w-0 border-rose-200 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/20">
            <CardContent className="flex h-full flex-col justify-between p-3">
              <p className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
                Pending
              </p>
              <p className="mt-1 text-lg font-bold text-rose-700 dark:text-rose-300">
                {checklistSummary.pendingRequiredCount}
              </p>
            </CardContent>
          </Card>
          <Card className="h-full min-w-0 col-span-2 sm:col-span-1 border-rose-300 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30">
            <CardContent className="flex h-full flex-col justify-between p-3">
              <p className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
                Rejected
              </p>
              <p className="mt-1 text-lg font-bold text-rose-700 dark:text-rose-300">
                {checklistSummary.rejectedRequiredCount}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Completion Progress Bar */}
        <div className="w-full min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Document Completion: {checklistSummary.completionPercentage}%
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              {checklistSummary.verifiedRequired} of {checklistSummary.totalRequired} required documents verified (optional items excluded)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${checklistSummary.completionPercentage}%` }}
            />
          </div>
        </div>
      </section>

      {/* 2. Required Documents Checklist */}
      <section className="w-full min-w-0 space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 break-words">
          2. Required Documents Checklist — {selectedServiceKey}
        </h4>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {checklistSummary.items.map((item) => {
            const matched = item.matchedDocument;
            const isVerified = item.status === 'Verified';
            const isReceived = item.status === 'Received';
            const isRejected = item.status === 'Rejected';
            const cardTone = isVerified
              ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/25'
              : isReceived
                ? 'border-blue-200 bg-blue-50/60 dark:border-blue-900/60 dark:bg-blue-950/25'
                : 'border-rose-200 bg-rose-50/60 dark:border-rose-900/60 dark:bg-rose-950/25';

            return (
              <div
                key={item.template.id}
                className={cn(
                  'flex min-w-0 flex-col justify-between gap-2.5 rounded-lg border p-3',
                  cardTone
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-words">
                      {item.template.label}
                    </p>
                    {isRejected && item.rejectionReason && (
                      <p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 break-words">
                        Rejection Reason: {item.rejectionReason}
                      </p>
                    )}
                    {matched && matched.fileSizeBytes > 0 && (
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 break-all">
                        {matched.fileName} ({formatFileSize(matched.fileSizeBytes)}) · {matched.scanStatus}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0">{renderStatusBadge(item.status)}</div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(!matched || matched.status === 'Pending') && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px] bg-white dark:bg-slate-900"
                        onClick={() =>
                          openUploadDialog({
                            docType: item.template.documentType,
                            customName:
                              item.template.documentType === 'Other'
                                ? item.template.label
                                : undefined,
                            checklistItemId: item.template.id,
                            isRequired: item.template.required,
                            replacingDoc: matched ?? null,
                          })
                        }
                      >
                        <Upload className="mr-1 h-3 w-3" />
                        Upload
                      </Button>
                      {!matched && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={async () => {
                            await requestDocument({
                              entityType,
                              entityId,
                              documentType: item.template.documentType,
                              documentName: item.template.label,
                              checklistItemId: item.template.id,
                              isRequired: item.template.required,
                            });
                            setBannerMsg({
                              type: 'success',
                              text: `Marked "${item.template.label}" as Pending (requested).`,
                            });
                          }}
                        >
                          Request
                        </Button>
                      )}
                    </>
                  )}
                  {matched && matched.status !== 'Pending' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px] bg-white dark:bg-slate-900"
                      onClick={() => {
                        if (matched.status === 'Rejected') {
                          openUploadDialog({
                            docType: matched.documentType,
                            customName: matched.customDocumentName,
                            checklistItemId: matched.checklistItemId,
                            isRequired: matched.isRequired,
                            replacingDoc: matched,
                          });
                        } else {
                          setPendingReplaceDoc(matched);
                        }
                      }}
                    >
                      <RefreshCw className="mr-1 h-3 w-3" />
                      {matched.status === 'Rejected' ? 'Upload Replacement' : 'Replace'}
                    </Button>
                  )}
                  {permissions.isAdmin && matched && matched.status === 'Received' && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700"
                        onClick={async () => {
                          await verifyDocument(matched.id);
                          setBannerMsg({
                            type: 'success',
                            text: `Verified "${matched.documentName}".`,
                          });
                        }}
                      >
                        Verify
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => {
                          setRejectTargetDoc(matched);
                          setRejectReason('');
                          setRejectError(null);
                        }}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Uploaded Documents Table */}
      <section className="w-full min-w-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            3. Uploaded &amp; Tracked Documents ({entityDocs.length})
          </h4>
          {!permissions.isAdmin && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Admin review required to mark documents as Verified
            </span>
          )}
        </div>
        <div className="w-full min-w-0 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Document Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>File Name</TableHead>
                <TableHead>Format / Size</TableHead>
                <TableHead className="whitespace-nowrap">Upload Date</TableHead>
                <TableHead>Uploaded By</TableHead>
                <TableHead>Scan Status</TableHead>
                <TableHead className="whitespace-nowrap">Expiry Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entityDocs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-20 text-center text-xs text-slate-500">
                    No documents uploaded or requested yet.
                  </TableCell>
                </TableRow>
              ) : (
                entityDocs.map((doc) => {
                  const expiryInfo = evaluateDocumentExpiry(doc, now);
                  return (
                    <TableRow key={doc.id}>
                      <TableCell className="font-medium text-xs text-slate-900 dark:text-slate-100">
                        <div>
                          <span>{doc.documentName}</span>
                          {doc.version > 1 && (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              v{doc.version}
                            </span>
                          )}
                        </div>
                        {doc.status === 'Rejected' && doc.rejectionReason && (
                          <p className="mt-0.5 max-w-[200px] text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            Reason: {doc.rejectionReason}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{doc.documentType}</TableCell>
                      <TableCell className="max-w-[160px] truncate text-xs text-slate-600 dark:text-slate-300">
                        {doc.fileName}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                        {doc.fileSizeBytes > 0
                          ? `${doc.fileFormat} · ${formatFileSize(doc.fileSizeBytes)}`
                          : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {doc.uploadDate ? formatDate(doc.uploadDate) : 'Pending'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{doc.uploadedBy}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold',
                            doc.scanStatus === 'Demo Scan Passed'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : doc.scanStatus === 'Scan Failed'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          )}
                        >
                          {doc.scanStatus === 'Demo Scan Passed' ? (
                            <ShieldCheck className="h-3 w-3" />
                          ) : (
                            <ShieldAlert className="h-3 w-3" />
                          )}
                          {doc.scanStatus}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {doc.expiryDate ? (
                          <div>
                            <p>{formatDate(doc.expiryDate)}</p>
                            {expiryInfo && (
                              <span
                                className={cn(
                                  'text-[10px] font-semibold',
                                  expiryInfo.tone === 'red'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-orange-600 dark:text-orange-400'
                                )}
                              >
                                {expiryInfo.label}
                              </span>
                            )}
                          </div>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>{renderStatusBadge(doc.status)}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {doc.fileSizeBytes > 0 && (
                            <>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                title="Preview & Details"
                                onClick={() => setPreviewDoc(doc)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                title="Download Document"
                                onClick={async () => {
                                  await recordDocumentDownload(doc.id);
                                  setBannerMsg({
                                    type: 'success',
                                    text: `Downloaded "${doc.fileName}" and recorded download log.`,
                                  });
                                }}
                              >
                                <Download className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Update Issue/Expiry Date"
                            onClick={() => {
                              setExpiryTargetDoc(doc);
                              setEditIssueDate(doc.issueDate ?? '');
                              setEditExpiryDate(doc.expiryDate ?? '');
                            }}
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                          </Button>
                          {doc.status === 'Pending' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() =>
                                openUploadDialog({
                                  docType: doc.documentType,
                                  customName: doc.customDocumentName,
                                  checklistItemId: doc.checklistItemId,
                                  isRequired: doc.isRequired,
                                  replacingDoc: doc,
                                })
                              }
                            >
                              Upload
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => {
                                if (doc.status === 'Rejected') {
                                  openUploadDialog({
                                    docType: doc.documentType,
                                    customName: doc.customDocumentName,
                                    checklistItemId: doc.checklistItemId,
                                    isRequired: doc.isRequired,
                                    replacingDoc: doc,
                                  });
                                } else {
                                  setPendingReplaceDoc(doc);
                                }
                              }}
                            >
                              Replace
                            </Button>
                          )}
                          {permissions.isAdmin && doc.status !== 'Verified' && doc.status !== 'Pending' && (
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700"
                              onClick={async () => {
                                await verifyDocument(doc.id);
                                setBannerMsg({
                                  type: 'success',
                                  text: `Verified "${doc.documentName}".`,
                                });
                              }}
                            >
                              Verify
                            </Button>
                          )}
                          {permissions.isAdmin && doc.status !== 'Rejected' && doc.status !== 'Pending' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => {
                                setRejectTargetDoc(doc);
                                setRejectReason('');
                                setRejectError(null);
                              }}
                            >
                              Reject
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* 4. Pending / Rejected Documents */}
      <section className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          4. Pending &amp; Rejected Required Documents
        </h4>
        {pendingOrRejectedDocs.checklistAlerts.length === 0 &&
        pendingOrRejectedDocs.nonChecklistRejected.length === 0 ? (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:text-emerald-300">
            No pending required documents or rejected items remain for this profile.
          </p>
        ) : (
          <div className="space-y-2">
            {pendingOrRejectedDocs.checklistAlerts.map((item) => (
              <div
                key={`pr-${item.template.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs dark:border-rose-900/60 dark:bg-rose-950/30"
              >
                <div>
                  <p className="font-semibold text-rose-900 dark:text-rose-200">
                    {item.template.label} — {item.status}
                  </p>
                  {item.rejectionReason && (
                    <p className="text-rose-700 dark:text-rose-300">
                      Rejection Reason: {item.rejectionReason}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 bg-white text-xs dark:bg-slate-900"
                  onClick={() =>
                    openUploadDialog({
                      docType: item.template.documentType,
                      customName:
                        item.template.documentType === 'Other' ? item.template.label : undefined,
                      checklistItemId: item.template.id,
                      isRequired: item.template.required,
                      replacingDoc: item.matchedDocument ?? null,
                    })
                  }
                >
                  <Upload className="mr-1 h-3 w-3" />
                  {item.status === 'Rejected' ? 'Upload Replacement' : 'Upload Now'}
                </Button>
              </div>
            ))}
            {pendingOrRejectedDocs.nonChecklistRejected.map((doc) => (
              <div
                key={`rej-${doc.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs dark:border-rose-900/60 dark:bg-rose-950/30"
              >
                <div>
                  <p className="font-semibold text-rose-900 dark:text-rose-200">
                    {doc.documentName} — Rejected
                  </p>
                  {doc.rejectionReason && (
                    <p className="text-rose-700 dark:text-rose-300">
                      Rejection Reason: {doc.rejectionReason}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 bg-white text-xs dark:bg-slate-900"
                  onClick={() =>
                    openUploadDialog({
                      docType: doc.documentType,
                      customName: doc.customDocumentName,
                      checklistItemId: doc.checklistItemId,
                      isRequired: doc.isRequired,
                      replacingDoc: doc,
                    })
                  }
                >
                  <RefreshCw className="mr-1 h-3 w-3" />
                  Upload Replacement
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Expiry Reminders */}
      <section className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          5. Expiry Reminders ({expiryReminders.length})
        </h4>
        {expiryReminders.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800">
            No upcoming expiry alerts within 90 days (documents without expiry dates are excluded).
          </p>
        ) : (
          <div className="space-y-1.5">
            {expiryReminders.map((rem) => (
              <div
                key={`exp-${rem.document.id}`}
                className={cn(
                  'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
                  rem.tone === 'red'
                    ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                    : 'border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200'
                )}
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {rem.document.documentName} ({rem.document.fileName}) — {rem.label}
                </span>
                <span className="font-semibold">Expires {formatDate(rem.document.expiryDate)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. Read-only Document History */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <History className="h-3.5 w-3.5" />
            6. Document Activity History ({entityHistory.length})
          </h4>
          <span className="text-[10px] font-medium uppercase text-slate-400">
            Read-only Audit {archivedDocs.length > 0 ? `· ${archivedDocs.length} archived version(s)` : ''}
          </span>
        </div>
        <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70">
          {entityHistory.length === 0 ? (
            <p className="text-xs text-slate-500">No document history recorded yet.</p>
          ) : (
            entityHistory.map((entry) => (
              <div
                key={entry.id}
                className="border-l-2 border-blue-500 pl-2.5 text-xs space-y-0.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {entry.documentName} — {entry.action}
                  </span>
                  <span className="text-[11px] text-slate-400">{entry.timestamp}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{entry.details}</p>
                <p className="text-[11px] text-slate-400">
                  {entry.performedBy} ({entry.performedByRole})
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Upload / Replacement Modal */}
      <Dialog open={uploadModalOpen} onOpenChange={setUploadModalOpen}>
        <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {replacingDocTarget
                ? `Replace Document — ${replacingDocTarget.documentName}`
                : `Upload Documents — ${entityName}`}
            </DialogTitle>
            <DialogDescription>
              Supported formats: PDF, JPG, JPEG, PNG. Max size: {DEFAULT_MAX_FILE_SIZE_LABEL} per file.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Document Type" required>
                <Select
                  value={uploadDocType}
                  onValueChange={(val) => setUploadDocType(val as DocumentTypeOption)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STANDARD_DOCUMENT_TYPES.map((dt) => (
                      <SelectItem key={dt} value={dt}>
                        {dt}
                      </SelectItem>
                    ))}
                    {uploadDocType !== 'Other' &&
                      !STANDARD_DOCUMENT_TYPES.includes(uploadDocType) && (
                        <SelectItem value={uploadDocType}>{uploadDocType}</SelectItem>
                      )}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Link to Checklist Item (Optional)">
                <Select
                  value={uploadChecklistId || 'NONE'}
                  onValueChange={(val) => {
                    if (val === 'NONE') {
                      setUploadChecklistId('');
                      return;
                    }
                    setUploadChecklistId(val);
                    const found = checklistSummary.items.find((i) => i.template.id === val);
                    if (found) {
                      setUploadDocType(found.template.documentType);
                      setUploadIsRequired(found.template.required);
                      if (found.template.documentType === 'Other') {
                        setUploadCustomName(found.template.label);
                      }
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Standalone document" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Standalone / Not linked</SelectItem>
                    {checklistSummary.items.map((item) => (
                      <SelectItem key={item.template.id} value={item.template.id}>
                        {item.template.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            {uploadDocType === 'Other' && (
              <FormField label="Custom Document Name" htmlFor="doc-custom-name" required>
                <Input
                  id="doc-custom-name"
                  value={uploadCustomName}
                  onChange={(e) => setUploadCustomName(e.target.value)}
                  placeholder="Enter custom document name..."
                />
              </FormField>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Issue Date (Optional)" htmlFor="doc-issue-date">
                <Input
                  id="doc-issue-date"
                  type="date"
                  value={uploadIssueDate}
                  onChange={(e) => setUploadIssueDate(e.target.value)}
                />
              </FormField>
              <FormField label="Expiry Date (Optional)" htmlFor="doc-expiry-date">
                <Input
                  id="doc-expiry-date"
                  type="date"
                  value={uploadExpiryDate}
                  onChange={(e) => setUploadExpiryDate(e.target.value)}
                />
              </FormField>
            </div>

            <FormField
              label={
                replacingDocTarget
                  ? 'Select Replacement File'
                  : 'Select Files (Multiple allowed)'
              }
              required
            >
              <Input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                multiple={!replacingDocTarget}
                onChange={(e) => handleFilesChosen(e.target.files)}
              />
            </FormField>

            {selectedFiles.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  Ready to upload ({selectedFiles.length} file{selectedFiles.length === 1 ? '' : 's'}):
                </p>
                {selectedFiles.map((f) => (
                  <p key={`${f.name}-${f.size}`} className="text-slate-600 dark:text-slate-300">
                    {f.name} · {formatFileSize(f.size)}
                  </p>
                ))}
              </div>
            )}

            {fileValidationErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 space-y-1 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
              >
                {fileValidationErrors.map((err, i) => (
                  <p key={i}>{err}</p>
                ))}
              </div>
            )}

            {isUploading && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-medium text-blue-700 dark:text-blue-300">
                  <span>Simulating upload &amp; demo file check...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100 dark:bg-blue-950">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Note: Demo scan runs locally on metadata/name. Documents remain in Received status until reviewed by an Admin; demo scan never auto-verifies a file.
            </p>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setUploadModalOpen(false)}
                disabled={isUploading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isUploading}>
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                {replacingDocTarget ? 'Upload Replacement' : 'Upload Selected Files'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Replace Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingReplaceDoc)}
        onOpenChange={(open) => {
          if (!open) setPendingReplaceDoc(null);
        }}
        variant="default"
        title="Replace Document"
        description={
          pendingReplaceDoc
            ? `Replace "${pendingReplaceDoc.documentName}" (${pendingReplaceDoc.fileName})? The existing document and its history will be preserved cleanly in the audit log.`
            : ''
        }
        confirmLabel="Continue to Replace"
        onConfirm={() => {
          if (!pendingReplaceDoc) return;
          const target = pendingReplaceDoc;
          setPendingReplaceDoc(null);
          openUploadDialog({
            docType: target.documentType,
            customName: target.customDocumentName,
            checklistItemId: target.checklistItemId,
            isRequired: target.isRequired,
            replacingDoc: target,
          });
        }}
      />

      {/* Reject Document Dialog (Mandatory Reason) */}
      <Dialog
        open={Boolean(rejectTargetDoc)}
        onOpenChange={(open) => {
          if (!open) setRejectTargetDoc(null);
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Reject Document</DialogTitle>
            <DialogDescription>
              Provide a mandatory rejection reason so the assigned employee knows what needs correction.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRejectSubmit} className="space-y-4">
            <FormField
              label="Rejection Reason"
              htmlFor="doc-reject-reason"
              required
              error={rejectError ?? undefined}
            >
              <Textarea
                id="doc-reject-reason"
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectError(null);
                }}
                placeholder="e.g., Document expired, blurry scan, or missing pages..."
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectTargetDoc(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Confirm Reject
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Issue/Expiry Date Modal */}
      <Dialog
        open={Boolean(expiryTargetDoc)}
        onOpenChange={(open) => {
          if (!open) setExpiryTargetDoc(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Update Document Dates</DialogTitle>
            <DialogDescription>
              {expiryTargetDoc?.documentName} ({expiryTargetDoc?.fileName})
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!expiryTargetDoc) return;
              await updateDocumentExpiry(
                expiryTargetDoc.id,
                editIssueDate || undefined,
                editExpiryDate || undefined
              );
              setBannerMsg({
                type: 'success',
                text: `Updated dates for "${expiryTargetDoc.documentName}".`,
              });
              setExpiryTargetDoc(null);
            }}
            className="space-y-4"
          >
            <FormField label="Issue Date (Optional)" htmlFor="edit-doc-issue">
              <Input
                id="edit-doc-issue"
                type="date"
                value={editIssueDate}
                onChange={(e) => setEditIssueDate(e.target.value)}
              />
            </FormField>
            <FormField label="Expiry Date (Optional)" htmlFor="edit-doc-expiry">
              <Input
                id="edit-doc-expiry"
                type="date"
                value={editExpiryDate}
                onChange={(e) => setEditExpiryDate(e.target.value)}
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setExpiryTargetDoc(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Dates</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* File Preview & Details Modal */}
      <Dialog
        open={Boolean(previewDoc)}
        onOpenChange={(open) => {
          if (!open) setPreviewDoc(null);
        }}
      >
        <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{previewDoc?.documentName}</DialogTitle>
            <DialogDescription>
              {previewDoc?.fileName} · {previewDoc?.fileFormat} ·{' '}
              {formatFileSize(previewDoc?.fileSizeBytes ?? 0)}
            </DialogDescription>
          </DialogHeader>
          {previewDoc && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/50">
                <div>
                  <span className="text-slate-500">Type:</span>{' '}
                  <strong>{previewDoc.documentType}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Status:</span>{' '}
                  <strong>{previewDoc.status}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Scan:</span>{' '}
                  <strong>{previewDoc.scanStatus}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Uploaded:</span>{' '}
                  <strong>{formatDate(previewDoc.uploadDate)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">By:</span>{' '}
                  <strong>{previewDoc.uploadedBy}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Expiry:</span>{' '}
                  <strong>{previewDoc.expiryDate ? formatDate(previewDoc.expiryDate) : '—'}</strong>
                </div>
              </div>

              {previewDoc.objectUrl ? (
                previewDoc.fileFormat === 'PDF' ? (
                  <iframe
                    src={previewDoc.objectUrl}
                    title={previewDoc.fileName}
                    className="h-[420px] w-full rounded-lg border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="flex justify-center rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewDoc.objectUrl}
                      alt={previewDoc.fileName}
                      className="max-h-[420px] rounded object-contain"
                    />
                  </div>
                )
              ) : (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
                  <FileText className="h-10 w-10 text-blue-600 dark:text-blue-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Sample Demo Document ({previewDoc.fileFormat})
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    Uploaded files in this session render directly in-browser via temporary object URLs. For pre-seeded demo entries, click Download to test the local download &amp; audit log workflow.
                  </p>
                </div>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    await recordDocumentDownload(previewDoc.id);
                    setBannerMsg({
                      type: 'success',
                      text: `Downloaded "${previewDoc.fileName}" and recorded download log.`,
                    });
                  }}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Download
                </Button>
                <Button type="button" onClick={() => setPreviewDoc(null)}>
                  Close
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
