'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { APP_BRAND } from '@/lib/constants';
import { useCRM } from '@/context/crm-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { FormField } from '@/components/shared/form-field';

export function LoginView() {
  const router = useRouter();
  const pathname = usePathname();
  const { session, authNotice, clearAuthNotice, signInWithPassword } = useCRM();

  const [checkingSetup, setCheckingSetup] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadStatus() {
      try {
        const res = await fetch('/api/auth/setup-status', { cache: 'no-store' });
        const json = await res.json();
        if (active && typeof json.hasAdmin === 'boolean') {
          setHasAdmin(json.hasAdmin);
        }
      } catch {
        // Default to standard sign-in view if status check fails
      } finally {
        if (active) setCheckingSetup(false);
      }
    }
    loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthNotice();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await signInWithPassword(cleanEmail, password);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Unable to sign in.');
        return;
      }
      if (pathname === '/login') {
        router.replace('/');
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleInitialAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthNotice();
    setErrorMsg(null);
    setInfoMsg(null);

    if (setupName.trim().length < 2) {
      setErrorMsg('Admin full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(setupEmail.trim())) {
      setErrorMsg('Enter a valid Admin email address.');
      return;
    }
    if (setupPassword.length < 8) {
      setErrorMsg('Admin password must be at least 8 characters.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: setupName.trim(),
          email: setupEmail.trim().toLowerCase(),
          password: setupPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Failed to configure initial Admin account.');
        return;
      }

      if (json.requiresEmailConfirm) {
        setHasAdmin(true);
        setInfoMsg(
          json.message ||
            'Check your email to confirm your Admin account, then sign in below.'
        );
        setEmail(setupEmail.trim().toLowerCase());
        return;
      }

      const signInRes = await signInWithPassword(setupEmail.trim(), setupPassword);
      if (!signInRes.ok) {
        setHasAdmin(true);
        setInfoMsg('Initial Admin created. Please sign in with your credentials.');
        setEmail(setupEmail.trim().toLowerCase());
        return;
      }

      if (pathname === '/login') {
        router.replace('/');
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center bg-[#F5F7FA] px-4 py-8 text-[#102A43] dark:bg-[#07121E] dark:text-slate-100">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center justify-center">
          <div className="flex items-center justify-center rounded-xl border border-[#D9E2EC] bg-white px-5 py-3 shadow-sm dark:border-[#1A3E61]">
            <Image
              src="/images/thani-logo.jpg"
              alt={APP_BRAND.name}
              width={1280}
              height={573}
              className="h-[54px] w-[132px] sm:h-[64px] sm:w-[155px] object-contain"
              priority
            />
          </div>
        </div>

        {(authNotice || errorMsg) && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMsg ?? authNotice}</span>
          </div>
        )}

        {infoMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{infoMsg}</span>
          </div>
        )}

        {session.authenticated && pathname === '/login' && (
          <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200">
            <span>
              Signed in as <strong>{session.name}</strong> ({session.role}).
            </span>
            <Button size="sm" variant="outline" onClick={() => router.push('/')}>
              Return to CRM
            </Button>
          </div>
        )}

        <Card className="shadow-lg">
          {checkingSetup ? (
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Checking session...
              </p>
            </CardContent>
          ) : !hasAdmin ? (
            <>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                  <ShieldCheck className="h-5 w-5" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    First-Time Workspace Setup
                  </span>
                </div>
                <CardTitle className="text-lg">Create Initial Admin Account</CardTitle>
                <CardDescription>
                  No administrator account exists yet. Create the primary Admin login to manage
                  employee accounts and consultancy operations.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleInitialAdminSetup} className="space-y-4">
                  <FormField label="Admin Full Name" htmlFor="setup-adm-name" required>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="setup-adm-name"
                        value={setupName}
                        onChange={(e) => setSetupName(e.target.value)}
                        placeholder="Workspace Administrator"
                        className="pl-9"
                      />
                    </div>
                  </FormField>

                  <FormField label="Admin Email" htmlFor="setup-adm-email" required>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="setup-adm-email"
                        type="email"
                        value={setupEmail}
                        onChange={(e) => setSetupEmail(e.target.value)}
                        placeholder="admin@company.com"
                        className="pl-9"
                        autoComplete="username"
                      />
                    </div>
                  </FormField>

                  <FormField label="Password" htmlFor="setup-adm-pass" required>
                    <PasswordInput
                      id="setup-adm-pass"
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      startIcon={<Lock className="h-4 w-4" />}
                      autoComplete="new-password"
                    />
                  </FormField>

                  <FormField label="Confirm Password" htmlFor="setup-adm-confirm" required>
                    <PasswordInput
                      id="setup-adm-confirm"
                      value={setupConfirmPassword}
                      onChange={(e) => setSetupConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      startIcon={<Lock className="h-4 w-4" />}
                      autoComplete="new-password"
                    />
                  </FormField>

                  <Button type="submit" className="w-full" disabled={submitting}>
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    {submitting ? 'Creating Admin...' : 'Complete Initial Admin Setup'}
                  </Button>
                </form>
              </CardContent>
            </>
          ) : (
            <>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Sign In</CardTitle>
                <CardDescription>
                  Sign in with your Admin or Employee credentials.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSignIn} className="space-y-4">
                  <FormField label="Email Address" htmlFor="login-email" required>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="login-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="pl-9"
                        autoComplete="username"
                      />
                    </div>
                  </FormField>

                  <FormField label="Password" htmlFor="login-password" required>
                    <PasswordInput
                      id="login-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      startIcon={<Lock className="h-4 w-4" />}
                      autoComplete="current-password"
                    />
                  </FormField>

                  <Button type="submit" className="w-full" disabled={submitting}>
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LogIn className="h-4 w-4" />
                    )}
                    {submitting ? 'Signing In...' : 'Sign In'}
                  </Button>

                  <p className="text-[11px] text-[#486581] dark:text-slate-400 leading-relaxed">
                    Employee accounts are created and managed by the workspace Administrator.
                  </p>
                </form>
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
