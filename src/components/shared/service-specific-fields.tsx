'use client';

import React, { useState } from 'react';
import { Briefcase } from 'lucide-react';
import type {
  ImmigrationServiceCategory,
  ServiceCategoryConfig,
  ServiceSpecificDetails,
} from '@/types';
import { DEFAULT_SERVICE_CATALOG } from '@/lib/constants';
import { FormField } from '@/components/shared/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface FieldSpec {
  key: keyof ServiceSpecificDetails;
  label: string;
  placeholder: string;
  type?: 'text' | 'date' | 'select';
  options?: string[];
  allowCustom?: boolean;
}

const SERVICE_FIELD_MAP: Record<string, FieldSpec[]> = {
  'Study Abroad': [
    {
      key: 'preferredUniversity',
      label: 'Target University / Institution',
      placeholder: 'e.g. University of Toronto / TU Munich',
    },
    {
      key: 'intendedCourse',
      label: 'Intended Course / Program',
      placeholder: 'e.g. MS Computer Science / MBA',
    },
    {
      key: 'intakeTerm',
      label: 'Preferred Intake',
      type: 'select',
      placeholder: 'Select intake',
      options: ['Fall (Aug / Sep)', 'Winter (Jan / Feb)', 'Spring (May / Jul)', 'Rolling / Flexible'],
    },
    {
      key: 'testScore',
      label: 'Language / Test Score',
      placeholder: 'e.g. IELTS 7.5 / GRE 318',
    },
  ],
  'Permanent Residency': [
    {
      key: 'occupation',
      label: 'Primary Occupation / ANZSCO / NOC',
      placeholder: 'e.g. Software Engineer / Nurse',
    },
    {
      key: 'languageTest',
      label: 'Language Test Status',
      type: 'select',
      placeholder: 'Select language test',
      options: ['IELTS Completed', 'PTE Completed', 'TEF / German', 'Scheduled / Preparing'],
      allowCustom: true,
    },
    {
      key: 'testScore',
      label: 'Band / Score / Points Estimate',
      placeholder: 'e.g. IELTS 8777 / CRS 482',
    },
    {
      key: 'skillAssessmentStatus',
      label: 'Skill / Credential Assessment (ECA/ACS)',
      type: 'select',
      placeholder: 'Select status',
      options: ['Not Started', 'Documents Submitted', 'Completed / Positive'],
      allowCustom: true,
    },
  ],
  'Work Permits': [
    {
      key: 'occupation',
      label: 'Target Job Title / Trade',
      placeholder: 'e.g. Cloud Architect / Welder',
    },
    {
      key: 'jobOfferStatus',
      label: 'Employer Job Offer / Sponsorship',
      type: 'select',
      placeholder: 'Select status',
      options: ['Job Offer Held', 'Sponsoring Employer Shortlisted', 'No Offer Yet'],
    },
    {
      key: 'languageTest',
      label: 'Language Proficiency',
      placeholder: 'e.g. IELTS 6.5 / German A2',
    },
  ],
  'Job Seeker Visas': [
    {
      key: 'occupation',
      label: 'Target Role / Industry',
      placeholder: 'e.g. Mechanical Engineer / IT Consultant',
    },
    {
      key: 'skillAssessmentStatus',
      label: 'Degree / Anabin / ZAB Recognition',
      type: 'select',
      placeholder: 'Select recognition status',
      options: ['University H+ Recognized', 'Statement of Comparability Pending', 'Not Checked'],
      allowCustom: true,
    },
    {
      key: 'testScore',
      label: 'Language Score (English / German)',
      placeholder: 'e.g. German A1 / IELTS B2',
    },
  ],
  'Visit Visas': [
    {
      key: 'travelPurpose',
      label: 'Travel Purpose',
      type: 'select',
      placeholder: 'Select purpose',
      options: ['Tourism / Holiday', 'Family or Friends Visit', 'Business Meetings / Conference', 'Medical Visit'],
    },
    {
      key: 'travelDate',
      label: 'Intended Departure Date',
      type: 'date',
      placeholder: 'YYYY-MM-DD',
    },
    {
      key: 'stayDuration',
      label: 'Intended Stay Duration',
      placeholder: 'e.g. 14 days / 3 weeks',
    },
  ],
  'Schengen Visas': [
    {
      key: 'travelPurpose',
      label: 'Schengen Visit Purpose',
      type: 'select',
      placeholder: 'Select purpose',
      options: ['Tourism & Multi-Country Tour', 'Family / Friends Invitation', 'Business Conference (Type C)'],
    },
    {
      key: 'travelDate',
      label: 'Intended Entry Date',
      type: 'date',
      placeholder: 'YYYY-MM-DD',
    },
    {
      key: 'stayDuration',
      label: 'Main Destination & Days',
      placeholder: 'e.g. France & Germany · 18 days',
    },
  ],
  'Investor and Business Visas': [
    {
      key: 'businessProfile',
      label: 'Business / Founder Profile',
      placeholder: 'e.g. Manufacturing Director / SaaS Founder',
    },
    {
      key: 'investmentCapital',
      label: 'Planned Capital / Investment Range',
      placeholder: 'e.g. AED 2M Property / USD 800k EB-5',
    },
  ],
  'Resume Marketing': [
    {
      key: 'targetResumeCountry',
      label: 'Target Hiring Market',
      placeholder: 'e.g. Germany / Canada / UAE',
    },
    {
      key: 'occupation',
      label: 'Current Role & Domain',
      placeholder: 'e.g. Senior DevOps Engineer',
    },
    {
      key: 'linkedinUrl',
      label: 'LinkedIn Profile / Portfolio',
      placeholder: 'https://linkedin.com/in/...',
    },
  ],
  'Coaching and Training': [
    {
      key: 'languageTest',
      label: 'Target Exam / Course',
      type: 'select',
      placeholder: 'Select test',
      options: ['IELTS', 'PTE', 'TOEFL', 'Duolingo English Test', 'GRE', 'GMAT', 'German (A1–B2)'],
      allowCustom: true,
    },
    {
      key: 'trainingMode',
      label: 'Preferred Training Mode',
      type: 'select',
      placeholder: 'Select mode',
      options: ['Online Live Classes', 'Hyderabad Classroom', 'Hybrid (Online + Classroom)'],
    },
    {
      key: 'testScore',
      label: 'Target Band / Score Goal',
      placeholder: 'e.g. IELTS 8.0 / German B1',
    },
  ],
  'Tours and Ticketing': [
    {
      key: 'travelDate',
      label: 'Preferred Travel Date',
      type: 'date',
      placeholder: 'YYYY-MM-DD',
    },
    {
      key: 'stayDuration',
      label: 'Package Duration',
      placeholder: 'e.g. 10–14 days',
    },
    {
      key: 'travellersCount',
      label: 'Travellers & Package Scope',
      placeholder: 'e.g. 2 Adults + Flights, Hotels & Visa',
    },
  ],
};

const FIELD_LABEL_MAP: Record<keyof ServiceSpecificDetails, string> = {
  preferredUniversity: 'Preferred University',
  intendedCourse: 'Course / Program',
  intakeTerm: 'Intake',
  languageTest: 'Test / Program',
  testScore: 'Score / Points Goal',
  trainingMode: 'Training Mode',
  occupation: 'Occupation / Role',
  skillAssessmentStatus: 'Credential Assessment',
  jobOfferStatus: 'Job Offer Status',
  travelPurpose: 'Travel Purpose',
  travelDate: 'Travel Date',
  stayDuration: 'Stay Duration',
  travellersCount: 'Travellers & Scope',
  businessProfile: 'Business Profile',
  investmentCapital: 'Investment Capital',
  targetResumeCountry: 'Target CV Market',
  linkedinUrl: 'LinkedIn Profile',
};

interface ServiceSpecificSectionProps {
  serviceCategory?: ImmigrationServiceCategory | string;
  serviceSubcategory?: string;
  onSubcategoryChange: (val: string) => void;
  details: ServiceSpecificDetails;
  onDetailsChange: (next: ServiceSpecificDetails) => void;
  serviceCatalog?: ServiceCategoryConfig[];
}

export function ServiceSpecificSection({
  serviceCategory,
  serviceSubcategory,
  onSubcategoryChange,
  details,
  onDetailsChange,
  serviceCatalog,
}: ServiceSpecificSectionProps) {
  const catalog = serviceCatalog?.length ? serviceCatalog : DEFAULT_SERVICE_CATALOG;
  const activeKey =
    serviceCategory === 'Language Coaching' ? 'Coaching and Training' : serviceCategory;
  const categoryCfg = catalog.find((c) => c.name === activeKey);
  const subcategories = categoryCfg?.subcategories ?? [];
  const fields = (activeKey ? SERVICE_FIELD_MAP[activeKey] : undefined) ?? [];

  const [customSubcategoryActive, setCustomSubcategoryActive] = useState(false);
  const [customFieldActive, setCustomFieldActive] = useState<Record<string, boolean>>({});

  if (subcategories.length === 0 && fields.length === 0) return null;

  const isCustomSubcategory =
    customSubcategoryActive ||
    Boolean(serviceSubcategory && !subcategories.includes(serviceSubcategory));

  const subcategorySelectValue = isCustomSubcategory
    ? '__CUSTOM__'
    : serviceSubcategory || '';

  return (
    <div className="rounded-xl border border-[#D9E2EC] bg-[#F5F7FA]/80 p-4 space-y-3 dark:border-[#1A3E61] dark:bg-[#07121E]/60">
      <div className="flex items-center gap-2">
        <Briefcase className="h-4 w-4 text-[#0258B6] dark:text-sky-400 shrink-0" />
        <h4 className="font-heading text-xs font-bold uppercase tracking-wider text-[#102A43] dark:text-slate-200">
          {activeKey ? `${activeKey} Pathway Details` : 'Service Pathway Details'}
        </h4>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {subcategories.length > 0 && (
          <FormField label="Program / Subcategory">
            <Select
              value={subcategorySelectValue}
              onValueChange={(v) => {
                if (v === '__NONE__') {
                  setCustomSubcategoryActive(false);
                  onSubcategoryChange('');
                } else if (v === '__CUSTOM__') {
                  setCustomSubcategoryActive(true);
                  if (serviceSubcategory && subcategories.includes(serviceSubcategory)) {
                    onSubcategoryChange('');
                  }
                } else {
                  setCustomSubcategoryActive(false);
                  onSubcategoryChange(v);
                }
              }}
            >
              <SelectTrigger aria-label="Program / Subcategory">
                <SelectValue placeholder="Select specific program" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE__">General / Not specified</SelectItem>
                {subcategories.map((sub) => (
                  <SelectItem key={sub} value={sub}>
                    {sub}
                  </SelectItem>
                ))}
                <SelectItem value="__CUSTOM__">Custom</SelectItem>
              </SelectContent>
            </Select>
            {isCustomSubcategory && (
              <Input
                className="mt-2"
                placeholder="Enter custom program / subcategory"
                aria-label="Custom Program / Subcategory"
                value={serviceSubcategory ?? ''}
                onChange={(e) => onSubcategoryChange(e.target.value)}
              />
            )}
          </FormField>
        )}

        {fields.map((spec) => {
          const val = details[spec.key] ?? '';
          const options = spec.options ?? [];
          const isCustomField =
            spec.allowCustom &&
            (Boolean(customFieldActive[spec.key]) ||
              Boolean(val && !options.includes(val)));

          const selectVal = isCustomField ? '__CUSTOM__' : val;

          return (
            <FormField key={spec.key} label={spec.label}>
              {spec.type === 'select' && options.length > 0 ? (
                <>
                  <Select
                    value={selectVal}
                    onValueChange={(nextVal) => {
                      if (nextVal === '__NONE__') {
                        setCustomFieldActive((prev) => ({ ...prev, [spec.key]: false }));
                        onDetailsChange({ ...details, [spec.key]: undefined });
                      } else if (nextVal === '__CUSTOM__') {
                        setCustomFieldActive((prev) => ({ ...prev, [spec.key]: true }));
                        if (val && options.includes(val)) {
                          onDetailsChange({ ...details, [spec.key]: '' });
                        }
                      } else {
                        setCustomFieldActive((prev) => ({ ...prev, [spec.key]: false }));
                        onDetailsChange({ ...details, [spec.key]: nextVal });
                      }
                    }}
                  >
                    <SelectTrigger aria-label={spec.label}>
                      <SelectValue placeholder={spec.placeholder} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">Not specified</SelectItem>
                      {options.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                      {spec.allowCustom && <SelectItem value="__CUSTOM__">Custom</SelectItem>}
                    </SelectContent>
                  </Select>
                  {isCustomField && (
                    <Input
                      className="mt-2"
                      placeholder={`Enter custom ${spec.label.toLowerCase()}`}
                      aria-label={`Custom ${spec.label}`}
                      value={val}
                      onChange={(e) =>
                        onDetailsChange({
                          ...details,
                          [spec.key]: e.target.value,
                        })
                      }
                    />
                  )}
                </>
              ) : (
                <Input
                  type={spec.type === 'date' ? 'date' : 'text'}
                  value={val}
                  placeholder={spec.placeholder}
                  onChange={(e) =>
                    onDetailsChange({
                      ...details,
                      [spec.key]: e.target.value || undefined,
                    })
                  }
                />
              )}
            </FormField>
          );
        })}
      </div>
    </div>
  );
}

interface ServiceDetailsSummaryProps {
  age?: number;
  experienceLevel?: string;
  highestQualification?: string;
  serviceCategory?: string;
  serviceSubcategory?: string;
  serviceDetails?: ServiceSpecificDetails;
}

export function ServiceDetailsSummary({
  age,
  experienceLevel,
  highestQualification,
  serviceCategory,
  serviceSubcategory,
  serviceDetails,
}: ServiceDetailsSummaryProps) {
  const detailEntries = Object.entries(serviceDetails ?? {}).filter(
    ([, val]) => Boolean(val && String(val).trim())
  ) as Array<[keyof ServiceSpecificDetails, string]>;

  const hasProfileMeta = Boolean(age || experienceLevel || highestQualification || serviceSubcategory);
  if (!hasProfileMeta && detailEntries.length === 0) return null;

  return (
    <div className="rounded-xl border border-[#D9E2EC] bg-[#F5F7FA]/75 p-4 space-y-2.5 dark:border-[#1A3E61] dark:bg-[#07121E]/55">
      <p className="font-heading text-xs font-bold uppercase tracking-wider text-[#2D6A7D] dark:text-[#D8A84E]">
        {serviceCategory ? `${serviceCategory} Assessment & Pathway Profile` : 'Eligibility & Pathway Profile'}
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
        {age !== undefined && (
          <div>
            <span className="text-slate-500 dark:text-slate-400">Age:</span>{' '}
            <span className="font-medium text-[#102A43] dark:text-slate-100">{age} yrs</span>
          </div>
        )}
        {experienceLevel && (
          <div>
            <span className="text-slate-500 dark:text-slate-400">Experience:</span>{' '}
            <span className="font-medium text-[#102A43] dark:text-slate-100">{experienceLevel}</span>
          </div>
        )}
        {highestQualification && (
          <div>
            <span className="text-slate-500 dark:text-slate-400">Qualification:</span>{' '}
            <span className="font-medium text-[#102A43] dark:text-slate-100">{highestQualification}</span>
          </div>
        )}
        {serviceSubcategory && (
          <div className="sm:col-span-2">
            <span className="text-slate-500 dark:text-slate-400">Program:</span>{' '}
            <span className="font-medium text-[#0258B6] dark:text-sky-300">{serviceSubcategory}</span>
          </div>
        )}
        {detailEntries.map(([key, value]) => (
          <div key={key}>
            <span className="text-slate-500 dark:text-slate-400">
              {FIELD_LABEL_MAP[key] ?? key}:
            </span>{' '}
            <span className="font-medium text-[#102A43] dark:text-slate-100">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
