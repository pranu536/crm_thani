'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { AlertCircle, DatabaseZap, Loader2, X } from 'lucide-react';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { LoginView } from '@/components/auth/login-view';
import { AccessRestricted } from '@/components/auth/access-restricted';
import { Button } from '@/components/ui/button';
import { useCRM } from '@/context/crm-context';
import { findModuleForPath, getModuleResetKey } from '@/lib/permissions';
import { getFirstAllowedRoute, isRouteAllowed } from '@/lib/rbac';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    session,
    permissions,
    globalModuleAvailability,
    employeePermissionsByCounsellor,
    isLoadingAuth,
    isLoadingData,
    dbError,
    clearDbError,
    hasLegacyLocalData,
    importLegacyLocalData,
    dismissLegacyLocalData,
  } = useCRM();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [migrationMsg, setMigrationMsg] = useState<string | null>(null);

  const moduleResetKey = getModuleResetKey(pathname);
  const isLoginRoute = pathname === '/login' || pathname?.startsWith('/login/');

  const activeEmployeePerms = session.counsellorId
    ? employeePermissionsByCounsellor[session.counsellorId]
    : undefined;
  const routeAllowed = isRouteAllowed(
    pathname,
    session,
    activeEmployeePerms,
    globalModuleAvailability
  );
  const currentModule = findModuleForPath(pathname);
  const fallbackRoute = getFirstAllowedRoute(permissions);

  const handleMigrateLegacy = async () => {
    setMigrating(true);
    setMigrationMsg(null);
    const res = await importLegacyLocalData();
    setMigrating(false);
    setMigrationMsg(res.ok ? res.summary ?? 'Local records imported.' : res.error ?? 'Import failed.');
  };

  if (isLoginRoute) {
    return <>{children}</>;
  }

  const authGateActive = isLoadingAuth || !session.authenticated;
  const showChildrenContent = !authGateActive && !isLoadingData && routeAllowed;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#090e1a] dark:text-slate-100 print:h-auto print:overflow-visible">
      {isLoadingAuth ? (
        <div className="fixed inset-0 z-50 flex h-dvh w-full items-center justify-center bg-[#F5F7FA] text-slate-700 dark:bg-[#07121E] dark:text-slate-200">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-7 w-7 animate-spin text-[#0258B6]" />
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Checking session...
            </p>
          </div>
        </div>
      ) : !session.authenticated ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F7FA] dark:bg-[#07121E]">
          <LoginView />
        </div>
      ) : null}

      <div
        aria-hidden={authGateActive}
        className={
          authGateActive
            ? 'pointer-events-none select-none flex h-dvh w-full overflow-hidden opacity-0'
            : 'flex h-dvh w-full overflow-hidden print:h-auto print:overflow-visible'
        }
      >
        <Sidebar
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />

        <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden print:h-auto print:overflow-visible">
          <Topbar onOpenMobileMenu={() => setMobileOpen(true)} />
          <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6 lg:px-8 print:overflow-visible">
            <div className="mx-auto max-w-[1440px] space-y-5">
              {dbError && (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>{dbError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={clearDbError}
                    aria-label="Dismiss error"
                    className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-900 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {permissions.isAdmin && hasLegacyLocalData && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200">
                  <div className="flex items-center gap-2.5">
                    <DatabaseZap className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span>
                      Saved browser records were found. Import them into your workspace or dismiss.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleMigrateLegacy}
                      disabled={migrating}
                    >
                      {migrating ? 'Importing...' : 'Import Records'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={dismissLegacyLocalData}
                      disabled={migrating}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              )}

              {migrationMsg && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <span>{migrationMsg}</span>
                  <button
                    type="button"
                    onClick={() => setMigrationMsg(null)}
                    className="rounded p-1 hover:bg-emerald-100 dark:hover:bg-emerald-900 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {isLoadingData && !authGateActive && (
                <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-[#D9E2EC] bg-white dark:border-[#1A3E61] dark:bg-[#0B1B2B]">
                  <Loader2 className="h-6 w-6 animate-spin text-[#0258B6]" />
                  <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Loading workspace...
                  </p>
                </div>
              )}

              {!isLoadingData && !authGateActive && !routeAllowed && (
                <AccessRestricted
                  title={currentModule?.adminOnly ? 'Admin Access Required' : 'Access Restricted'}
                  description={
                    currentModule?.adminOnly
                      ? 'Only Administrators can access this module.'
                      : 'Your Employee account does not currently have permission to view this module.'
                  }
                  redirectHref={fallbackRoute}
                  redirectLabel={fallbackRoute === '/' ? 'Return to Dashboard' : 'Go to Allowed Module'}
                />
              )}

              <div
                key={moduleResetKey}
                className={showChildrenContent ? undefined : 'hidden'}
                aria-hidden={!showChildrenContent}
              >
                {children}
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
