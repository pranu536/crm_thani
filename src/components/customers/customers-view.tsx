'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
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
  UserCheck,
  Users,
} from 'lucide-react';
import type { Customer } from '@/types';
import { CUSTOMER_STATUSES } from '@/lib/constants';
import { computePortfolioSummaryCounts } from '@/lib/followup-analytics';
import { getInitials } from '@/lib/utils';
import { formatPhoneForDisplay, matchesPhoneSearch } from '@/lib/phone';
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
import { Pagination } from '@/components/shared/pagination';
import { NoticeBanner } from '@/components/shared/notice-banner';
import { CustomerFormDialog } from '@/components/customers/customer-form-dialog';
import { CustomerProfileDialog } from '@/components/customers/customer-profile-dialog';
import { CountrySelect } from '@/components/shared/country-select';

const PAGE_SIZE = 6;

export function CustomersView() {
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { customers, counsellors, leads, /* quotations, */ permissions, getCounsellorName } =
    useCRM();

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [destinationFilter, setDestinationFilter] = useState<string>('ALL');
  const [counsellorFilter, setCounsellorFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      const t = window.setTimeout(() => {
        setViewMode('cards');
        setSearch('');
        setStatusFilter('ALL');
        setDestinationFilter('ALL');
        setCounsellorFilter('ALL');
        setPage(1);
        setNotice(null);
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [pathname]);

  const clientIdParam = searchParams.get('clientId');
  const effectiveViewingCustomer =
    viewingCustomer ?? (clientIdParam ? customers.find((c) => c.id === clientIdParam) ?? null : null);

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
          matchesPhoneSearch(c.phone, q) ||
          (c.nationality ?? '').toLowerCase().includes(q) ||
          (c.currentCity ?? '').toLowerCase().includes(q) ||
          c.interestedDestination.toLowerCase().includes(q) ||
          c.visaCategory.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.customerCode.toLowerCase().localeCompare(b.customerCode.toLowerCase()));
  }, [
    customers,
    search,
    statusFilter,
    destinationFilter,
    counsellorFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedCustomers = filteredCustomers.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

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
  const portfolioCounts = useMemo(
    () => computePortfolioSummaryCounts(leads, customers, counsellors),
    [leads, customers, counsellors]
  );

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
          subtitle={`${portfolioCounts.assignedClientsTotal} assigned · ${portfolioCounts.unassignedClients} unassigned`}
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
                              <span className="truncate">{formatPhoneForDisplay(customer.phone)}</span>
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
                    <TableHead className="px-3 py-2">Client ID</TableHead>
                    <TableHead className="px-3 py-2">Client</TableHead>
                    <TableHead className="px-3 py-2">Contact</TableHead>
                    <TableHead className="px-3 py-2">Destination &amp; Visa</TableHead>
                    <TableHead className="px-3 py-2">Passport</TableHead>
                    <TableHead className="px-3 py-2">Employee</TableHead>
                    <TableHead className="px-3 py-2">Status</TableHead>
                    <TableHead className="px-3 py-2 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedCustomers.map((customer) => {
                    return (
                      <TableRow key={customer.id}>
                        <TableCell className="px-3 py-2 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {customer.customerCode}
                        </TableCell>
                        <TableCell className="px-3 py-2 max-w-[180px]">
                          <button
                            type="button"
                            onClick={() => setViewingCustomer(customer)}
                            className="block w-full truncate font-medium text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400 text-left cursor-pointer"
                          >
                            {customer.fullName}
                          </button>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {customer.currentCity || customer.nationality || '—'}
                          </p>
                        </TableCell>
                        <TableCell className="px-3 py-2 max-w-[190px]">
                          <p className="truncate text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {formatPhoneForDisplay(customer.phone)}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {customer.email || '—'}
                          </p>
                        </TableCell>
                        <TableCell className="px-3 py-2 max-w-[175px]">
                          <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                            {customer.interestedDestination}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {customer.visaCategory}
                          </p>
                        </TableCell>
                        <TableCell className="px-3 py-2 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {customer.passportNumber || '—'}
                        </TableCell>
                        <TableCell className="px-3 py-2 max-w-[130px] truncate text-xs text-slate-700 dark:text-slate-300">
                          {getCounsellorName(customer.assignedCounsellorId)}
                        </TableCell>
                        <TableCell className="px-3 py-2 whitespace-nowrap">
                          <StatusBadge status={customer.status} />
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              aria-label={`View ${customer.fullName}`}
                              onClick={() => setViewingCustomer(customer)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {permissions.canEdit('clients') && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                aria-label={`Edit ${customer.fullName}`}
                                onClick={() => {
                                  setEditingCustomer(customer);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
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
        onOpenExistingCustomer={(existing) => setViewingCustomer(existing)}
      />

      <CustomerProfileDialog
        customer={effectiveViewingCustomer}
        open={Boolean(effectiveViewingCustomer)}
        onOpenChange={(open) => {
          if (!open) {
            setViewingCustomer(null);
            if (clientIdParam) router.replace('/clients', { scroll: false });
          }
        }}
        onEdit={(customer) => {
          setEditingCustomer(customer);
          setFormOpen(true);
        }}
      />
    </div>
  );
}
