'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Eye,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Customer } from '@/types';
import { CUSTOMER_STATUSES } from '@/lib/constants';
import { getInitials } from '@/lib/utils';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Pagination } from '@/components/shared/pagination';
import { NoticeBanner } from '@/components/shared/notice-banner';
import { CustomerFormDialog } from '@/components/customers/customer-form-dialog';
import { CustomerProfileDialog } from '@/components/customers/customer-profile-dialog';
import { CountrySelect } from '@/components/shared/country-select';

type SortField = 'customerCode' | 'fullName' | 'interestedDestination' | 'status';
type SortOrder = 'asc' | 'desc';

const PAGE_SIZE = 6;

export function CustomersView() {
  const { customers, counsellors, /* quotations, */ permissions, deleteCustomer, getCounsellorName } =
    useCRM();

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [destinationFilter, setDestinationFilter] = useState<string>('ALL');
  const [counsellorFilter, setCounsellorFilter] = useState<string>('ALL');
  const [sortField, setSortField] = useState<SortField>('customerCode');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
        if (destinationFilter !== 'ALL' && c.interestedDestination !== destinationFilter) {
          return false;
        }
        if (counsellorFilter !== 'ALL' && c.assignedCounsellorId !== counsellorFilter) {
          return false;
        }
        if (!q) return true;
        return (
          c.customerCode.toLowerCase().includes(q) ||
          c.fullName.toLowerCase().includes(q) ||
          (c.email ?? '').toLowerCase().includes(q) ||
          (c.nationality ?? '').toLowerCase().includes(q) ||
          (c.currentCity ?? '').toLowerCase().includes(q) ||
          c.interestedDestination.toLowerCase().includes(q) ||
          c.visaCategory.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const valA = a[sortField].toLowerCase();
        const valB = b[sortField].toLowerCase();
        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
  }, [
    customers,
    search,
    statusFilter,
    destinationFilter,
    counsellorFilter,
    sortField,
    sortOrder,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedCustomers = filteredCustomers.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setDestinationFilter('ALL');
    setCounsellorFilter('ALL');
    setPage(1);
  };

  const hasActiveFilters =
    search !== '' ||
    statusFilter !== 'ALL' ||
    destinationFilter !== 'ALL' ||
    counsellorFilter !== 'ALL';

  const activeCount = customers.filter((c) => c.status === 'Active').length;
  const completedCount = customers.filter((c) => c.status === 'Completed').length;
  const onHoldCount = customers.filter((c) => c.status === 'On Hold').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clients"
        description="Manage registered immigration clients, masked passport details, and client profiles."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-0.5 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
              <Button
                type="button"
                size="sm"
                variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setViewMode('cards')}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Cards
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === 'table' ? 'secondary' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setViewMode('table')}
              >
                <List className="h-3.5 w-3.5" />
                Table
              </Button>
            </div>
            {permissions.canCreate('clients') && (
              <Button
                onClick={() => {
                  setEditingCustomer(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Client
              </Button>
            )}
          </div>
        }
      />

      <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          title="Total Clients"
          value={customers.length}
          subtitle="Registered client records"
          icon={Users}
          tone="slate"
        />
        <StatCard
          title="Active Clients"
          value={activeCount}
          subtitle="Currently in progress"
          icon={UserCheck}
          tone="emerald"
        />
        <StatCard
          title="On Hold"
          value={onHoldCount}
          subtitle="Awaiting client action"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Completed"
          value={completedCount}
          subtitle="Journey concluded"
          icon={CheckCircle2}
          tone="blue"
        />
      </div>

      {/* Filters & Table */}
      <Card>
        <CardContent className="p-0">
          <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search client ID, name, nationality..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  {CUSTOMER_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <CountrySelect
                value={destinationFilter}
                onChange={(v) => {
                  setDestinationFilter(v);
                  setPage(1);
                }}
                allOption={{ value: 'ALL', label: 'All Destinations' }}
                ariaLabel="Filter by destination country"
                className="w-[190px]"
              />

              {permissions.canReassignRecords && (
                <Select
                  value={counsellorFilter}
                  onValueChange={(v) => {
                    setCounsellorFilter(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[170px]">
                    <SelectValue placeholder="Employee" />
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

              {hasActiveFilters && (
                <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                  Reset
                </Button>
              )}
            </div>
          </div>

          {paginatedCustomers.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Users}
                title="No clients found."
                description={
                  customers.length === 0
                    ? 'Add your first client to get started.'
                    : 'No clients match your active filters.'
                }
                actionLabel={
                  customers.length > 0 && hasActiveFilters
                    ? 'Clear Filters'
                    : permissions.canCreate('clients')
                      ? 'Add Client'
                      : undefined
                }
                onAction={
                  customers.length > 0 && hasActiveFilters
                    ? clearFilters
                    : permissions.canCreate('clients')
                      ? () => {
                          setEditingCustomer(null);
                          setFormOpen(true);
                        }
                      : undefined
                }
              />
            </div>
          ) : (
            <>
              {viewMode === 'cards' ? (
                <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
                  {paginatedCustomers.map((customer) => {
                    // Quotations temporarily disabled
                    // const quoteCount = quotations.filter(
                    //   (q) =>
                    //     (q.subjectType === 'Customer' && q.subjectId === customer.id) ||
                    //     (customer.sourceLeadId &&
                    //       q.subjectType === 'Lead' &&
                    //       q.subjectId === customer.sourceLeadId)
                    // ).length;
                    return (
                      <div
                        key={customer.id}
                        className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                      >
                        <div className="space-y-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B1220] text-xs font-semibold text-white ring-2 ring-slate-100 dark:bg-blue-600 dark:ring-slate-800">
                                {getInitials(customer.fullName)}
                              </div>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setViewingCustomer(customer)}
                                  className="block truncate text-sm font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400 text-left cursor-pointer"
                                >
                                  {customer.fullName}
                                </button>
                                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                  {customer.customerCode}
                                </p>
                              </div>
                            </div>
                            <StatusBadge status={customer.status} />
                          </div>

                          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                            {customer.email && (
                              <p className="flex items-center gap-2 truncate">
                                <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{customer.email}</span>
                              </p>
                            )}
                            <p className="flex items-center gap-2 truncate">
                              <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{customer.phone}</span>
                            </p>
                          </div>

                          <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-2.5 space-y-1 dark:border-slate-800 dark:bg-slate-800/60">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {customer.interestedDestination}
                              </span>
                              {/* Quotations temporarily disabled
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {quoteCount} quotes
                              </span>
                              */}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                              {customer.serviceCategory ? `${customer.serviceCategory} · ` : ''}
                              {customer.visaCategory}
                            </p>
                            {customer.journeyStep && (
                              <p className="text-[11px] font-medium text-blue-700 dark:text-blue-400 truncate">
                                Step: {customer.journeyStep}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                          <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {getCounsellorName(customer.assignedCounsellorId)}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              aria-label={`View ${customer.fullName}`}
                              onClick={() => setViewingCustomer(customer)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Profile
                            </Button>
                            {permissions.canEdit('clients') && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Edit ${customer.fullName}`}
                                onClick={() => {
                                  setEditingCustomer(customer);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            )}
                            {permissions.canDelete('clients') && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Delete ${customer.fullName}`}
                                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                onClick={() => setDeletingCustomer(customer)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort('customerCode')}
                        className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                      >
                        Client ID <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort('fullName')}
                        className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                      >
                        Client <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </TableHead>
                    <TableHead>Passport</TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort('interestedDestination')}
                        className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                      >
                        Destination & Visa <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </TableHead>
                    <TableHead>Employee</TableHead>
                    {/* <TableHead>Quotes</TableHead> */}
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                      >
                        Status <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedCustomers.map((customer) => {
                    // Quotations temporarily disabled
                    // const quoteCount = quotations.filter(
                    //   (q) =>
                    //     (q.subjectType === 'Customer' && q.subjectId === customer.id) ||
                    //     (customer.sourceLeadId &&
                    //       q.subjectType === 'Lead' &&
                    //       q.subjectId === customer.sourceLeadId)
                    // ).length;
                    return (
                      <TableRow key={customer.id}>
                        <TableCell className="font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {customer.customerCode}
                        </TableCell>
                        <TableCell>
                          <div>
                            <button
                              type="button"
                              onClick={() => setViewingCustomer(customer)}
                              className="font-medium text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400 text-left cursor-pointer"
                            >
                              {customer.fullName}
                            </button>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {[customer.currentCity || customer.nationality, customer.email]
                                .filter(Boolean)
                                .join(' · ') || '—'}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-600 dark:text-slate-400">
                          {customer.passportNumber || '—'}
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {customer.interestedDestination}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {customer.visaCategory}
                            </p>
                            {customer.journeyStep && (
                              <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-0.5">
                                {customer.journeyStep}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-slate-700 dark:text-slate-300">
                          {getCounsellorName(customer.assignedCounsellorId)}
                        </TableCell>
                        {/* Quotations temporarily disabled
                        <TableCell className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {quoteCount}
                        </TableCell>
                        */}
                        <TableCell>
                          <StatusBadge status={customer.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`View ${customer.fullName}`}
                              onClick={() => setViewingCustomer(customer)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {permissions.canEdit('clients') && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Edit ${customer.fullName}`}
                                onClick={() => {
                                  setEditingCustomer(customer);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            )}
                            {permissions.canDelete('clients') && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Delete ${customer.fullName}`}
                                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                onClick={() => setDeletingCustomer(customer)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              )}

              <Pagination
                currentPage={safePage}
                totalItems={filteredCustomers.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>

      <CustomerFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        customer={editingCustomer}
        onSaved={(message) => setNotice(message)}
      />

      <CustomerProfileDialog
        customer={viewingCustomer}
        open={Boolean(viewingCustomer)}
        onOpenChange={(open) => {
          if (!open) setViewingCustomer(null);
        }}
        onEdit={(customer) => {
          setEditingCustomer(customer);
          setFormOpen(true);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingCustomer)}
        onOpenChange={(open) => {
          if (!open) setDeletingCustomer(null);
        }}
        title="Delete Client"
        description={
          deletingCustomer
            ? `Are you sure you want to delete client "${deletingCustomer.fullName}" (${deletingCustomer.customerCode})?`
            : ''
        }
        confirmLabel="Delete Client"
        onConfirm={async () => {
          if (deletingCustomer) {
            try {
              await deleteCustomer(deletingCustomer.id);
              setNotice(`Deleted client "${deletingCustomer.fullName}".`);
            } catch (err) {
              setNotice(err instanceof Error ? err.message : 'Failed to delete client.');
            }
          }
        }}
      />
    </div>
  );
}
