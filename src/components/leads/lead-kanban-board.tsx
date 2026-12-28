'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { FollowUp, Lead, LeadStage } from '@/types';
import { ALLOWED_STAGE_TRANSITIONS, LEAD_STAGES } from '@/lib/constants';
import { canAccessLead } from '@/lib/rbac';
import { Button } from '@/components/ui/button';
import { LeadKanbanCard } from '@/components/leads/lead-kanban-card';
import { useCRM } from '@/context/crm-context';
import { cn } from '@/lib/utils';

interface LeadKanbanBoardProps {
  leads: Lead[];
  followUps: FollowUp[];
  onAddNewLead: () => void;
  onView: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  onAddFollowUp: (lead: Lead) => void;
  onMoveStage: (lead: Lead, stage: LeadStage) => void;
  onRequestWon: (lead: Lead) => void;
  onRequestLost: (lead: Lead) => void;
  onRequestReassign?: (lead: Lead) => void;
  onDelete: (lead: Lead) => void;
  onBlockedMove: (message: string) => void;
}

const MIME_LEAD_ID = 'application/x-crm-lead-id';

function stageLabel(stage: LeadStage): string {
  return LEAD_STAGES.find((s) => s.id === stage)?.title ?? stage;
}

export function LeadKanbanBoard({
  leads,
  followUps,
  onAddNewLead,
  onView,
  onEdit,
  onAddFollowUp,
  onMoveStage,
  onRequestWon,
  onRequestLost,
  onRequestReassign,
  onDelete,
  onBlockedMove,
}: LeadKanbanBoardProps) {
  const { permissions, session } = useCRM();
  const [draggingLeadId, setDraggingLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStage | null>(null);

  const draggingLead = draggingLeadId
    ? leads.find((l) => l.id === draggingLeadId) ?? null
    : null;

  const handleDropOnColumn = (e: React.DragEvent, targetStage: LeadStage) => {
    e.preventDefault();
    const crmLeadId = e.dataTransfer.getData(MIME_LEAD_ID);
    const leadId = crmLeadId || draggingLeadId;
    setDragOverStage(null);
    setDraggingLeadId(null);
    if (!leadId) return;

    if (!permissions.canEdit('leads')) {
      onBlockedMove('You do not have permission to edit lead stages.');
      return;
    }

    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.stage === targetStage) return;

    if (!canAccessLead(lead, session, permissions)) {
      onBlockedMove('You do not have permission to move this lead.');
      return;
    }

    const allowedNext = ALLOWED_STAGE_TRANSITIONS[lead.stage];
    if (!allowedNext.includes(targetStage)) {
      if (allowedNext.length === 0) {
        onBlockedMove(
          `"${lead.fullName}" is in ${stageLabel(lead.stage)}, which is a final stage.`
        );
      } else {
        onBlockedMove(
          `Invalid stage transition from ${stageLabel(lead.stage)} to ${stageLabel(targetStage)}.`
        );
      }
      return;
    }

    if (targetStage === 'Lost') {
      onRequestLost(lead);
      return;
    }

    if (!lead.assignedCounsellorId || !lead.nextFollowUpAt || !lead.nextFollowUpTime) {
      onBlockedMove(
        `Cannot move "${lead.fullName}" to ${stageLabel(targetStage)}: Assigned Employee, Next Follow-up Date, and Next Follow-up Time are required before changing stages.`
      );
      return;
    }

    if (targetStage === 'Converted') {
      onRequestWon(lead);
      return;
    }

    onMoveStage(lead, targetStage);
  };

  return (
    <div className="flex gap-4 overflow-x-auto pb-3">
      {LEAD_STAGES.map((col) => {
        const colLeads = leads.filter((l) => l.stage === col.id);
        const isHovered = dragOverStage === col.id;
        const isDragging = Boolean(draggingLead);
        const isValidTarget = draggingLead
          ? ALLOWED_STAGE_TRANSITIONS[draggingLead.stage].includes(col.id)
          : false;
        const isSameColumn = draggingLead?.stage === col.id;
        const canQuickAdd = col.id === 'New' && permissions.canCreate('leads');

        return (
          <div
            key={col.id}
            data-stage={col.id}
            onDragEnter={(e) => {
              if (!draggingLead) return;
              e.preventDefault();
              if (dragOverStage !== col.id) setDragOverStage(col.id);
            }}
            onDragOver={(e) => {
              if (!draggingLead) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = isValidTarget ? 'move' : 'none';
              if (dragOverStage !== col.id) setDragOverStage(col.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                if (dragOverStage === col.id) setDragOverStage(null);
              }
            }}
            onDrop={(e) => handleDropOnColumn(e, col.id)}
            className={cn(
              'flex min-w-[276px] flex-1 flex-col rounded-xl border border-slate-200 border-t-4 bg-slate-100/70 transition-all dark:border-slate-800 dark:bg-slate-900/60',
              col.accentClass,
              isDragging && isValidTarget && !isHovered && 'ring-1 ring-blue-400/60 bg-blue-50/20 dark:bg-blue-950/30',
              isHovered && isValidTarget && 'ring-2 ring-blue-500/80 bg-blue-50/50 dark:bg-blue-950/50',
              isHovered && isDragging && !isValidTarget && !isSameColumn && 'ring-2 ring-rose-300 bg-rose-50/30 dark:bg-rose-950/40',
              isDragging && !isValidTarget && !isSameColumn && 'opacity-75'
            )}
          >
            {/* Column Header */}
            <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 bg-white/80 px-3.5 py-3 rounded-t-lg dark:border-slate-800 dark:bg-slate-900/90">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {col.title}
                  </h2>
                  <span
                    className={cn(
                      'inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border px-1.5 text-[11px] font-semibold',
                      col.badgeClass
                    )}
                  >
                    {colLeads.length}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {col.description}
                </p>
              </div>
              {canQuickAdd && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 shrink-0"
                  aria-label="Add lead to New Leads"
                  onClick={onAddNewLead}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              )}
            </div>

            {/* Cards List */}
            <div className="flex-1 space-y-2.5 p-2.5 min-h-[240px]">
              {isHovered && isValidTarget && !isSameColumn && (
                <div className="rounded-lg border border-dashed border-blue-400 bg-blue-50/90 px-3 py-2 text-center text-xs font-medium text-blue-700 dark:border-blue-600 dark:bg-blue-950/70 dark:text-blue-300">
                  Drop here to move to {col.title}
                </div>
              )}
              {isHovered && isDragging && !isValidTarget && !isSameColumn && (
                <div className="rounded-lg border border-dashed border-rose-300 bg-rose-50/90 px-3 py-2 text-center text-xs font-medium text-rose-700 dark:border-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                  Final stage leads cannot be moved to {col.title}
                </div>
              )}
              {colLeads.length === 0 ? (
                <div className="flex h-36 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white/60 px-3 text-center dark:border-slate-800 dark:bg-slate-950/40">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    No leads in {col.title.toLowerCase()}
                  </p>
                  {canQuickAdd && (
                    <button
                      type="button"
                      onClick={onAddNewLead}
                      className="mt-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      + Add lead
                    </button>
                  )}
                </div>
              ) : (
                colLeads.map((lead) => {
                  const latestOpenFollowUp = followUps
                    .filter(
                      (f) =>
                        (f.leadId === lead.id ||
                          (f.subjectType === 'Lead' && f.subjectId === lead.id)) &&
                        f.status !== 'Completed'
                    )
                    .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate))[0];

                  return (
                    <LeadKanbanCard
                      key={lead.id}
                      lead={lead}
                      latestOpenFollowUp={latestOpenFollowUp}
                      isBeingDragged={draggingLeadId === lead.id}
                      onDragStartLead={setDraggingLeadId}
                      onDragEndLead={() => {
                        setDraggingLeadId(null);
                        setDragOverStage(null);
                      }}
                      onView={onView}
                      onEdit={onEdit}
                      onAddFollowUp={onAddFollowUp}
                      onMoveStage={onMoveStage}
                      onRequestWon={onRequestWon}
                      onRequestLost={onRequestLost}
                      onRequestReassign={onRequestReassign}
                      onDelete={onDelete}
                    />
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
