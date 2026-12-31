'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import {
  DEFAULT_PHONE_COUNTRY,
  PHONE_COUNTRY_OPTIONS,
  composePhoneValueFromInput,
  detectPhoneCountry,
  getPhoneCountryOption,
  getPhonePlaceholder,
  splitPhoneValueForInput,
  type CountryCode,
} from '@/lib/phone';
import { cn } from '@/lib/utils';

interface InternationalPhoneInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  country?: CountryCode;
  onCountryChange?: (country: CountryCode) => void;
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function InternationalPhoneInput({
  id,
  value,
  onChange,
  onBlur,
  country: controlledCountry,
  onCountryChange,
  placeholder,
  disabled = false,
  hasError = false,
  ariaLabel = 'Phone Number',
  className,
}: InternationalPhoneInputProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [placement, setPlacement] = useState<{ openUpward: boolean; maxHeight: number }>({
    openUpward: false,
    maxHeight: 240,
  });

  // Track user-chosen country & raw typed national text so partial inputs and
  // shared dial codes (+1 US/CA, +44 GB/GG) do not jump while typing.
  const [internalCountry, setInternalCountry] = useState<CountryCode>(() =>
    controlledCountry ?? detectPhoneCountry(value, DEFAULT_PHONE_COUNTRY)
  );
  const activeCountry = controlledCountry ?? internalCountry;

  const [typedDraft, setTypedDraft] = useState<{
    emittedValue: string;
    nationalText: string;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const derivedSplit = useMemo(
    () => splitPhoneValueForInput(value, activeCountry),
    [value, activeCountry]
  );

  const displayedNational =
    typedDraft && typedDraft.emittedValue === (value ?? '')
      ? typedDraft.nationalText
      : derivedSplit.nationalValue;

  const activeCountryOption = useMemo(
    () => getPhoneCountryOption(activeCountry),
    [activeCountry]
  );

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PHONE_COUNTRY_OPTIONS;
    const qNoPlus = q.replace(/^\+/, '');
    return PHONE_COUNTRY_OPTIONS.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q) ||
        opt.dialCode.toLowerCase().includes(q) ||
        opt.callingCode.includes(qNoPlus)
    );
  }, [searchQuery]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
        setSearchQuery('');
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setDropdownOpen(false);
        setSearchQuery('');
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);

  const setCountrySelection = (nextCountry: CountryCode) => {
    if (!controlledCountry) {
      setInternalCountry(nextCountry);
    }
    onCountryChange?.(nextCountry);
  };

  const toggleDropdown = () => {
    if (disabled) return;
    if (!dropdownOpen && triggerRef.current && typeof window !== 'undefined') {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;
      const available = openUpward ? spaceAbove : spaceBelow;
      setPlacement({
        openUpward,
        maxHeight: Math.max(150, Math.min(260, Math.floor(available - 52))),
      });
    }
    setDropdownOpen((prev) => !prev);
  };

  const handleSelectCountry = (nextCountry: CountryCode) => {
    setCountrySelection(nextCountry);
    setDropdownOpen(false);
    setSearchQuery('');

    const currentNational = displayedNational.trim();
    if (currentNational) {
      const nextValue = composePhoneValueFromInput(nextCountry, currentNational);
      setTypedDraft({ emittedValue: nextValue, nationalText: currentNational });
      onChange(nextValue);
    }
  };

  const handleNationalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawText = e.target.value;

    // If user pastes or types a full international "+..." number, detect its country automatically
    if (rawText.trim().startsWith('+')) {
      const split = splitPhoneValueForInput(rawText, activeCountry);
      if (split.country !== activeCountry) {
        setCountrySelection(split.country);
      }
      const nextValue = composePhoneValueFromInput(split.country, rawText);
      setTypedDraft({ emittedValue: nextValue, nationalText: split.nationalValue });
      onChange(nextValue);
      return;
    }

    const nextValue = composePhoneValueFromInput(activeCountry, rawText);
    setTypedDraft({ emittedValue: nextValue, nationalText: rawText });
    onChange(nextValue);
  };

  const effectivePlaceholder = placeholder ?? getPhonePlaceholder(activeCountry);

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <div
        className={cn(
          'flex h-9 w-full items-center rounded-lg border bg-white shadow-2xs transition-all focus-within:ring-2 dark:bg-slate-950/70',
          hasError
            ? 'border-rose-400 focus-within:border-rose-500 focus-within:ring-rose-500/15 dark:border-rose-700'
            : 'border-slate-200/90 hover:border-slate-300 focus-within:border-blue-600 focus-within:ring-blue-600/15 dark:border-slate-700 dark:hover:border-slate-600',
          disabled && 'cursor-not-allowed opacity-50'
        )}
      >
        <button
          ref={triggerRef}
          type="button"
          onClick={toggleDropdown}
          disabled={disabled}
          aria-expanded={dropdownOpen}
          aria-haspopup="listbox"
          aria-label={`Country calling code (${activeCountryOption.name} ${activeCountryOption.dialCode})`}
          className="flex h-full shrink-0 items-center gap-1.5 rounded-l-lg border-r border-slate-200/80 bg-slate-50/70 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100/80 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <span aria-hidden="true" className="text-sm leading-none">
            {activeCountryOption.flag}
          </span>
          <span className="tabular-nums font-semibold">{activeCountryOption.dialCode}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        </button>

        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          aria-label={ariaLabel}
          disabled={disabled}
          placeholder={effectivePlaceholder}
          value={displayedNational}
          onChange={handleNationalChange}
          onBlur={onBlur}
          className="h-full w-full min-w-0 bg-transparent px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>

      {dropdownOpen && (
        <div
          className={cn(
            'absolute left-0 z-50 w-[290px] sm:w-[320px] rounded-xl border border-slate-200/90 bg-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] dark:border-slate-700 dark:bg-slate-900',
            placement.openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          )}
        >
          <div className="border-b border-slate-100 p-2 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search country or dial code (+91, UAE)..."
                aria-label="Search country calling code"
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div
            role="listbox"
            style={{ maxHeight: `${placement.maxHeight}px` }}
            className="overflow-y-auto p-1"
          >
            {filteredCountries.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching countries found.
              </p>
            ) : (
              filteredCountries.map((opt) => {
                const isSelected = opt.code === activeCountry;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelectCountry(opt.code)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-200'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span aria-hidden="true" className="text-sm shrink-0">
                        {opt.flag}
                      </span>
                      <span className="truncate">{opt.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums font-medium">{opt.dialCode}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-blue-600" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
