'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { Counsellor } from '@/types';
import { useCRM } from '@/context/crm-context';
import { formatDate } from '@/lib/utils';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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

function formatEmployeeCreatedDateTime(
  joinedDate?: string,
  createdAt?: string
): {
  dateLabel: string;
  timeLabel: string;
} {
  if (createdAt && createdAt.includes('T')) {
    const parsed = new Date(createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      const dateLabel = new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(parsed);
      const timeLabel = new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
        .format(parsed)
        .toUpperCase();
      return { dateLabel, timeLabel };
    }
  }
  return {
    dateLabel: formatDate(joinedDate),
    timeLabel: '',
  };
}

export interface EnrichedEmployee extends Counsellor {
  leadCount: number;
  activeLeadCount: number;
  convertedLeadCount: number;
  customerCount: number;
  conversionRate: number;
  roleLabel: string;
}

export type EmployeeSortColumn =
  | 'name'
  | 'phone'
  | 'email'
  | 'department'
  | 'leadCount'
  | 'activeLeadCount'
  | 'convertedLeadCount'
  | 'status'
  | 'joinedDate';

interface EmployeeListTableProps {
  employees: EnrichedEmployee[];
  onView: (employee: Counsellor) => void;
  onEdit: (employee: Counsellor) => void;
  onAssignLead: (employee: Counsellor) => void;
  onReassignCaseload: (employee: Counsellor) => void;
  onToggleAccess: (employee: Counsellor) => void;
  onDelete: (employee: Counsellor) => void;
}

export function EmployeeListTable({
  employees,
  onView,
  onEdit,
  onAssignLead,
  onReassignCaseload,
  onToggleAccess,
  onDelete,
}: EmployeeListTableProps) {
  const { permissions } = useCRM();
  const [sortCol, setSortCol] = useState<EmployeeSortColumn>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const canCreateOrEditEmployee =
    permissions.canManageCounsellors || permissions.canEdit('employees');
  const canDeleteEmployee =
    permissions.canManageCounsellors || permissions.canDelete('employees');

  const handleSort = (col: EmployeeSortColumn) => {
    setPage(1);
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir(
        col === 'joinedDate' ||
          col === 'leadCount' ||
          col === 'activeLeadCount' ||
          col === 'convertedLeadCount'
          ? 'desc'
          : 'asc'
      );
    }
  };

  const sortedEmployees = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...employees].sort((a, b) => {
      let cmp = 0;
      switch (sortCol) {
        case 'phone':
          cmp = a.phone.localeCompare(b.phone);
          break;
        case 'email':
          cmp = a.email.localeCompare(b.email);
          break;
        case 'department':
          cmp = `${a.specialization} ${a.roleLabel}`.localeCompare(
            `${b.specialization} ${b.roleLabel}`
          );
          break;
        case 'leadCount':
          cmp = a.leadCount - b.leadCount;
          break;
        case 'activeLeadCount':
          cmp = a.activeLeadCount - b.activeLeadCount;
          break;
        case 'convertedLeadCount':
          cmp = a.convertedLeadCount - b.convertedLeadCount;
          break;
        case 'status':
          cmp = a.status.localeCompare(b.status);
          break;
        case 'joinedDate': {
          const aCreated = a.createdAt ?? a.joinedDate;
          const bCreated = b.createdAt ?? b.joinedDate;
          cmp = aCreated.localeCompare(bCreated);
          break;
        }
        case 'name':
        default:
          cmp = a.name.localeCompare(b.name);
          break;
      }
      if (cmp !== 0) return cmp * dir;
      return a.name.localeCompare(b.name);
    });
  }, [employees, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedEmployees.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedEmployees = sortedEmployees.slice(startIdx, startIdx + pageSize);

  const renderSortIcon = (col: EmployeeSortColumn) => {
    if (sortCol !== col) {
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-45" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="ml-1 inline h-3 w-3 text-blue-600 dark:text-blue-400" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3 text-blue-600 dark:text-blue-400" />
    );
  };

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('name')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Employee Name {renderSortIcon('name')}
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('phone')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Phone Number {renderSortIcon('phone')}
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('email')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Email Address {renderSortIcon('email')}
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('department')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Department / Role {renderSortIcon('department')}
                </button>
              </TableHead>
              <TableHead className="text-right">
                <button
                  type="button"
                  onClick={() => handleSort('leadCount')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Assigned Leads {renderSortIcon('leadCount')}
                </button>
              </TableHead>
              <TableHead className="text-right">
                <button
                  type="button"
                  onClick={() => handleSort('activeLeadCount')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Active Leads {renderSortIcon('activeLeadCount')}
                </button>
              </TableHead>
              <TableHead className="text-right">
                <button
                  type="button"
                  onClick={() => handleSort('convertedLeadCount')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Converted Leads {renderSortIcon('convertedLeadCount')}
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('status')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Employee Status {renderSortIcon('status')}
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('joinedDate')}
                  className="inline-flex items-center whitespace-nowrap font-semibold hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Created Date {renderSortIcon('joinedDate')}
                </button>
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedEmployees.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-28 text-center text-sm text-slate-500">
                  No employees match your current search and filters.
                </TableCell>
              </TableRow>
            ) : (
              pagedEmployees.map((emp) => {
                const createdFormatted = formatEmployeeCreatedDateTime(
                  emp.joinedDate,
                  emp.createdAt
                );
                return (
                <TableRow
                  key={emp.id}
                  onClick={() => onView(emp)}
                  className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <TableCell>
                    <div className="flex items-center gap-2.5 min-w-[165px]">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B1220] text-xs font-semibold text-white dark:bg-blue-600">
                        {emp.avatarInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {emp.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {emp.customerCount} clients · {emp.conversionRate}% conv.
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs font-medium text-slate-700 dark:text-slate-200">
                    {emp.phone}
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 dark:text-slate-300">
                    <div className="min-w-[160px]">
                      <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {emp.email}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {emp.account
                          ? emp.status !== 'Inactive' && emp.account.enabled
                            ? 'Portal Login Active'
                            : 'Portal Access Off'
                          : 'No login linked'}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="min-w-[140px]">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                        {emp.specialization}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {emp.roleLabel}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-semibold text-slate-900 dark:text-slate-100">
                    {emp.leadCount}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-blue-600 dark:text-blue-400">
                    {emp.activeLeadCount}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-emerald-600 dark:text-emerald-400">
                    {emp.convertedLeadCount}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <StatusBadge status={emp.status} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="space-y-0.5">
                      <p className="whitespace-nowrap text-xs font-medium text-slate-700 dark:text-slate-200">
                        {createdFormatted.dateLabel}
                      </p>
                      {createdFormatted.timeLabel && (
                        <p className="whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">
                          {createdFormatted.timeLabel}
                        </p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div
                      className="inline-flex items-center justify-end gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        title="View Employee Profile"
                        aria-label={`View profile for ${emp.name}`}
                        onClick={() => onView(emp)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {permissions.canAssignLeads && (
                        <>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Assign Lead"
                            aria-label={`Assign lead to ${emp.name}`}
                            onClick={() => onAssignLead(emp)}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Reassign Caseload"
                            aria-label={`Reassign caseload for ${emp.name}`}
                            onClick={() => onReassignCaseload(emp)}
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                      {canCreateOrEditEmployee && (
                        <>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Edit Employee"
                            aria-label={`Edit ${emp.name}`}
                            onClick={() => onEdit(emp)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className={
                              emp.status === 'Inactive'
                                ? 'h-7 w-7 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400'
                                : 'h-7 w-7 text-amber-600 hover:bg-amber-50 dark:text-amber-400'
                            }
                            title={
                              emp.status === 'Inactive'
                                ? 'Reactivate Employee Access'
                                : 'Deactivate Employee Access'
                            }
                            aria-label={
                              emp.status === 'Inactive'
                                ? `Reactivate ${emp.name}`
                                : `Deactivate ${emp.name}`
                            }
                            onClick={() => onToggleAccess(emp)}
                          >
                            {emp.status === 'Inactive' ? (
                              <ShieldCheck className="h-3.5 w-3.5" />
                            ) : (
                              <ShieldOff className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </>
                      )}
                      {canDeleteEmployee && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/60"
                          title="Delete Employee"
                          aria-label={`Delete ${emp.name}`}
                          onClick={() => onDelete(emp)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

      {/* Pagination Bar */}
      <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span>
            Showing{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {sortedEmployees.length === 0 ? 0 : startIdx + 1}
            </strong>
            {' – '}
            <strong className="text-slate-900 dark:text-slate-100">
              {Math.min(startIdx + pageSize, sortedEmployees.length)}
            </strong>{' '}
            of{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {sortedEmployees.length}
            </strong>{' '}
            employees
          </span>
          <div className="flex items-center gap-1.5">
            <span>Rows:</span>
            <Select
              value={String(pageSize)}
              onValueChange={(val) => {
                setPageSize(Number(val));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-7 w-[72px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="15">15</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="mr-1 h-3.5 w-3.5" />
            Prev
          </Button>
          <span className="px-2 font-medium">
            Page {safePage} of {totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
            <ChevronRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
