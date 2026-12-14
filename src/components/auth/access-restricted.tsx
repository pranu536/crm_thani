'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface AccessRestrictedProps {
  title?: string;
  description?: string;
  redirectHref?: string | null;
  redirectLabel?: string;
}

export function AccessRestricted({
  title = 'Admin Access Required',
  description = 'Your Employee account does not have permission to view this page.',
  redirectHref = '/',
  redirectLabel = 'Return to Dashboard',
}: AccessRestrictedProps) {
  return (
    <Card className="mx-auto mt-10 max-w-lg border-dashed">
      <CardContent className="flex flex-col items-center px-6 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-400">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        <p className="mt-1.5 max-w-sm text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
        {redirectHref && (
          <Button asChild size="sm" className="mt-5">
            <Link href={redirectHref}>
              <ArrowLeft className="h-4 w-4" />
              {redirectLabel}
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
