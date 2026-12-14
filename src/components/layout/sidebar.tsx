'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  CalendarDays,
  FileSpreadsheet,
  LayoutDashboard,
  Receipt,
  Settings,
  UserCheck,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { APP_BRAND, NAV_ITEMS } from '@/lib/constants';
import { findModuleForPath } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useCRM } from '@/context/crm-context';

const ICON_MAP: Record<string, LucideIcon> = {
  LayoutDashboard,
  UserPlus,
  Users,
  UserCheck,
  FileSpreadsheet,
  Receipt,
  CalendarDays,
  BarChart3,
  Settings,
};

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { permissions } = useCRM();

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (permissions.isAdmin) return true;
    const mod = findModuleForPath(item.href);
    if (!mod) return true;
    return permissions.canView(mod.key);
  });

  const renderNavLinks = (isMobile = false) => (
    <nav aria-label="Primary Navigation" className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
      {visibleNavItems.map((item) => {
        const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
        const isActive =
          item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={isMobile ? onCloseMobile : undefined}
            className={cn(
              'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
              isActive
                ? 'bg-[#0284C7] text-white shadow-[0_4px_12px_-4px_rgba(2,132,199,0.55)]'
                : 'text-slate-300/90 hover:bg-white/[0.08] hover:text-white'
            )}
          >
            <Icon
              className={cn(
                'h-[18px] w-[18px] shrink-0 transition-transform duration-150',
                isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
              )}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  const renderLogoCard = (onNavigate?: () => void, className?: string) => (
    <Link
      href="/"
      onClick={onNavigate}
      aria-label={APP_BRAND.name}
      className={cn(
        'mx-auto flex items-center justify-center rounded-xl bg-white px-4 py-2.5 shadow-sm ring-1 ring-slate-200/80 transition-opacity hover:opacity-95 dark:ring-white/10',
        className
      )}
    >
      <Image
        src="/images/thani-logo.jpg"
        alt={APP_BRAND.name}
        width={1280}
        height={573}
        className="h-[54px] w-[132px] sm:h-[60px] sm:w-[144px] lg:h-[64px] lg:w-[155px] object-contain"
        priority
      />
    </Link>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex h-full w-64 flex-col bg-[#091827] dark:bg-[#060E18] text-slate-200 border-r border-[#1A3E61]/80 shrink-0 print:hidden">
        <div className="border-b border-white/[0.08] px-4 py-3.5">
          {renderLogoCard()}
        </div>
        {renderNavLinks(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-[#091827] dark:bg-[#060E18] text-slate-200 shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-3">
              {renderLogoCard(onCloseMobile, 'px-3 py-2 mx-0')}
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(true)}
          </aside>
        </div>
      )}
    </>
  );
}
