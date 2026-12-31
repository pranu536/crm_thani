'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BellRing,
  CheckCircle2,
  Handshake,
  Inbox,
  Kanban,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import type { FollowUp, Lead, LeadStage } from '@/types';
import {
  ALLOWED_STAGE_TRANSITIONS,
  LEAD_STAGES,
  formatLeadStageLabel,
} from '@/lib/constants';
import { cn } from '@/lib/utils';
import { matchesPhoneSearch } from '@/lib/phone';
import { useCRM } from '@/context/crm-context';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { NoticeBanner } from '@/components/shared/notice-banner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LeadFormDialog } from '@/components/leads/lead-form-dialog';
import { LeadDetailDialog } from '@/components/leads/lead-detail-dialog';
import { LeadListTable } from '@/components/leads/lead-list-table';
import { LeadKanbanBoard } from '@/components/leads/lead-kanban-board';
import { LostReasonDialog } from '@/components/leads/lost-reason-dialog';
import { LeadFollowUpDialog } from '@/components/leads/lead-followup-dialog';
import { LeadReassignDialog } from '@/components/leads/lead-reassign-dialog';
import { LeadFiltersDrawer, type LeadFilterValues } from '@/components/leads/lead-filters-drawer';
import { computeLeadFollowUpFilterSets } from '@/lib/followup-analytics';
import { useIsClient } from '@/lib/hooks';

const INITIAL_FILTERS: LeadFilterValues = {
  stage: 'ALL',
  destination: 'ALL',
  visaCategory: 'ALL',
  counsellorId: 'ALL',
  source: 'ALL',
  createdFrom: '',
  createdTo: '',
};

type FollowUpFilterMode = 'ALL' | 'TODAY' | 'UPCOMING' | 'OVERDUE' | 'COMPLETED' | 'STALE_3_DAYS';
type LeadsViewMode = 'list' | 'kanban';

const QUICK_CHIPS: Array<{ id: string; label: string }> = [
  { id: 'ALL', label: 'All Stages' },
  { id: 'New', label: 'New' },
  { id: 'Contacted', label: 'Contacted' },
  { id: 'Interested', label: 'Interested' },
  { id: 'Documents Pending', label: 'Docs Pending' },
  { id: 'Payment Pending', label: 'Payment Pending' },
  { id: 'Converted', label: 'Converted' },
  { id: 'Lost', label: 'Lost' },
];

export function LeadsView() {
  const {
    leads,
    customers,
    counsellors,
    followUps,
    permissions,
    deleteLead,
    moveLeadStage,
    findMatchingCustomerForLead,
    convertLeadToCustomer,
    getCounsellorName,
  } = useCRM();

  const router = useRouter();
  const searchParams = useSearchParams();
  const isClient = useIsClient();
  const [viewMode, setViewMode] = useState<LeadsViewMode>('list');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<LeadFilterValues>(INITIAL_FILTERS);
  const [followUpMode, setFollowUpMode] = useState<FollowUpFilterMode>('ALL');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [viewingLead, setViewingLead] = useState<Lead | null>(null);
  const [deletingLead, setDeletingLead] = useState<Lead | null>(null);
  const [confirmingLead, setConfirmingLead] = useState<Lead | null>(null);
  const [lostLead, setLostLead] = useState<Lead | null>(null);
  const [reassignLead, setReassignLead] = useState<Lead | null>(null);
  const [followUpTarget, setFollowUpTarget] = useState<{
    lead: Lead;
    followUp: FollowUp | null;
  } | null>(null);

  const [notice, setNotice] = useState<{
    message: string;
    variant?: 'success' | 'error';
    showCustomerLink?: boolean;
  } | null>(null);

  const leadIdParam = searchParams.get('leadId');
  const effectiveViewingLead =
    viewingLead ?? (leadIdParam ? leads.find((l) => l.id === leadIdParam) ?? null : null);

  const baseFilteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads
      .filter((lead) => {
        if (filters.stage !== 'ALL' && lead.stage !== filters.stage) return false;
        if (filters.source !== 'ALL' && lead.source !== filters.source) return false;
        if (filters.counsellorId !== 'ALL' && lead.assignedCounsellorId !== filters.counsellorId) {
          return false;
        }
        if (filters.destination !== 'ALL' && lead.interestedDestination !== filters.destination) {
          return false;
        }
        if (filters.visaCategory !== 'ALL' && lead.interestedVisaType !== filters.visaCategory) {
          return false;
        }
        if (filters.createdFrom && lead.createdDate < filters.createdFrom) return false;
        if (filters.createdTo && lead.createdDate > filters.createdTo) return false;
        if (!q) return true;
        return (
          lead.fullName.toLowerCase().includes(q) ||
          (lead.email ?? '').toLowerCase().includes(q) ||
          matchesPhoneSearch(lead.phone, q) ||
          (lead.currentCity ?? '').toLowerCase().includes(q) ||
          (lead.referralName ?? '').toLowerCase().includes(q) ||
          (lead.partnerAgencyName ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdDate.localeCompare(a.createdDate));
  }, [leads, search, filters]);

  const now = useMemo(
    () => (isClient ? new Date() : new Date('2026-12-01T10:00:00')),
    [isClient]
  );

  const overallTrackingSets = useMemo(
    () => computeLeadFollowUpFilterSets(leads, followUps, getCounsellorName, now),
    [leads, followUps, getCounsellorName, now]
  );

  const trackingSets = useMemo(
    () => computeLeadFollowUpFilterSets(baseFilteredLeads, followUps, getCounsellorName, now),
    [baseFilteredLeads, followUps, getCounsellorName, now]
  );

  const filteredLeads = useMemo(() => {
    return baseFilteredLeads.filter((lead) => {
      if (followUpMode === 'TODAY' && !trackingSets.todayIds.has(lead.id)) return false;
      if (followUpMode === 'UPCOMING' && !trackingSets.upcomingIds.has(lead.id)) return false;
      if (followUpMode === 'OVERDUE' && !trackingSets.overdueIds.has(lead.id)) return false;
      if (followUpMode === 'COMPLETED' && !trackingSets.completedIds.has(lead.id)) return false;
      if (followUpMode === 'STALE_3_DAYS' && !trackingSets.staleIds.has(lead.id)) return false;
      return true;
    });
  }, [baseFilteredLeads, followUpMode, trackingSets]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.stage !== 'ALL') {
      const stageTitle = LEAD_STAGES.find((s) => s.id === filters.stage)?.title ?? filters.stage;
      chips.push({
        key: 'stage',
        label: `Stage: ${stageTitle}`,
        onRemove: () => setFilters((prev) => ({ ...prev, stage: 'ALL' })),
      });
    }
    if (filters.destination !== 'ALL') {
      chips.push({
        key: 'destination',
        label: `Destination: ${filters.destination}`,
        onRemove: () => setFilters((prev) => ({ ...prev, destination: 'ALL' })),
      });
    }
    if (filters.visaCategory !== 'ALL') {
      chips.push({
        key: 'visa',
        label: `Visa: ${filters.visaCategory}`,
        onRemove: () => setFilters((prev) => ({ ...prev, visaCategory: 'ALL' })),
      });
    }
    if (filters.counsellorId !== 'ALL') {
      chips.push({
        key: 'counsellor',
        label: `Employee: ${getCounsellorName(filters.counsellorId)}`,
        onRemove: () => setFilters((prev) => ({ ...prev, counsellorId: 'ALL' })),
      });
    }
    if (filters.source !== 'ALL') {
      chips.push({
        key: 'source',
        label: `Source: ${filters.source}`,
        onRemove: () => setFilters((prev) => ({ ...prev, source: 'ALL' })),
      });
    }
    if (filters.createdFrom) {
      chips.push({
        key: 'createdFrom',
        label: `From: ${filters.createdFrom}`,
        onRemove: () => setFilters((prev) => ({ ...prev, createdFrom: '' })),
      });
    }
    if (filters.createdTo) {
      chips.push({
        key: 'createdTo',
        label: `To: ${filters.createdTo}`,
        onRemove: () => setFilters((prev) => ({ ...prev, createdTo: '' })),
      });
    }
    return chips;
  }, [filters, getCounsellorName]);

  const clearAllFilters = () => {
    setSearch('');
    setFollowUpMode('ALL');
    setFilters(INITIAL_FILTERS);
  };

  const handleRequestWon = (lead: Lead) => {
    const existingClient =
      (lead.convertedCustomerId
        ? customers.find((c) => c.id === lead.convertedCustomerId)
        : undefined) ?? customers.find((c) => c.sourceLeadId === lead.id);

    if (lead.convertedCustomerId || existingClient) {
      setNotice({
        message: `"${lead.fullName}" is already converted to a client${existingClient?.customerCode ? ` (${existingClient.customerCode})` : ''}.`,
        variant: 'success',
        showCustomerLink: permissions.canView('clients'),
      });
      return;
    }

    if (lead.stage === 'Lost') {
      setNotice({
        message: `"${lead.fullName}" cannot be converted from ${formatLeadStageLabel(lead.stage)}.`,
        variant: 'error',
      });
      return;
    }

    setConfirmingLead(lead);
  };

  const executeConfirmLead = async (lead: Lead) => {
    try {
      const matchingExisting = findMatchingCustomerForLead(lead);
      if (matchingExisting) {
        const linked = await convertLeadToCustomer(lead.id, {
          linkCustomerId: matchingExisting.id,
          force: lead.stage === 'Converted',
        });
        if (linked) {
          setViewingLead(null);
          if (leadIdParam) router.replace('/leads', { scroll: false });
          setNotice({
            message:
              linked.customerCode === 'Created'
                ? `Confirmed "${lead.fullName}" and linked client record.`
                : `Confirmed "${lead.fullName}" and linked to existing client ${linked.customerCode}.`,
            variant: 'success',
            showCustomerLink: permissions.canView('clients'),
          });
        }
        return;
      }

      const created = await convertLeadToCustomer(lead.id, {
        force: lead.stage === 'Converted',
      });
      if (created) {
        setViewingLead(null);
        if (leadIdParam) router.replace('/leads', { scroll: false });
        setNotice({
          message:
            created.customerCode === 'Created'
              ? `Lead "${lead.fullName}" converted to a Client.`
              : `Lead "${lead.fullName}" converted and Client ${created.customerCode} created.`,
          variant: 'success',
          showCustomerLink: permissions.canView('clients'),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to convert lead.';
      setNotice({ message: msg, variant: 'error' });
      throw err;
    }
  };

  const handleRequestLost = (lead: Lead) => {
    if (!ALLOWED_STAGE_TRANSITIONS[lead.stage].includes('Lost')) {
      setNotice({
        message: `"${lead.fullName}" is in a final stage (${formatLeadStageLabel(lead.stage)}).`,
      });
      return;
    }
    setLostLead(lead);
  };

  const handleMoveStage = async (lead: Lead, stage: LeadStage) => {
    if (!permissions.canEdit('leads')) {
      setNotice({
        message: 'You do not have permission to edit lead stages.',
      });
      return;
    }
    if (!ALLOWED_STAGE_TRANSITIONS[lead.stage].includes(stage)) {
      setNotice({
        message: `Invalid stage transition from ${formatLeadStageLabel(lead.stage)} to ${formatLeadStageLabel(stage)}.`,
      });
      return;
    }
    if (stage === 'Lost') {
      handleRequestLost(lead);
      return;
    }
    if (stage === 'Converted') {
      handleRequestWon(lead);
      return;
    }
    if (!lead.assignedCounsellorId || !lead.nextFollowUpAt || !lead.nextFollowUpTime) {
      setNotice({
        message: `Cannot move "${lead.fullName}" to ${formatLeadStageLabel(stage)}: Assigned Employee, Next Follow-up Date, and Next Follow-up Time are mandatory before changing stages.`,
        variant: 'error',
      });
      return;
    }
    try {
      await moveLeadStage(lead.id, stage);
      setNotice({ message: `Moved "${lead.fullName}" to ${formatLeadStageLabel(stage)}.` });
    } catch (err) {
      setNotice({
        message: err instanceof Error ? err.message : 'Unable to update lead stage.',
      });
    }
  };

  const newCount = leads.filter((l) => l.stage === 'New').length;
  const activeStageCount = leads.filter(
    (l) =>
      l.stage === 'Contacted' ||
      l.stage === 'Interested' ||
      l.stage === 'Documents Pending' ||
      l.stage === 'Payment Pending'
  ).length;
  const overdueCount = overallTrackingSets.overdueIds.size;
  const wonCount = leads.filter((l) => l.stage === 'Converted').length;
  const lostCount = leads.filter((l) => l.stage === 'Lost').length;

  const filterResetKey = useMemo(
    () => `${search}|${followUpMode}|${JSON.stringify(filters)}`,
    [search, followUpMode, filters]
  );

  const hasAnyFilter = search.trim() !== '' || followUpMode !== 'ALL' || activeFilterChips.length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leads Management"
        description="Track enquiries across follow-ups and pipeline stages using List View or Kanban View."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Leads view switcher"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                )}
              >
                <List className="h-3.5 w-3.5" />
                List View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  viewMode === 'kanban'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                )}
              >
                <Kanban className="h-3.5 w-3.5" />
                Kanban View
              </button>
            </div>
            {permissions.canCreate('leads') && (
              <Button
                onClick={() => {
                  setEditingLead(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Lead
              </Button>
            )}
          </div>
        }
      />

      <NoticeBanner
        message={notice?.message ?? null}
        variant={notice?.variant ?? 'success'}
        onDismiss={() => setNotice(null)}
        action={
          notice?.showCustomerLink ? (
            <Button asChild size="sm" variant="outline" className="h-7 bg-white text-xs">
              <Link href="/clients">View Clients</Link>
            </Button>
          ) : null
        }
      />

      {/* Pipeline Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          compact
          title="Total Leads"
          value={leads.length}
          icon={UserPlus}
          tone="slate"
        />
        <StatCard
          compact
          title="New Leads"
          value={newCount}
          icon={Inbox}
          tone="blue"
        />
        <StatCard
          compact
          title="Active Pipeline"
          value={activeStageCount}
          icon={Handshake}
          tone="indigo"
        />
        <StatCard
          compact
          title="Overdue Follow-ups"
          value={overdueCount}
          icon={BellRing}
          tone="rose"
        />
        <StatCard
          compact
          title="Converted Leads"
          value={wonCount}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          compact
          title="Lost Leads"
          value={lostCount}
          icon={XCircle}
          tone="rose"
        />
      </div>

      {/* Search, Inline Filters & Follow-up Status Chips (preserved across List & Kanban views) */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="relative flex-1 xl:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by lead name or phone..."
                className="pl-9"
                aria-label="Search leads"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {permissions.canAssignLeads && (
                <Select
                  value={filters.counsellorId}
                  onValueChange={(val) =>
                    setFilters((prev) => ({ ...prev, counsellorId: val }))
                  }
                >
                  <SelectTrigger className="h-9 w-[165px] text-xs" aria-label="Filter by employee">
                    <SelectValue placeholder="All Employees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Employees</SelectItem>
                    {counsellors.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Select
                value={filters.stage}
                onValueChange={(val) => setFilters((prev) => ({ ...prev, stage: val }))}
              >
                <SelectTrigger className="h-9 w-[165px] text-xs" aria-label="Filter by stage">
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Stages</SelectItem>
                  {LEAD_STAGES.map((st) => (
                    <SelectItem key={st.id} value={st.id}>
                      {st.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={followUpMode}
                onValueChange={(val) => setFollowUpMode(val as FollowUpFilterMode)}
              >
                <SelectTrigger className="h-9 w-[170px] text-xs" aria-label="Filter by follow-up status">
                  <SelectValue placeholder="Follow-up Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Follow-up Status</SelectItem>
                  <SelectItem value="TODAY">Today</SelectItem>
                  <SelectItem value="UPCOMING">Upcoming</SelectItem>
                  <SelectItem value="OVERDUE">Overdue</SelectItem>
                  <SelectItem value="COMPLETED">Completed</SelectItem>
                  <SelectItem value="STALE_3_DAYS">No Update (3+ Days)</SelectItem>
                </SelectContent>
              </Select>

              <Input
                type="date"
                aria-label="Created from date"
                title="From Created Date"
                value={filters.createdFrom}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, createdFrom: e.target.value }))
                }
                className="h-9 w-[140px] text-xs"
              />
              <Input
                type="date"
                aria-label="Created to date"
                title="To Created Date"
                value={filters.createdTo}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, createdTo: e.target.value }))
                }
                className="h-9 w-[140px] text-xs"
              />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFiltersOpen(true)}
                className="h-9 gap-1.5"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>More</span>
                {activeFilterChips.length > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-semibold text-white">
                    {activeFilterChips.length}
                  </span>
                )}
              </Button>
              {hasAnyFilter && (
                <Button type="button" variant="ghost" size="sm" onClick={clearAllFilters}>
                  Clear All
                </Button>
              )}
            </div>
          </div>

          {/* Follow-up Focus Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Follow-up tracking filters">
            <button
              type="button"
              onClick={() => setFollowUpMode('ALL')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                followUpMode === 'ALL'
                  ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300'
              )}
            >
              All ({baseFilteredLeads.length})
            </button>
            <button
              type="button"
              onClick={() => setFollowUpMode('TODAY')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                followUpMode === 'TODAY'
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : 'border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100 dark:border-orange-800/70 dark:bg-orange-950/50 dark:text-orange-300'
              )}
            >
              Today ({trackingSets.todayIds.size})
            </button>
            <button
              type="button"
              onClick={() => setFollowUpMode('UPCOMING')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                followUpMode === 'UPCOMING'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300'
              )}
            >
              Upcoming ({trackingSets.upcomingIds.size})
            </button>
            <button
              type="button"
              onClick={() => setFollowUpMode('OVERDUE')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                followUpMode === 'OVERDUE'
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300'
              )}
            >
              Overdue ({trackingSets.overdueIds.size})
            </button>
            <button
              type="button"
              onClick={() => setFollowUpMode('COMPLETED')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                followUpMode === 'COMPLETED'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
              )}
            >
              Completed ({trackingSets.completedIds.size})
            </button>
            <button
              type="button"
              onClick={() => setFollowUpMode('STALE_3_DAYS')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                followUpMode === 'STALE_3_DAYS'
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
              )}
            >
              No Update 3+ Days ({trackingSets.staleIds.size})
            </button>
          </div>

          {/* Quick Stage Chips */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick stage filters">
            {QUICK_CHIPS.map((chip) => {
              const active = filters.stage === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, stage: chip.id }))}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Active Removable Filter Chips */}
          {activeFilterChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-2.5">
              <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400 mr-1">
                Active:
              </span>
              {activeFilterChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300"
                >
                  <span>{chip.label}</span>
                  <button
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`Remove ${chip.label}`}
                    className="rounded-sm p-0.5 hover:bg-blue-100 dark:hover:bg-blue-900 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={clearAllFilters}
                className="ml-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline cursor-pointer"
              >
                Clear All
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Initial Empty State Callout when no leads exist */}
      {leads.length === 0 && (
        <EmptyState
          icon={UserPlus}
          title="No leads added yet."
          description={
            permissions.canCreate('leads')
              ? 'Start by adding your first lead.'
              : 'No leads have been assigned to you yet.'
          }
          actionLabel={permissions.canCreate('leads') ? 'Add Lead' : undefined}
          onAction={
            permissions.canCreate('leads')
              ? () => {
                  setEditingLead(null);
                  setFormOpen(true);
                }
              : undefined
          }
        />
      )}

      {/* List View (default) or Kanban View sharing identical state */}
      {viewMode === 'list' ? (
        <LeadListTable
          leads={filteredLeads}
          trackingByLeadId={trackingSets.trackingByLeadId}
          completedLeadIds={trackingSets.completedIds}
          filterResetKey={filterResetKey}
          onView={(lead) => setViewingLead(lead)}
          onEdit={(lead) => {
            setEditingLead(lead);
            setFormOpen(true);
          }}
          onAddFollowUp={(lead) => setFollowUpTarget({ lead, followUp: null })}
          onRequestReassign={(lead) => setReassignLead(lead)}
          onDelete={(lead) => setDeletingLead(lead)}
        />
      ) : (
        <LeadKanbanBoard
          leads={filteredLeads}
          followUps={followUps}
          onAddNewLead={() => {
            setEditingLead(null);
            setFormOpen(true);
          }}
          onView={(lead) => setViewingLead(lead)}
          onEdit={(lead) => {
            setEditingLead(lead);
            setFormOpen(true);
          }}
          onAddFollowUp={(lead) => setFollowUpTarget({ lead, followUp: null })}
          onMoveStage={handleMoveStage}
          onRequestWon={handleRequestWon}
          onRequestLost={handleRequestLost}
          onRequestReassign={(lead) => setReassignLead(lead)}
          onDelete={(lead) => setDeletingLead(lead)}
          onBlockedMove={(message) => setNotice({ message })}
        />
      )}

      {/* Side Filter Drawer */}
      <LeadFiltersDrawer
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        filters={filters}
        counsellors={counsellors}
        onChange={setFilters}
        onClearAll={clearAllFilters}
      />

      {/* Dialogs */}
      <LeadFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        lead={editingLead}
        onSaved={(message) => setNotice({ message })}
        onOpenExistingLead={(existingLead) => setViewingLead(existingLead)}
      />

      <LeadDetailDialog
        lead={effectiveViewingLead}
        open={Boolean(effectiveViewingLead)}
        onOpenChange={(open) => {
          if (!open) {
            setViewingLead(null);
            if (leadIdParam) router.replace('/leads', { scroll: false });
          }
        }}
        onEdit={(lead) => {
          setEditingLead(lead);
          setFormOpen(true);
        }}
        onAddFollowUp={(lead) => setFollowUpTarget({ lead, followUp: null })}
        onEditFollowUp={(lead, fu) => setFollowUpTarget({ lead, followUp: fu })}
        onRequestWon={handleRequestWon}
        onRequestLost={handleRequestLost}
        onRequestReassign={(lead) => setReassignLead(lead)}
        onNotice={(message) => setNotice({ message })}
      />

      <LeadReassignDialog
        lead={reassignLead}
        open={Boolean(reassignLead)}
        onOpenChange={(open) => {
          if (!open) setReassignLead(null);
        }}
        onReassigned={(message) => setNotice({ message })}
      />

      <ConfirmDialog
        open={Boolean(confirmingLead)}
        onOpenChange={(open) => {
          if (!open) setConfirmingLead(null);
        }}
        variant="default"
        title="Convert Lead to Client"
        description={
          confirmingLead
            ? `Move "${confirmingLead.fullName}" to Converted and create their Client record automatically?`
            : ''
        }
        confirmLabel="Convert Lead"
        onConfirm={async () => {
          if (!confirmingLead) return;
          await executeConfirmLead(confirmingLead);
        }}
      />

      <LostReasonDialog
        lead={lostLead}
        open={Boolean(lostLead)}
        onOpenChange={(open) => {
          if (!open) setLostLead(null);
        }}
        onMarkedLost={(message) => setNotice({ message })}
      />

      <LeadFollowUpDialog
        lead={followUpTarget?.lead ?? null}
        followUp={followUpTarget?.followUp ?? null}
        open={Boolean(followUpTarget)}
        onOpenChange={(open) => {
          if (!open) setFollowUpTarget(null);
        }}
        onSaved={(message) => setNotice({ message })}
      />

      <ConfirmDialog
        open={Boolean(deletingLead)}
        onOpenChange={(open) => {
          if (!open) setDeletingLead(null);
        }}
        title="Delete Lead?"
        description="Are you sure you want to delete this lead? This action cannot be undone."
        confirmLabel="Delete Lead"
        cancelLabel="Cancel"
        onConfirm={async () => {
          if (!deletingLead) return;
          try {
            await deleteLead(deletingLead.id);
            setNotice({
              message: `Deleted lead "${deletingLead.fullName}".`,
              variant: 'success',
            });
          } catch (err) {
            setNotice({
              message: err instanceof Error ? err.message : 'Unable to delete lead.',
              variant: 'error',
            });
          }
        }}
      />
    </div>
  );
}
