'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Building2,
  FileCheck2,
  Hash,
  Lock,
  Monitor,
  RotateCcw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  AppSettings,
  EmployeePermissionMap,
  GlobalModuleAvailability,
  ImmigrationServiceCategory,
} from '@/types';
import {
  CRM_MODULE_REGISTRY,
  PERMISSION_ACTION_LABELS,
  buildClearedEmployeePermissions,
  getModuleLabel,
  normalizeEmployeePermissions,
} from '@/lib/permissions';
import {
  DEFAULT_SERVICE_CATALOG,
  DESTINATION_COUNTRIES,
  IMMIGRATION_SERVICES,
} from '@/lib/constants';
import { defaultSettings } from '@/data/mock-analytics';
import { useCRM } from '@/context/crm-context';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/shared/form-field';
import { InternationalPhoneInput } from '@/components/shared/international-phone-input';
import {
  DEFAULT_PHONE_COUNTRY,
  toE164PhoneNumber,
  validateInternationalPhone,
  type CountryCode,
} from '@/lib/phone';
import { NoticeBanner } from '@/components/shared/notice-banner';
import { PermissionMatrixEditor } from '@/components/shared/permission-matrix-editor';
import { DocumentNumberingCard } from '@/components/settings/document-numbering-card';
import { ChecklistTemplatesCard } from '@/components/settings/checklist-templates-card';
import { cn } from '@/lib/utils';

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
}

function ToggleRow({ label, description, checked, onCheckedChange }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40',
          checked ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0'
          )}
        />
      </button>
    </div>
  );
}

export function SettingsView() {
  const {
    settings,
    updateSettings,
    resetSettings,
    session,
    permissions,
    counsellors,
    globalModuleAvailability,
    employeePermissionsByCounsellor,
    updatePermissionsConfig,
    documentNumbering,
    updateDocumentNumbering,
    currentCounsellor,
  } = useCRM();
  const [prevSettings, setPrevSettings] = useState<AppSettings>(settings);
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [companyPhoneCountry, setCompanyPhoneCountry] = useState<CountryCode>(DEFAULT_PHONE_COUNTRY);
  const [companyPhoneError, setCompanyPhoneError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [prevGlobalModules, setPrevGlobalModules] = useState<GlobalModuleAvailability>(
    globalModuleAvailability
  );
  const [globalModulesDraft, setGlobalModulesDraft] = useState<GlobalModuleAvailability>(
    globalModuleAvailability
  );
  const [prevPermsMap, setPrevPermsMap] = useState(employeePermissionsByCounsellor);
  const [empPermsDraft, setEmpPermsDraft] = useState<EmployeePermissionMap>(() =>
    buildClearedEmployeePermissions()
  );
  const [savingPermissions, setSavingPermissions] = useState(false);

  const effectiveSelectedEmployeeId = useMemo(() => {
    if (selectedEmployeeId && counsellors.some((c) => c.id === selectedEmployeeId)) {
      return selectedEmployeeId;
    }
    return counsellors[0]?.id ?? '';
  }, [selectedEmployeeId, counsellors]);

  if (prevSettings !== settings) {
    setPrevSettings(settings);
    setDraft(settings);
  }
  if (prevGlobalModules !== globalModuleAvailability) {
    setPrevGlobalModules(globalModuleAvailability);
    setGlobalModulesDraft(globalModuleAvailability);
  }
  if (prevPermsMap !== employeePermissionsByCounsellor) {
    setPrevPermsMap(employeePermissionsByCounsellor);
    if (effectiveSelectedEmployeeId) {
      setEmpPermsDraft(
        normalizeEmployeePermissions(
          employeePermissionsByCounsellor[effectiveSelectedEmployeeId],
          false
        )
      );
    }
  }

  const handleSelectEmployeeForPerms = (counsellorId: string) => {
    setSelectedEmployeeId(counsellorId);
    setEmpPermsDraft(
      normalizeEmployeePermissions(employeePermissionsByCounsellor[counsellorId], false)
    );
  };

  const handleCancelPermissions = () => {
    setGlobalModulesDraft(globalModuleAvailability);
    if (effectiveSelectedEmployeeId) {
      setEmpPermsDraft(
        normalizeEmployeePermissions(
          employeePermissionsByCounsellor[effectiveSelectedEmployeeId],
          false
        )
      );
    }
    setNotice('Discarded unsaved permission changes.');
  };

  const handleSavePermissions = async () => {
    if (!permissions.isAdmin) return;
    setSavingPermissions(true);
    try {
      await updatePermissionsConfig({
        globalModules: globalModulesDraft,
        ...(effectiveSelectedEmployeeId
          ? { counsellorId: effectiveSelectedEmployeeId, permissions: empPermsDraft }
          : {}),
      });
      setNotice('Access & permission changes saved.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save permission settings.');
    } finally {
      setSavingPermissions(false);
    }
  };

  const handleSave = async () => {
    if (!permissions.canAccessAdminSettings) return;
    const rawCompanyPhone = draft.company.phone?.trim() ?? '';
    if (rawCompanyPhone) {
      const phoneErr = validateInternationalPhone(rawCompanyPhone, companyPhoneCountry);
      if (phoneErr) {
        setCompanyPhoneError(phoneErr);
        setNotice(phoneErr);
        return;
      }
    }
    setCompanyPhoneError(undefined);
    const nextDraft: AppSettings = {
      ...draft,
      company: {
        ...draft.company,
        phone: rawCompanyPhone ? toE164PhoneNumber(rawCompanyPhone, companyPhoneCountry) : '',
      },
      appearance: settings.appearance,
    };
    try {
      await updateSettings(nextDraft);
      setNotice('Settings saved.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to save workspace settings.');
    }
  };

  const handleReset = async () => {
    if (!permissions.canAccessAdminSettings) return;
    try {
      await resetSettings();
      setDraft(defaultSettings);
      setNotice('Restored default workspace settings.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to reset settings.');
    }
  };

  const toggleDestination = (dest: string) => {
    const exists = draft.application.defaultVisaDestinations.includes(dest);
    const updated = exists
      ? draft.application.defaultVisaDestinations.filter((d) => d !== dest)
      : [...draft.application.defaultVisaDestinations, dest];
    setDraft((prev) => ({
      ...prev,
      application: {
        ...prev.application,
        defaultVisaDestinations: updated,
      },
    }));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={permissions.canAccessAdminSettings ? 'Settings' : 'My Account'}
        description={
          permissions.canAccessAdminSettings
            ? 'Configure workspace preferences, company profile, access control, and workflow defaults.'
            : 'View your active Employee account details and granted module permissions.'
        }
        actions={
          permissions.canAccessAdminSettings ? (
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" />
                Reset Defaults
              </Button>
              <Button type="button" onClick={handleSave}>
                <Save className="h-4 w-4" />
                Save Settings
              </Button>
            </div>
          ) : null
        }
      />

      <NoticeBanner message={notice} onDismiss={() => setNotice(null)} />

      <Tabs
        defaultValue={permissions.canAccessAdminSettings ? 'general' : 'account'}
        className="w-full min-w-0 space-y-4"
      >
        <div className="w-full max-w-full overflow-x-auto pb-1">
          <TabsList className="inline-flex h-10 min-w-full w-max flex-nowrap items-center justify-start gap-1 p-1">
            {permissions.canAccessAdminSettings && (
              <>
                <TabsTrigger
                  value="general"
                  className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
                >
                  <SettingsIcon className="h-3.5 w-3.5 shrink-0" />
                  General Settings
                </TabsTrigger>
                <TabsTrigger
                  value="company"
                  className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
                >
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  Company Profile
                </TabsTrigger>
                <TabsTrigger
                  value="notifications"
                  className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
                >
                  <Bell className="h-3.5 w-3.5 shrink-0" />
                  Notification Preferences
                </TabsTrigger>
                <TabsTrigger
                  value="display"
                  className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
                >
                  <Monitor className="h-3.5 w-3.5 shrink-0" />
                  Display Preferences
                </TabsTrigger>
              </>
            )}
            {permissions.canAccessAdminSettings ? (
              <>
                <TabsTrigger
                  value="application"
                  className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
                >
                  <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                  Consultancy Workflow
                </TabsTrigger>
                <TabsTrigger
                  value="numbering"
                  className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
                >
                  <Hash className="h-3.5 w-3.5 shrink-0" />
                  Document Numbering
                </TabsTrigger>
                <TabsTrigger
                  value="checklists"
                  className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
                >
                  <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                  Document Checklists
                </TabsTrigger>
                <TabsTrigger
                  value="security"
                  className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  Access &amp; Security
                </TabsTrigger>
              </>
            ) : (
              <TabsTrigger
                value="account"
                className="shrink-0 gap-1.5 px-2.5 py-1.5 text-xs sm:text-[13px] data-[state=active]:text-[#0258B6] dark:data-[state=active]:text-sky-400"
              >
                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                My Account
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        {/* 1. General Settings */}
        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle>General Settings</CardTitle>
              <CardDescription>
                Workspace identity and regional currency/date formatting preferences.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Workspace Name" htmlFor="set-ws-name">
                  <Input
                    id="set-ws-name"
                    value={draft.general.workspaceName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        general: { ...prev.general, workspaceName: e.target.value },
                      }))
                    }
                  />
                </FormField>

                <FormField label="Timezone">
                  <Select
                    value={draft.general.timezone}
                    onValueChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        general: { ...prev.general, timezone: val },
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="America/Toronto (EST)">America/Toronto (EST)</SelectItem>
                      <SelectItem value="Europe/London (GMT)">Europe/London (GMT)</SelectItem>
                      <SelectItem value="Australia/Sydney (AEDT)">Australia/Sydney (AEDT)</SelectItem>
                      <SelectItem value="UTC">UTC</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="Display Currency">
                  <Select
                    value={draft.general.currency}
                    onValueChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        general: { ...prev.general, currency: val },
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="USD">USD ($)</SelectItem>
                      <SelectItem value="CAD">CAD ($)</SelectItem>
                      <SelectItem value="GBP">GBP (£)</SelectItem>
                      <SelectItem value="AUD">AUD ($)</SelectItem>
                      <SelectItem value="EUR">EUR (€)</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="Date Format">
                  <Select
                    value={draft.general.dateFormat}
                    onValueChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        general: { ...prev.general, dateFormat: val },
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MMM DD, YYYY">MMM DD, YYYY</SelectItem>
                      <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                      <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Company Profile */}
        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle>Company Profile</CardTitle>
              <CardDescription>
                Enter your consultancy organization details for workspace metadata.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FormField label="Company Name" htmlFor="set-co-name">
                <Input
                  id="set-co-name"
                  placeholder="Enter company name"
                  value={draft.company.companyName}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      company: { ...prev.company, companyName: e.target.value },
                    }))
                  }
                />
              </FormField>

              <FormField label="Registration Number" htmlFor="set-co-reg">
                <Input
                  id="set-co-reg"
                  placeholder="Enter registration number"
                  value={draft.company.registrationNumber}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      company: { ...prev.company, registrationNumber: e.target.value },
                    }))
                  }
                />
              </FormField>

              <FormField label="Support Email" htmlFor="set-co-email">
                <Input
                  id="set-co-email"
                  type="email"
                  placeholder="Enter support email"
                  value={draft.company.supportEmail}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      company: { ...prev.company, supportEmail: e.target.value },
                    }))
                  }
                />
              </FormField>

              <FormField label="Contact Phone" htmlFor="set-co-phone" error={companyPhoneError}>
                <InternationalPhoneInput
                  id="set-co-phone"
                  value={draft.company.phone}
                  hasError={Boolean(companyPhoneError)}
                  onCountryChange={(country) => setCompanyPhoneCountry(country)}
                  onChange={(nextVal) => {
                    setCompanyPhoneError(undefined);
                    setDraft((prev) => ({
                      ...prev,
                      company: { ...prev.company, phone: nextVal },
                    }));
                  }}
                />
              </FormField>

              <FormField
                label="Office Address"
                htmlFor="set-co-addr"
                className="sm:col-span-2"
              >
                <Input
                  id="set-co-addr"
                  placeholder="Enter office address"
                  value={draft.company.address}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      company: { ...prev.company, address: e.target.value },
                    }))
                  }
                />
              </FormField>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. Notification Preferences */}
        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                Frontend preference toggles only — no external email or push integrations are
                connected.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <ToggleRow
                label="New Lead Alerts"
                description="Highlight newly captured leads in the operational alerts menu."
                checked={draft.notifications.newLeadAlert}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    notifications: { ...prev.notifications, newLeadAlert: checked },
                  }))
                }
              />
              <ToggleRow
                label="Appointment Reminders"
                description="Show reminders for upcoming scheduled and rescheduled consultations."
                checked={draft.notifications.appointmentReminders}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    notifications: { ...prev.notifications, appointmentReminders: checked },
                  }))
                }
              />
              <ToggleRow
                label="Overdue Follow-up Digest"
                description="Surface overdue client and lead follow-ups in the topbar notification badge."
                checked={draft.notifications.overdueFollowUpDigest}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    notifications: { ...prev.notifications, overdueFollowUpDigest: checked },
                  }))
                }
              />
              {/* Quotations temporarily disabled
              <ToggleRow
                label="Quotation Expiry Alerts"
                description="Highlight Sent quotations approaching their validity deadline."
                checked={draft.notifications.quotationExpiryAlerts}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    notifications: { ...prev.notifications, quotationExpiryAlerts: checked },
                  }))
                }
              />
              */}
              <ToggleRow
                label="Invoice Payment Notices"
                description="Flag newly logged client invoice payments in operational summaries."
                checked={draft.notifications.invoiceReceipts}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    notifications: { ...prev.notifications, invoiceReceipts: checked },
                  }))
                }
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Display Preferences */}
        <TabsContent value="display">
          <Card>
            <CardHeader>
              <CardTitle>Display Preferences</CardTitle>
              <CardDescription>
                Customize navigation breadcrumbs and default table display.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ToggleRow
                label="Show Topbar Breadcrumbs"
                description="Display the Thani Immigrations breadcrumb trail above the current page title."
                checked={draft.display.showBreadcrumbs}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    display: { ...prev.display, showBreadcrumbs: checked },
                  }))
                }
              />
              <ToggleRow
                label="Compact Table Rows"
                description="Prefer denser vertical spacing in CRM data tables."
                checked={draft.display.compactTables}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    display: { ...prev.display, compactTables: checked },
                  }))
                }
              />
              <FormField label="Default Table Page Size" className="max-w-xs">
                <Select
                  value={String(draft.display.defaultPageSize)}
                  onValueChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      display: { ...prev.display, defaultPageSize: Number(val) },
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="6">6 rows per page</SelectItem>
                    <SelectItem value="10">10 rows per page</SelectItem>
                    <SelectItem value="20">20 rows per page</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Consultancy Workflow & Service Process */}
        <TabsContent value="application">
          <Card>
            <CardHeader>
              <CardTitle>Consultancy Workflow & Service Journey</CardTitle>
              <CardDescription>
                Configure default immigration service categories, invoice defaults, and the 7-step client journey reference.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <ToggleRow
                label="Require Masked Passport Values"
                description="Automatically mask newly entered client passport numbers as ****XXXX."
                checked={draft.application.requirePassportMasking}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    application: { ...prev.application, requirePassportMasking: checked },
                  }))
                }
              />
              <ToggleRow
                label="Auto-Assign Employee on Intake"
                description="Pre-select an available employee when creating new leads and clients."
                checked={draft.application.autoAssignCounsellor}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    application: { ...prev.application, autoAssignCounsellor: checked },
                  }))
                }
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Default Service Category">
                  <Select
                    value={draft.application.defaultServiceCategory}
                    onValueChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        application: {
                          ...prev.application,
                          defaultServiceCategory: val as ImmigrationServiceCategory,
                        },
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {IMMIGRATION_SERVICES.map((svc) => (
                        <SelectItem key={svc} value={svc}>
                          {svc}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                {/* Quotations temporarily disabled
                <FormField label="Quotation Validity (Days)">
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={draft.application.quotationValidityDays}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        application: {
                          ...prev.application,
                          quotationValidityDays: Math.max(1, Number(e.target.value) || 14),
                        },
                      }))
                    }
                  />
                </FormField>
                */}

                <FormField label="Invoice Due Terms (Days)">
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={draft.application.invoiceDueDays}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        application: {
                          ...prev.application,
                          invoiceDueDays: Math.max(1, Number(e.target.value) || 14),
                        },
                      }))
                    }
                  />
                </FormField>
              </div>

              {/* Admin-Configurable Service Categories & Subcategories */}
              <div className="space-y-2.5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Service Categories &amp; Subcategories Catalog
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Enable or disable business service lines and edit comma-separated subcategories used in Lead and Client forms.
                  </p>
                </div>
                <div className="space-y-2">
                  {(draft.serviceCatalog ?? DEFAULT_SERVICE_CATALOG).map((cat) => (
                    <div
                      key={cat.id}
                      className="grid gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/50 sm:grid-cols-[180px_1fr_auto] sm:items-center"
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#102A43] dark:text-slate-100">
                          {cat.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {cat.description}
                        </p>
                      </div>
                      <Input
                        value={cat.subcategories.join(', ')}
                        onChange={(e) => {
                          const nextSubs = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          setDraft((prev) => ({
                            ...prev,
                            serviceCatalog: (prev.serviceCatalog ?? DEFAULT_SERVICE_CATALOG).map(
                              (item) =>
                                item.id === cat.id ? { ...item, subcategories: nextSubs } : item
                            ),
                          }));
                        }}
                        placeholder="Comma-separated subcategories..."
                        aria-label={`${cat.name} subcategories`}
                        className="bg-white dark:bg-slate-900"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant={cat.enabled ? 'secondary' : 'outline'}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            serviceCatalog: (prev.serviceCatalog ?? DEFAULT_SERVICE_CATALOG).map(
                              (item) =>
                                item.id === cat.id ? { ...item, enabled: !item.enabled } : item
                            ),
                          }))
                        }
                      >
                        {cat.enabled ? 'Enabled' : 'Disabled'}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Configurable 7-Step Service Process Reference */}
              <div className="space-y-2.5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    7-Step Immigration Service Journey (Configurable Reference)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Customize milestone titles, descriptions, or toggle steps used across client profiles.
                  </p>
                </div>
                <div className="space-y-2">
                  {draft.immigrationJourney.map((step) => (
                    <div
                      key={step.id}
                      className="grid gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/50 sm:grid-cols-[auto_1fr_1.4fr_auto] sm:items-center"
                    >
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-xs font-bold text-white">
                        {step.order}
                      </span>
                      <Input
                        value={step.title}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            immigrationJourney: prev.immigrationJourney.map((s) =>
                              s.id === step.id ? { ...s, title: e.target.value } : s
                            ),
                          }))
                        }
                        aria-label={`Journey step ${step.order} title`}
                        className="bg-white dark:bg-slate-900"
                      />
                      <Input
                        value={step.description}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            immigrationJourney: prev.immigrationJourney.map((s) =>
                              s.id === step.id ? { ...s, description: e.target.value } : s
                            ),
                          }))
                        }
                        aria-label={`Journey step ${step.order} description`}
                        className="bg-white dark:bg-slate-900"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant={step.enabled ? 'secondary' : 'outline'}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            immigrationJourney: prev.immigrationJourney.map((s) =>
                              s.id === step.id ? { ...s, enabled: !s.enabled } : s
                            ),
                          }))
                        }
                      >
                        {step.enabled ? 'Enabled' : 'Disabled'}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Featured Visa Destinations
                </p>
                <div className="flex flex-wrap gap-2">
                  {DESTINATION_COUNTRIES.map((dest) => {
                    const active = draft.application.defaultVisaDestinations.includes(dest);
                    return (
                      <button
                        key={dest}
                        type="button"
                        onClick={() => toggleDestination(dest)}
                        className={cn(
                          'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                          active
                            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        )}
                      >
                        {dest}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Admin Document Numbering */}
        {permissions.canAccessAdminSettings && (
          <TabsContent value="numbering" className="space-y-5">
            <div className="grid gap-5 xl:grid-cols-1">
              {/* Quotations temporarily disabled
              <DocumentNumberingCard
                title="Quotation Number Configuration"
                description="Customize automatic quotation numbering format and starting sequence."
                config={documentNumbering.quotation}
                onSave={async (next) => {
                  await updateDocumentNumbering(next);
                }}
                onNotice={(msg) => setNotice(msg)}
              />
              */}
              <DocumentNumberingCard
                title="Invoice Number Configuration"
                description="Customize automatic invoice numbering format and starting sequence."
                config={documentNumbering.invoice}
                onSave={async (next) => {
                  await updateDocumentNumbering(next);
                }}
                onNotice={(msg) => setNotice(msg)}
              />
            </div>
          </TabsContent>
        )}

        {/* Admin Access & Security */}
        {permissions.canAccessAdminSettings && (
          <TabsContent value="security" className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Role-Based Access &amp; Security</CardTitle>
                <CardDescription>
                  Manage module availability and individual CRM permissions for each Employee.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-800/40">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Signed-in Account</p>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {session.name} ({session.email})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Account Role</p>
                    <p className="font-medium text-blue-700 dark:text-blue-400">
                      Admin · Full Access
                    </p>
                  </div>
                </div>

                {/* Global CRM Module Controls */}
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      CRM Module Availability for Employees
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Enable or disable modules workspace-wide for Employee accounts. Admin retains full access to all modules.
                    </p>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {CRM_MODULE_REGISTRY.map((mod) => {
                      const enabled = !mod.adminOnly && globalModulesDraft[mod.key] !== false;
                      return (
                        <div
                          key={mod.key}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {mod.label}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {mod.adminOnly
                                ? 'Admin-Only'
                                : enabled
                                  ? 'Available to Employees'
                                  : 'Disabled for Employees'}
                            </p>
                          </div>
                          {mod.adminOnly ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 shrink-0">
                              <Lock className="h-3 w-3" />
                              Locked
                            </span>
                          ) : (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={enabled}
                              aria-label={`Toggle ${mod.label} module availability`}
                              onClick={() =>
                                setGlobalModulesDraft((prev) => ({
                                  ...prev,
                                  [mod.key]: !enabled,
                                }))
                              }
                              className={cn(
                                'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40',
                                enabled ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
                              )}
                            >
                              <span
                                className={cn(
                                  'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform',
                                  enabled ? 'translate-x-5' : 'translate-x-0'
                                )}
                              />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Individual Employee Permission Management */}
                <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Individual Employee Permissions
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Select an Employee to configure module and action access. Regular employees see only their assigned Leads and Clients unless &ldquo;Manage All Leads &amp; Assign Employees&rdquo; is enabled.
                      </p>
                    </div>
                    {counsellors.length > 0 && (
                      <div className="w-full sm:w-72">
                        <FormField label="Select Employee">
                          <Select
                            value={effectiveSelectedEmployeeId}
                            onValueChange={handleSelectEmployeeForPerms}
                          >
                            <SelectTrigger aria-label="Select Employee">
                              <SelectValue placeholder="Choose employee" />
                            </SelectTrigger>
                            <SelectContent>
                              {counsellors.map((emp) => {
                                const permMap = normalizeEmployeePermissions(
                                  employeePermissionsByCounsellor[emp.id],
                                  false
                                );
                                const count = CRM_MODULE_REGISTRY.filter(
                                  (m) =>
                                    !m.adminOnly &&
                                    globalModulesDraft[m.key] !== false &&
                                    permMap[m.key]?.view
                                ).length;
                                return (
                                  <SelectItem key={emp.id} value={emp.id}>
                                    {emp.name} ({count} modules)
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>
                        </FormField>
                      </div>
                    )}
                  </div>

                  {counsellors.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center dark:border-slate-800 dark:bg-slate-900/40">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                        No Employee accounts added yet
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Create an Employee first to configure individual module permissions.
                      </p>
                      <Button asChild size="sm" variant="outline" className="mt-3">
                        <Link href="/employees">Go to Employees</Link>
                      </Button>
                    </div>
                  ) : (
                    <PermissionMatrixEditor
                      value={
                        effectiveSelectedEmployeeId === selectedEmployeeId || !selectedEmployeeId
                          ? empPermsDraft.dashboard
                            ? empPermsDraft
                            : normalizeEmployeePermissions(
                                employeePermissionsByCounsellor[effectiveSelectedEmployeeId],
                                false
                              )
                          : empPermsDraft
                      }
                      onChange={setEmpPermsDraft}
                      globalAvailability={globalModulesDraft}
                      disabled={savingPermissions}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCancelPermissions}
                    disabled={savingPermissions}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={handleSavePermissions}
                    disabled={savingPermissions}
                  >
                    <Save className="h-4 w-4" />
                    {savingPermissions ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Document Checklists (Demo Config) */}
        {permissions.canAccessAdminSettings && (
          <TabsContent value="checklists">
            <ChecklistTemplatesCard onNotice={(msg) => setNotice(msg)} />
          </TabsContent>
        )}

        {/* Employee Account View */}
        {!permissions.canAccessAdminSettings && (
          <TabsContent value="account">
            <Card>
              <CardHeader>
                <CardTitle>My Account</CardTitle>
                <CardDescription>
                  Your role and module permissions are managed by your Administrator.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-800/40">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Full Name</p>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {currentCounsellor?.name ?? session.name}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Login Email</p>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {session.email || currentCounsellor?.email || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Assigned Role</p>
                    <p className="font-medium text-emerald-700 dark:text-emerald-400">
                      Employee
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Specialization</p>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {currentCounsellor?.specialization ?? '—'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Active Module Permissions
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {CRM_MODULE_REGISTRY.filter((m) => permissions.canView(m.key)).map((mod) => {
                      const actions = mod.allowedActions.filter((a) => permissions.can(mod.key, a));
                      return (
                        <div
                          key={mod.key}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/70"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-100">
                            {getModuleLabel(mod.key)}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {actions.map((a) => PERMISSION_ACTION_LABELS[a]).join(', ')}
                          </span>
                        </div>
                      );
                    })}
                    {permissions.canManageAllLeads && (
                      <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs dark:border-blue-800/70 dark:bg-blue-950/40 sm:col-span-2">
                        <span className="font-semibold text-blue-800 dark:text-blue-300">
                          Manage All Leads &amp; Assign Employees
                        </span>
                        <span className="font-medium text-blue-700 dark:text-blue-300">
                          All Leads, Follow-ups, Stages &amp; Employee Assignment
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
