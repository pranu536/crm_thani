'use client';

import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  List,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { Appointment } from '@/types';
import { APPOINTMENT_STATUSES, APPOINTMENT_TYPES } from '@/lib/constants';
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
import { NoticeBanner } from '@/components/shared/notice-banner';
import { AppointmentFormDialog } from '@/components/appointments/appointment-form-dialog';
import { AppointmentCalendar } from '@/components/appointments/appointment-calendar';
import { formatDate } from '@/lib/utils';

export function AppointmentsView() {
  const { appointments, counsellors, permissions, cancelAppointment, deleteAppointment } =
    useCRM();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [counsellorFilter, setCounsellorFilter] = useState<string>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [cancellingAppointment, setCancellingAppointment] = useState<Appointment | null>(null);
  const [deletingAppointment, setDeletingAppointment] = useState<Appointment | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredAppointments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments
      .filter((apt) => {
        if (statusFilter !== 'ALL' && apt.status !== statusFilter) return false;
        if (typeFilter !== 'ALL' && apt.type !== typeFilter) return false;
        if (counsellorFilter !== 'ALL' && apt.counsellorId !== counsellorFilter) return false;
        if (!q) return true;
        return (
          apt.customerName.toLowerCase().includes(q) ||
          apt.counsellorName.toLowerCase().includes(q) ||
          apt.locationOrLink.toLowerCase().includes(q) ||
          apt.type.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [appointments, search, statusFilter, typeFilter, counsellorFilter]);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setTypeFilter('ALL');
    setCounsellorFilter('ALL');
  };

  const hasActiveFilters =
    search !== '' ||
    statusFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    counsellorFilter !== 'ALL';

  const scheduledCount = appointments.filter((a) => a.status === 'Scheduled').length;
  const rescheduledCount = appointments.filter((a) => a.status === 'Rescheduled').length;
  const completedCount = appointments.filter((a) => a.status === 'Completed').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Appointments"
        description="Schedule, reschedule, and review client consultations in list or calendar view."
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <Button
                type="button"
                size="sm"
                variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setViewMode('list')}
              >
                <List className="h-3.5 w-3.5" />
                List
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === 'calendar' ? 'secondary' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setViewMode('calendar')}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Calendar
              </Button>
            </div>
            {permissions.canCreate('appointments') && (
              <Button
                onClick={() => {
                  setEditingAppointment(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Schedule Appointment
              </Button>
            )}
          </div>
        }
      />

      <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          title="Total Appointments"
          value={appointments.length}
          subtitle="All scheduled sessions"
          icon={CalendarDays}
          tone="slate"
        />
        <StatCard
          title="Scheduled"
          value={scheduledCount}
          subtitle="Upcoming consultations"
          icon={CalendarClock}
          tone="blue"
        />
        <StatCard
          title="Rescheduled"
          value={rescheduledCount}
          subtitle="Updated time slots"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Completed"
          value={completedCount}
          subtitle="Concluded sessions"
          icon={CheckCircle2}
          tone="emerald"
        />
      </div>

      {/* Filters & Content */}
      <Card>
        <CardContent className="p-0">
          <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search client, employee, room..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  {APPOINTMENT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[185px]">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Types</SelectItem>
                  {APPOINTMENT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {permissions.canReassignRecords && (
                <Select value={counsellorFilter} onValueChange={setCounsellorFilter}>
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

          {viewMode === 'calendar' ? (
            <div>
              {filteredAppointments.length === 0 && (
                <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  No appointments scheduled yet.
                </div>
              )}
              <AppointmentCalendar
                appointments={filteredAppointments}
                onSelectAppointment={(apt) => {
                  setEditingAppointment(apt);
                  setFormOpen(true);
                }}
              />
            </div>
          ) : filteredAppointments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={CalendarDays}
                title={
                  appointments.length === 0
                    ? 'No appointments scheduled yet.'
                    : 'No matching appointments'
                }
                description={
                  appointments.length === 0
                    ? 'Schedule an appointment for an existing client and employee.'
                    : 'Clear your filters to view scheduled appointments.'
                }
                actionLabel={
                  appointments.length > 0 && hasActiveFilters
                    ? 'Clear Filters'
                    : permissions.canCreate('appointments')
                      ? 'Schedule Appointment'
                      : undefined
                }
                onAction={
                  appointments.length > 0 && hasActiveFilters
                    ? clearFilters
                    : permissions.canCreate('appointments')
                      ? () => {
                          setEditingAppointment(null);
                          setFormOpen(true);
                        }
                      : undefined
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead>Date &amp; Time</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Location / Link</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAppointments.map((apt) => (
                  <TableRow key={apt.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium text-slate-900">{apt.customerName}</p>
                        {apt.notes && (
                          <p className="text-xs text-slate-500 line-clamp-1 max-w-[220px]">
                            {apt.notes}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <p className="font-medium text-slate-800">{formatDate(apt.date)}</p>
                      <p className="text-slate-500">{apt.time}</p>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">{apt.type}</TableCell>
                    <TableCell className="text-xs text-slate-700">{apt.counsellorName}</TableCell>
                    <TableCell className="text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                        {apt.locationOrLink}
                      </span>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={apt.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {permissions.canEdit('appointments') && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Edit appointment for ${apt.customerName}`}
                            onClick={() => {
                              setEditingAppointment(apt);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {permissions.canEdit('appointments') &&
                          apt.status !== 'Cancelled' &&
                          apt.status !== 'Completed' && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Cancel appointment for ${apt.customerName}`}
                            className="text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                            onClick={() => setCancellingAppointment(apt)}
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        )}
                        {permissions.canDelete('appointments') && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Delete appointment for ${apt.customerName}`}
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            onClick={() => setDeletingAppointment(apt)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AppointmentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        appointment={editingAppointment}
        onSaved={(message) => setNotice(message)}
      />

      <ConfirmDialog
        open={Boolean(cancellingAppointment)}
        onOpenChange={(open) => {
          if (!open) setCancellingAppointment(null);
        }}
        title="Cancel Appointment"
        description={
          cancellingAppointment
            ? `Are you sure you want to cancel the ${cancellingAppointment.type} with ${cancellingAppointment.customerName} on ${formatDate(cancellingAppointment.date)}?`
            : ''
        }
        confirmLabel="Cancel Appointment"
        onConfirm={async () => {
          if (cancellingAppointment) {
            await cancelAppointment(cancellingAppointment.id);
            setNotice(
              `Cancelled appointment for "${cancellingAppointment.customerName}".`
            );
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingAppointment)}
        onOpenChange={(open) => {
          if (!open) setDeletingAppointment(null);
        }}
        title="Delete Appointment"
        description={
          deletingAppointment
            ? `Are you sure you want to permanently remove the appointment with ${deletingAppointment.customerName}?`
            : ''
        }
        confirmLabel="Delete Appointment"
        onConfirm={async () => {
          if (deletingAppointment) {
            await deleteAppointment(deletingAppointment.id);
            setNotice(
              `Deleted appointment for "${deletingAppointment.customerName}".`
            );
          }
        }}
      />
    </div>
  );
}
