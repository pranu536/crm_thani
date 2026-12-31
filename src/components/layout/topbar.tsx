'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  ChevronRight,
  // FileSpreadsheet, // Quotations temporarily disabled
  LogOut,
  Menu,
  Moon,
  Plus,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { APP_BRAND, NAV_ITEMS } from '@/lib/constants';
import { getModuleResetKey } from '@/lib/permissions';
import { formatPhoneForDisplay, matchesPhoneSearch } from '@/lib/phone';
import {
  buildFollowUpNotifications,
  computeLeadFollowUpItems,
} from '@/lib/followup-analytics';
import { useIsClient } from '@/lib/hooks';
import { useCRM } from '@/context/crm-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface TopbarProps {
  onOpenMobileMenu: () => void;
}

export function Topbar({ onOpenMobileMenu }: TopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    leads,
    customers,
    // quotations, // Quotations temporarily disabled
    invoices,
    followUps,
    settings,
    session,
    permissions,
    theme,
    setTheme,
    currentCounsellor,
    logout,
    readNotificationIds,
    markNotificationRead,
    markAllNotificationsRead,
  } = useCRM();
  const moduleResetKey = getModuleResetKey(pathname);
  const prevModuleKeyRef = useRef(moduleResetKey);
  const [searchState, setSearchState] = useState<{ moduleKey: string; value: string }>({
    moduleKey: moduleResetKey,
    value: '',
  });
  const [searchFocused, setSearchFocused] = useState(false);
  const isClient = useIsClient();

  useEffect(() => {
    if (prevModuleKeyRef.current !== moduleResetKey) {
      prevModuleKeyRef.current = moduleResetKey;
      const t = window.setTimeout(() => {
        setSearchState({ moduleKey: moduleResetKey, value: '' });
        setSearchFocused(false);
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [moduleResetKey]);

  const searchQuery = searchState.moduleKey === moduleResetKey ? searchState.value : '';
  const setSearchQuery = (nextVal: string) => {
    setSearchState({ moduleKey: moduleResetKey, value: nextVal });
  };

  const todayLabel = useMemo(() => {
    if (!isClient) return '';
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date());
  }, [isClient]);

  const currentNav = useMemo(() => {
    if (pathname === '/') return NAV_ITEMS[0];
    return NAV_ITEMS.find((item) => item.href !== '/' && pathname.startsWith(item.href)) ?? NAV_ITEMS[0];
  }, [pathname]);

  const followUpAlerts = useMemo(() => {
    const now = isClient ? new Date() : new Date('2026-12-01T10:00:00');
    const items = computeLeadFollowUpItems(leads, followUps, () => 'Employee', now);
    const enriched = items.map((i) => ({
      ...i,
      employeeName:
        followUps.find((f) => f.leadId === i.lead.id)?.assignedCounsellorName ||
        'Assigned Employee',
    }));
    return buildFollowUpNotifications(enriched).map((alert) => ({
      ...alert,
      notifKey: `${alert.id}:${alert.scheduledDate}:${alert.scheduledTime}`,
    }));
  }, [leads, followUps, isClient]);

  const overdueClientFollowUps = useMemo(
    () =>
      followUps
        .filter((f) => f.subjectType === 'Customer' && f.status === 'Overdue')
        .map((fu) => ({
          ...fu,
          notifKey: `client-fu:${fu.id}:${fu.followUpDate}:${fu.followUpTime ?? ''}`,
        })),
    [followUps]
  );

  const readSet = useMemo(() => new Set(readNotificationIds), [readNotificationIds]);
  const allNotificationKeys = useMemo(
    () => [
      ...followUpAlerts.map((a) => a.notifKey),
      ...overdueClientFollowUps.map((f) => f.notifKey),
    ],
    [followUpAlerts, overdueClientFollowUps]
  );
  const unreadNotificationCount = useMemo(
    () => allNotificationKeys.filter((key) => !readSet.has(key)).length,
    [allNotificationKeys, readSet]
  );
  const totalNotifications = allNotificationKeys.length;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const leadHits = permissions.canView('leads')
      ? leads
          .filter(
            (l) =>
              l.fullName.toLowerCase().includes(q) ||
              matchesPhoneSearch(l.phone, q) ||
              (l.email ?? '').toLowerCase().includes(q) ||
              l.interestedDestination.toLowerCase().includes(q)
          )
          .slice(0, 3)
          .map((l) => ({
            id: l.id,
            label: l.fullName,
            meta: `Lead · ${l.interestedDestination} · ${formatPhoneForDisplay(l.phone)}`,
            status: l.stage,
            href: `/leads?leadId=${encodeURIComponent(l.id)}`,
          }))
      : [];

    const customerHits = permissions.canView('clients')
      ? customers
          .filter(
            (c) =>
              c.fullName.toLowerCase().includes(q) ||
              c.customerCode.toLowerCase().includes(q) ||
              matchesPhoneSearch(c.phone, q)
          )
          .slice(0, 2)
          .map((c) => ({
            id: c.id,
            label: c.fullName,
            meta: `Client · ${c.customerCode}`,
            status: c.status,
            href: `/clients?clientId=${encodeURIComponent(c.id)}`,
          }))
      : [];

    // Quotations temporarily disabled from global search
    // const quotationHits = permissions.canView('quotations')
    //   ? quotations
    //       .filter(
    //         (qt) =>
    //           qt.quotationNumber.toLowerCase().includes(q) ||
    //           qt.subjectName.toLowerCase().includes(q)
    //       )
    //       .slice(0, 2)
    //       .map((qt) => ({
    //         id: qt.id,
    //         label: qt.quotationNumber,
    //         meta: `Quotation · ${qt.subjectName}`,
    //         status: qt.status,
    //         href: '/quotations',
    //       }))
    //   : [];

    const invoiceHits = permissions.canView('invoices')
      ? invoices
          .filter(
            (inv) =>
              inv.invoiceNumber.toLowerCase().includes(q) ||
              inv.customerName.toLowerCase().includes(q)
          )
          .slice(0, 2)
          .map((inv) => ({
            id: inv.id,
            label: inv.invoiceNumber,
            meta: `Invoice · ${inv.customerName}`,
            status: inv.status,
            href: '/invoices',
          }))
      : [];

    return [...leadHits, ...customerHits, ...invoiceHits].slice(0, 6);
  }, [searchQuery, leads, customers, invoices, permissions]);

  return (
    <header className="shrink-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900/95 print:hidden">
      {/* Left: Mobile toggle + Breadcrumb & Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-xl border border-slate-200/80 p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          {settings.display.showBreadcrumbs && (
            <div className="hidden sm:flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              <span>{APP_BRAND.name}</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-slate-600 dark:text-slate-300">{currentNav.label}</span>
            </div>
          )}
          <p className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 sm:text-base">
            {currentNav.label}
          </p>
        </div>
      </div>

      {/* Center/Right: Global Search */}
      <div className="relative hidden md:block w-full max-w-sm min-w-0">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
          placeholder="Search leads, clients, invoices..."
          aria-label="Global search"
          className="pl-9 rounded-xl bg-slate-50/90 border-slate-200/80 hover:bg-slate-100/70 focus:bg-white dark:bg-slate-800/80 dark:border-slate-700 dark:hover:bg-slate-800 dark:focus:bg-slate-900"
        />
        {searchFocused && searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-11 z-50 max-w-full overflow-hidden rounded-xl border border-slate-200/90 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Quick Search
            </p>
            {searchResults.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400 break-words overflow-hidden">
                No matching records for &ldquo;{searchQuery}&rdquo;
              </p>
            ) : (
              <div className="space-y-1 overflow-hidden">
                {searchResults.map((result) => (
                  <button
                    key={result.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      router.push(result.href);
                      setSearchQuery('');
                      setSearchFocused(false);
                    }}
                    className="flex w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {result.label}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {result.meta}
                      </p>
                    </div>
                    <StatusBadge className="shrink-0" status={result.status} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Date, Quick Action, Notifications, Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {todayLabel && (
          <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span>{todayLabel}</span>
          </div>
        )}

        {/* Quick Action Dropdown */}
        {(permissions.canCreate('leads') ||
          permissions.canCreate('clients') ||
          // permissions.canCreate('quotations') || // Quotations temporarily disabled
          permissions.canCreate('invoices') ||
          permissions.canManageCounsellors ||
          permissions.canCreate('appointments')) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="gap-1.5">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Quick Action</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Create or Jump To</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {permissions.canCreate('leads') && (
                <DropdownMenuItem asChild>
                  <Link href="/leads">
                    <UserPlus className="h-4 w-4 text-blue-600" />
                    <span>Add New Lead</span>
                  </Link>
                </DropdownMenuItem>
              )}
              {permissions.canCreate('clients') && (
                <DropdownMenuItem asChild>
                  <Link href="/clients">
                    <Users className="h-4 w-4 text-emerald-600" />
                    <span>Register Client</span>
                  </Link>
                </DropdownMenuItem>
              )}
              {/* Quotations temporarily disabled
              {permissions.canCreate('quotations') && (
                <DropdownMenuItem asChild>
                  <Link href="/quotations">
                    <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
                    <span>Create Quotation</span>
                  </Link>
                </DropdownMenuItem>
              )}
              */}
              {permissions.canCreate('invoices') && (
                <DropdownMenuItem asChild>
                  <Link href="/invoices">
                    <Receipt className="h-4 w-4 text-sky-600" />
                    <span>Create Invoice</span>
                  </Link>
                </DropdownMenuItem>
              )}
              {permissions.canManageCounsellors && (
                <DropdownMenuItem asChild>
                  <Link href="/employees">
                    <UserCheck className="h-4 w-4 text-[#2D6A7D]" />
                    <span>Add Employee</span>
                  </Link>
                </DropdownMenuItem>
              )}
              {permissions.canCreate('appointments') && (
                <DropdownMenuItem asChild>
                  <Link href="/appointments">
                    <CalendarPlus className="h-4 w-4 text-amber-600" />
                    <span>Schedule Appointment</span>
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Theme Switcher */}
        <TooltipProvider delayDuration={200}>
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Change Theme"
                    title="Change Theme"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    {theme === 'dark' ? (
                      <Moon className="h-4 w-4 text-sky-400" />
                    ) : (
                      <Sun className="h-4 w-4 text-amber-500" />
                    )}
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="bottom">Change Theme</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuLabel className="text-xs">Theme</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => void setTheme('light')}
                aria-checked={theme === 'light'}
                className={
                  theme === 'light'
                    ? 'bg-blue-50/70 font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                    : undefined
                }
              >
                <Sun className="h-4 w-4 text-amber-500" />
                <span>Light Mode</span>
                {theme === 'light' && <Check className="ml-auto h-3.5 w-3.5" />}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => void setTheme('dark')}
                aria-checked={theme === 'dark'}
                className={
                  theme === 'dark'
                    ? 'bg-blue-50/70 font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                    : undefined
                }
              >
                <Moon className="h-4 w-4 text-sky-400" />
                <span>Dark Mode</span>
                {theme === 'dark' && <Check className="ml-auto h-3.5 w-3.5" />}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </TooltipProvider>

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white">
                  {unreadNotificationCount}
                </span>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 max-h-96 overflow-y-auto">
            <DropdownMenuLabel className="flex items-center justify-between gap-2">
              <span>
                Notifications
                {unreadNotificationCount > 0 && (
                  <span className="ml-1.5 text-[11px] font-normal text-rose-600 dark:text-rose-400">
                    ({unreadNotificationCount} unread)
                  </span>
                )}
              </span>
              {unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    void markAllNotificationsRead(allNotificationKeys);
                  }}
                  className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                >
                  Mark all read
                </button>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {totalNotifications === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                No missed follow-ups right now.
              </div>
            ) : (
              <>
                {followUpAlerts.slice(0, 6).map((alert) => {
                  const isRead = readSet.has(alert.notifKey);
                  return (
                    <DropdownMenuItem
                      key={alert.notifKey}
                      onSelect={() => {
                        void markNotificationRead(alert.notifKey);
                        router.push(`/leads?leadId=${encodeURIComponent(alert.leadId)}`);
                      }}
                      className="flex flex-col items-start gap-0.5"
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <span
                          className={
                            isRead
                              ? 'text-xs font-medium text-slate-500 dark:text-slate-400'
                              : 'text-xs font-semibold text-rose-700 dark:text-rose-400'
                          }
                        >
                          {alert.title}
                        </span>
                        {!isRead && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              void markNotificationRead(alert.notifKey);
                            }}
                            className="shrink-0 text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {alert.message}
                      </span>
                    </DropdownMenuItem>
                  );
                })}
                {overdueClientFollowUps.slice(0, 3).map((fu) => {
                  const isRead = readSet.has(fu.notifKey);
                  return (
                    <DropdownMenuItem
                      key={fu.notifKey}
                      onSelect={() => {
                        void markNotificationRead(fu.notifKey);
                        router.push(`/clients?clientId=${encodeURIComponent(fu.subjectId)}`);
                      }}
                      className="flex flex-col items-start gap-0.5"
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <span
                          className={
                            isRead
                              ? 'text-xs font-medium text-slate-500 dark:text-slate-400'
                              : 'text-xs font-semibold text-rose-700 dark:text-rose-400'
                          }
                        >
                          Overdue Client Follow-up: {fu.subjectName}
                        </span>
                        {!isRead && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              void markNotificationRead(fu.notifKey);
                            }}
                            className="shrink-0 text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {fu.notes}
                      </span>
                    </DropdownMenuItem>
                  );
                })}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Profile Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="User profile menu"
              className="flex items-center gap-2.5 rounded-xl border border-[#D9E2EC] bg-white px-2.5 py-1.5 text-left shadow-2xs transition-colors hover:border-slate-300 hover:bg-[#F5F7FA] dark:border-[#1A3E61] dark:bg-[#0B1B2B] dark:hover:bg-[#12263A] cursor-pointer"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#102A43] text-xs font-semibold text-white ring-2 ring-[#D8A84E]/30 dark:bg-[#0284C7] dark:ring-sky-500/30">
                {permissions.isEmployee ? currentCounsellor?.avatarInitials || 'EM' : 'WA'}
              </div>
              <div className="hidden sm:block leading-tight">
                <p className="text-xs font-semibold text-[#102A43] dark:text-slate-100">
                  {permissions.isEmployee
                    ? currentCounsellor?.name || session.name || 'Employee'
                    : 'Workspace Admin'}
                </p>
                <p className="text-[11px] text-[#486581] dark:text-slate-400">
                  {permissions.isEmployee ? 'Employee Account' : 'Admin · Full Access'}
                </p>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-[#102A43] dark:text-slate-100">
                  {permissions.isEmployee
                    ? currentCounsellor?.name || session.name || 'Employee'
                    : 'Workspace Admin'}
                </p>
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {permissions.isAdmin ? (
                    <ShieldCheck className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <UserCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {session.role}
                </span>
              </div>
              <p className="truncate text-[11px] font-normal text-slate-500 dark:text-slate-400">
                {session.email || settings.general.workspaceName}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {permissions.canView('dashboard') && (
              <DropdownMenuItem asChild>
                <Link href="/">Dashboard</Link>
              </DropdownMenuItem>
            )}
            {permissions.canAccessReports && (
              <DropdownMenuItem asChild>
                <Link href="/reports">Performance Reports</Link>
              </DropdownMenuItem>
            )}
            {permissions.canView('settings') && (
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <Settings className="h-4 w-4 text-slate-500" />
                  <span>
                    {permissions.canAccessAdminSettings
                      ? 'Workspace Settings'
                      : 'My Account'}
                  </span>
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={async () => {
                await logout();
                router.replace('/login');
                router.refresh();
              }}
              className="text-rose-600 focus:text-rose-700 dark:text-rose-400 dark:focus:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
