'use client';

import React from 'react';
import Link from 'next/link';
import { BarChart3, UserPlus } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { useCRM } from '@/context/crm-context';
import { OverviewStats } from '@/components/dashboard/overview-stats';
import { OverviewCharts } from '@/components/dashboard/overview-charts';
import { OverviewActivitySections } from '@/components/dashboard/overview-activity-sections';
import { FollowUpMonitoringSections } from '@/components/dashboard/followup-monitoring-sections';
import { DocumentMonitoringSections } from '@/components/documents/document-monitoring-sections';

export function DashboardOverview() {
  const { permissions, session } = useCRM();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        description={
          permissions.isCounsellor
            ? `Signed in as ${session.name} (Employee) — Prioritize Today's Follow-ups and your assigned leads.`
            : `Signed in as ${session.name} (Admin) — Monitor missed follow-ups, team performance, and CRM operations.`
        }
        actions={
          <>
            {permissions.canAccessReports && (
              <Button asChild variant="outline" size="sm">
                <Link href="/reports">
                  <BarChart3 className="h-4 w-4" />
                  View Reports
                </Link>
              </Button>
            )}
            {permissions.canView('leads') && (
              <Button asChild size="sm">
                <Link href="/leads">
                  <UserPlus className="h-4 w-4" />
                  Manage Leads
                </Link>
              </Button>
            )}
          </>
        }
      />

      <FollowUpMonitoringSections />
      <DocumentMonitoringSections compact />
      <OverviewStats />
      <OverviewCharts />
      <OverviewActivitySections />
    </div>
  );
}
