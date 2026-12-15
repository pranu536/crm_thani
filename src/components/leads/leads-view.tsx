'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BellRing,
  CheckCircle2,
  Handshake,
  Inbox,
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
import { useCRM } from '@/context/crm-context';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { NoticeBanner } from '@/components/shared/notice-banner';
import { LeadFormDialog } from '@/components/leads/lead-form-dialog';
import { LeadDetailDialog } from '@/components/leads/lead-detail-dialog';
import { LeadKanbanBoard } from '@/components/leads/lead-kanban-board';
import { LostReasonDialog } from '@/components/leads/lost-reason-dialog';
import { LeadFollowUpDialog } from '@/components/leads/lead-followup-dialog';
import { LeadFiltersDrawer, type LeadFilterValues } from '@/components/leads/lead-filters-drawer';

const INITIAL_FILTERS: LeadFilterValues = {
  stage: 'ALL',
  destination: 'ALL',
  visaCategory: 'ALL',
  counsellorId: 'ALL',
  source: 'ALL',
  createdFrom: '',
  createdTo: '',
};

const QUICK_CHIPS: Array<{ id: string; label: string }> = [
  { id: 'ALL', label: 'All Leads' },
  { id: 'New', label: 'New Leads' },
  { id: 'Follow-up', label: 'Follow-ups' },
  { id: 'Negotiation', label: 'Negotiation' },
  { id: 'Won', label: 'Confirm' },
  { id: 'Lost', label: 'Reject' },
];

export function LeadsView() {
  const {
    leads,
    counsellors,
    followUps,
    permissions,
    deleteLead,
    moveLeadStage,
    findMatchingCustomerForLead,
    convertLeadToCustomer,
    getCounsellorName,
  } = useCRM();

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<LeadFilterValues>(INITIAL_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [viewingLead, setViewingLead] = useState<Lead | null>(null);
  const [deletingLead, setDeletingLead] = useState<Lead | null>(null);
  const [confirmingLead, setConfirmingLead] = useState<Lead | null>(null);
  const [lostLead, setLostLead] = useState<Lead | null>(null);
  const [followUpTarget, setFollowUpTarget] = useState<{
    lead: Lead;
    followUp: FollowUp | null;
  } | null>(null);

  const [notice, setNotice] = useState<{ message: string; showCustomerLink?: boolean } | null>(
    null
  );

  const filteredLeads = useMemo(() => {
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
          lead.phone.toLowerCase().includes(q) ||
          (lead.currentCity ?? '').toLowerCase().includes(q) ||
          (lead.referralName ?? '').toLowerCase().includes(q) ||
          (lead.partnerAgencyName ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdDate.localeCompare(a.createdDate));
  }, [leads, search, filters]);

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
    setFilters(INITIAL_FILTERS);
  };

  const handleRequestWon = (lead: Lead) => {
    if (!ALLOWED_STAGE_TRANSITIONS[lead.stage].includes('Won')) {
      setNotice({
        message:
          lead.stage === 'Won'
            ? `"${lead.fullName}" is already confirmed.`
            : `Leads in ${formatLeadStageLabel(lead.stage)} must reach Negotiation before moving to Confirm.`,
      });
      return;
    }

    if (lead.convertedCustomerId) {
      setNotice({
        message: `"${lead.fullName}" is already converted to a client.`,
        showCustomerLink: true,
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
        });
        if (linked) {
          setNotice({
            message: `Confirmed "${lead.fullName}" and linked to existing client ${linked.customerCode}.`,
            showCustomerLink: true,
          });
        }
        return;
      }

      const created = await convertLeadToCustomer(lead.id);
      if (created) {
        setNotice({
          message: `Lead "${lead.fullName}" confirmed and Client ${created.customerCode} created.`,
          showCustomerLink: true,
        });
      }
    } catch (err) {
      setNotice({
        message: err instanceof Error ? err.message : 'Failed to confirm lead.',
      });
    }
  };

  const handleRequestLost = (lead: Lead) => {
    if (!ALLOWED_STAGE_TRANSITIONS[lead.stage].includes('Lost')) {
      setNotice({
        message:
          lead.stage === 'Lost' || lead.stage === 'Won'
            ? `"${lead.fullName}" is in a final stage (${formatLeadStageLabel(lead.stage)}).`
            : `Leads in ${formatLeadStageLabel(lead.stage)} must reach Negotiation before rejecting.`,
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
    if (stage === 'Won') {
      handleRequestWon(lead);
      return;
    }
    if (stage === 'Lost') {
      handleRequestLost(lead);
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
  const negotiationCount = leads.filter((l) => l.stage === 'Negotiation').length;
  const followUpsDueCount = leads.filter((l) => {
    if (l.stage === 'Won' || l.stage === 'Lost') return false;
    const hasOpenFollowUp = followUps.some(
      (f) =>
        (f.leadId === l.id || (f.subjectType === 'Lead' && f.subjectId === l.id)) &&
        f.status !== 'Completed'
    );
    return l.stage === 'Follow-up' || hasOpenFollowUp || Boolean(l.nextFollowUpAt);
  }).length;
  const wonCount = leads.filter((l) => l.stage === 'Won').length;
  const lostCount = leads.filter((l) => l.stage === 'Lost').length;

  const hasAnyFilter = search.trim() !== '' || activeFilterChips.length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leads Pipeline"
        description="Manage enquiries across New Leads, Follow-ups, Negotiation, Confirm, and Reject."
        actions={
          permissions.canCreate('leads') ? (
            <Button
              onClick={() => {
                setEditingLead(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Lead
            </Button>
          ) : null
        }
      />

      <NoticeBanner
        message={notice?.message ?? null}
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
          title="Follow-ups Due"
          value={followUpsDueCount}
          icon={BellRing}
          tone="amber"
        />
        <StatCard
          compact
          title="In Negotiation"
          value={negotiationCount}
          icon={Handshake}
          tone="indigo"
        />
        <StatCard
          compact
          title="Confirmed Leads"
          value={wonCount}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          compact
          title="Rejected Leads"
          value={lostCount}
          icon={XCircle}
          tone="rose"
        />
      </div>

      {/* Compact Search + Quick Stage Chips + Filters Drawer Button */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, or phone..."
                className="pl-9"
                aria-label="Search leads"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFiltersOpen(true)}
                className="gap-2"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Filters</span>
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

      {/* Kanban-Only Board */}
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
        onDelete={(lead) => setDeletingLead(lead)}
        onBlockedMove={(message) => setNotice({ message })}
      />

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
      />

      <LeadDetailDialog
        lead={viewingLead}
        open={Boolean(viewingLead)}
        onOpenChange={(open) => {
          if (!open) setViewingLead(null);
        }}
        onEdit={(lead) => {
          setEditingLead(lead);
          setFormOpen(true);
        }}
        onAddFollowUp={(lead) => setFollowUpTarget({ lead, followUp: null })}
        onEditFollowUp={(lead, fu) => setFollowUpTarget({ lead, followUp: fu })}
        onRequestWon={handleRequestWon}
        onRequestLost={handleRequestLost}
        onNotice={(message) => setNotice({ message })}
      />

      <ConfirmDialog
        open={Boolean(confirmingLead)}
        onOpenChange={(open) => {
          if (!open) setConfirmingLead(null);
        }}
        variant="default"
        title="Confirm Lead"
        description={
          confirmingLead
            ? `Move "${confirmingLead.fullName}" to Confirm and create their Client record automatically?`
            : ''
        }
        confirmLabel="Confirm Lead"
        onConfirm={async () => {
          if (!confirmingLead) return;
          const target = confirmingLead;
          setConfirmingLead(null);
          await executeConfirmLead(target);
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
        title="Delete Lead"
        description={
          deletingLead
            ? `Are you sure you want to remove "${deletingLead.fullName}" from leads?`
            : ''
        }
        confirmLabel="Delete Lead"
        onConfirm={async () => {
          if (!deletingLead) return;
          try {
            await deleteLead(deletingLead.id);
            setNotice({ message: `Deleted lead "${deletingLead.fullName}".` });
          } catch (err) {
            setNotice({
              message: err instanceof Error ? err.message : 'Unable to delete lead.',
            });
          }
        }}
      />
    </div>
  );
}
