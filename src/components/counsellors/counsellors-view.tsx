'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Eye,
  KeyRound,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Counsellor } from '@/types';
import { COUNSELLOR_STATUSES } from '@/lib/constants';
import { hasLeadManageAllPermission } from '@/lib/permissions';
import { useCRM } from '@/context/crm-context';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { NoticeBanner } from '@/components/shared/notice-banner';
import { CounsellorFormDialog } from '@/components/counsellors/counsellor-form-dialog';
import { CounsellorProfileDialog } from '@/components/counsellors/counsellor-profile-dialog';
import { AssignLeadDialog } from '@/components/counsellors/assign-lead-dialog';
import { ReassignCaseloadDialog } from '@/components/counsellors/reassign-caseload-dialog';

export function CounsellorsView() {
  const {
    counsellors,
    leads,
    customers,
    deleteCounsellor,
    deactivateCounsellorAccess,
    reactivateCounsellorAccess,
  } = useCRM();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingCounsellor, setEditingCounsellor] = useState<Counsellor | null>(null);
  const [viewingCounsellor, setViewingCounsellor] = useState<Counsellor | null>(null);
  const [assigningCounsellor, setAssigningCounsellor] = useState<Counsellor | null>(null);
  const [reassigningCounsellor, setReassigningCounsellor] = useState<Counsellor | null>(null);
  const [togglingAccessCounsellor, setTogglingAccessCounsellor] = useState<Counsellor | null>(
    null
  );
  const [deletingCounsellor, setDeletingCounsellor] = useState<Counsellor | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const enrichedCounsellors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return counsellors
      .filter((c) => {
        if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.specialization.toLowerCase().includes(q)
        );
      })
      .map((c) => {
        const assignedLeads = leads.filter((l) => l.assignedCounsellorId === c.id);
        const assignedCustomers = customers.filter(
          (cust) => cust.assignedCounsellorId === c.id
        );
        const convertedLeads = assignedLeads.filter(
          (l) => l.stage === 'Won' || l.status === 'Converted'
        ).length;
        const totalPool = assignedLeads.length + assignedCustomers.length;
        const conversionRate =
          totalPool > 0
            ? Math.round(((convertedLeads + assignedCustomers.length) / totalPool) * 100)
            : 0;
        return {
          ...c,
          leadCount: assignedLeads.length,
          customerCount: assignedCustomers.length,
          conversionRate,
        };
      });
  }, [counsellors, leads, customers, search, statusFilter]);

  const activeCounsellors = counsellors.filter((c) => c.status === 'Active').length;
  const totalAssignedLeads = leads.length;
  const totalAssignedCustomers = customers.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Employee Management"
        description="Manage consultancy employees, service specializations, caseload distribution, and conversion performance."
        actions={
          <Button
            onClick={() => {
              setEditingCounsellor(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        }
      />

      <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          title="Total Employees"
          value={counsellors.length}
          subtitle="Registered consultancy staff"
          icon={UserCheck}
          tone="slate"
        />
        <StatCard
          title="Active Employees"
          value={activeCounsellors}
          subtitle="Available for assignments"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Assigned Leads"
          value={totalAssignedLeads}
          subtitle="Active pipeline enquiries"
          icon={UserPlus}
          tone="blue"
        />
        <StatCard
          title="Managed Clients"
          value={totalAssignedCustomers}
          subtitle="Active client portfolios"
          icon={Users}
          tone="indigo"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee or specialization..."
            className="pl-9 bg-white dark:bg-[#0B1B2B]"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px] bg-white dark:bg-[#0B1B2B]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            {COUNSELLOR_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Employee Cards Grid */}
      {enrichedCounsellors.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title={
            counsellors.length === 0
              ? 'No employees added yet.'
              : 'No employees match your filter'
          }
          description={
            counsellors.length === 0
              ? 'Add your first employee to assign leads and manage client cases.'
              : 'Clear the search filter or add a new employee.'
          }
          actionLabel="Add Employee"
          onAction={() => {
            setEditingCounsellor(null);
            setFormOpen(true);
          }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {enrichedCounsellors.map((c) => (
            <Card
              key={c.id}
              className="flex flex-col justify-between transition-all hover:border-slate-300 hover:shadow-md dark:hover:border-slate-700"
            >
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B1220] text-sm font-semibold text-white ring-2 ring-slate-100 dark:bg-blue-600 dark:ring-slate-800">
                      {c.avatarInitials}
                    </div>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setViewingCounsellor(c)}
                        className="truncate text-base font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400 text-left cursor-pointer block"
                      >
                        {c.name}
                      </button>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {c.specialization}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>

                <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <p className="flex items-center gap-2 truncate">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{c.email}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{c.phone}</span>
                  </p>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <span className="flex items-center gap-1.5 truncate text-[11px]">
                      <KeyRound className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="truncate">
                        {c.account ? c.account.loginEmail : 'No login account linked'}
                      </span>
                    </span>
                    <span
                      className={
                        c.status !== 'Inactive' && c.account?.enabled
                          ? 'shrink-0 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400'
                          : 'shrink-0 text-[10px] font-semibold text-slate-500 dark:text-slate-400'
                      }
                    >
                      {c.account
                        ? c.status !== 'Inactive' && c.account.enabled
                          ? 'Login Active'
                          : 'Access Off'
                        : 'Unlinked'}
                    </span>
                  </div>
                  {hasLeadManageAllPermission(c.permissions) && (
                    <div className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/80 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300">
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      Manage All Leads &amp; Assign Employees
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-100 bg-slate-50/80 p-3 text-center dark:border-slate-800 dark:bg-slate-800/50">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Leads</p>
                    <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {c.leadCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Clients</p>
                    <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {c.customerCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Conversion</p>
                    <p className="text-base font-bold text-blue-600 dark:text-blue-400">
                      {c.conversionRate}%
                    </p>
                  </div>
                </div>

                {/* Conversion Performance Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Conversion Progress</span>
                    <span>
                      {c.customerCount} / {c.targetConversions} target
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((c.customerCount / Math.max(1, c.targetConversions)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setAssigningCounsellor(c)}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Assign Lead
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setReassigningCounsellor(c)}
                    title="Reassign Leads & Clients"
                    aria-label={`Reassign caseload for ${c.name}`}
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Reassign
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`View profile for ${c.name}`}
                    onClick={() => setViewingCounsellor(c)}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${c.name}`}
                    onClick={() => {
                      setEditingCounsellor(c);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={
                      c.status === 'Inactive' ? `Reactivate ${c.name}` : `Deactivate ${c.name}`
                    }
                    title={
                      c.status === 'Inactive'
                        ? 'Reactivate Employee Access'
                        : 'Deactivate Employee Access'
                    }
                    className={
                      c.status === 'Inactive'
                        ? 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60'
                        : 'text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/60'
                    }
                    onClick={() => setTogglingAccessCounsellor(c)}
                  >
                    {c.status === 'Inactive' ? (
                      <ShieldCheck className="h-4 w-4" />
                    ) : (
                      <ShieldOff className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${c.name}`}
                    className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                    onClick={() => setDeletingCounsellor(c)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CounsellorFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        counsellor={editingCounsellor}
        onSaved={(message) => setNotice(message)}
      />

      <CounsellorProfileDialog
        counsellor={viewingCounsellor}
        open={Boolean(viewingCounsellor)}
        onOpenChange={(open) => {
          if (!open) setViewingCounsellor(null);
        }}
        onEdit={(c) => {
          setEditingCounsellor(c);
          setFormOpen(true);
        }}
        onAssignLead={(c) => setAssigningCounsellor(c)}
        onReassignCaseload={(c) => setReassigningCounsellor(c)}
      />

      <AssignLeadDialog
        counsellor={assigningCounsellor}
        open={Boolean(assigningCounsellor)}
        onOpenChange={(open) => {
          if (!open) setAssigningCounsellor(null);
        }}
        onAssigned={(message) => setNotice(message)}
      />

      <ReassignCaseloadDialog
        sourceCounsellor={reassigningCounsellor}
        open={Boolean(reassigningCounsellor)}
        onOpenChange={(open) => {
          if (!open) setReassigningCounsellor(null);
        }}
        onReassigned={(message) => setNotice(message)}
      />

      <ConfirmDialog
        open={Boolean(togglingAccessCounsellor)}
        onOpenChange={(open) => {
          if (!open) setTogglingAccessCounsellor(null);
        }}
        title={
          togglingAccessCounsellor?.status === 'Inactive'
            ? 'Reactivate Employee Access'
            : 'Deactivate Employee Access'
        }
        description={
          togglingAccessCounsellor
            ? togglingAccessCounsellor.status === 'Inactive'
              ? `Restore Active status and CRM portal login access for "${togglingAccessCounsellor.name}"?`
              : `Deactivate "${togglingAccessCounsellor.name}"? Their login account will be blocked immediately while preserving historical leads, clients, and assignment history.`
            : ''
        }
        confirmLabel={
          togglingAccessCounsellor?.status === 'Inactive'
            ? 'Reactivate Access'
            : 'Deactivate Access'
        }
        onConfirm={async () => {
          if (!togglingAccessCounsellor) return;
          try {
            if (togglingAccessCounsellor.status === 'Inactive') {
              await reactivateCounsellorAccess(togglingAccessCounsellor.id);
              setNotice(`Reactivated access for "${togglingAccessCounsellor.name}".`);
            } else {
              await deactivateCounsellorAccess(togglingAccessCounsellor.id);
              setNotice(
                `Deactivated access for "${togglingAccessCounsellor.name}". You can reassign their caseload anytime.`
              );
            }
          } catch (err) {
            setNotice(err instanceof Error ? err.message : 'Unable to update employee access.');
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingCounsellor)}
        onOpenChange={(open) => {
          if (!open) setDeletingCounsellor(null);
        }}
        title="Delete Employee"
        description={
          deletingCounsellor
            ? `Are you sure you want to remove "${deletingCounsellor.name}"? Assigned leads and clients will become unassigned.`
            : ''
        }
        confirmLabel="Delete Employee"
        onConfirm={async () => {
          if (!deletingCounsellor) return;
          try {
            await deleteCounsellor(deletingCounsellor.id);
            setNotice(`Removed employee "${deletingCounsellor.name}".`);
          } catch (err) {
            setNotice(err instanceof Error ? err.message : 'Unable to delete employee.');
          }
        }}
      />
    </div>
  );
}
