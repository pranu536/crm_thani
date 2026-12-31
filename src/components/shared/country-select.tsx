'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { WORLD_COUNTRIES } from '@/lib/countries';
import { cn } from '@/lib/utils';

interface CountrySelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  ariaLabel?: string;
  id?: string;
  allOption?: { value: string; label: string };
  extraOptions?: string[];
  className?: string;
  disabled?: boolean;
}

export function CountrySelect({
  value,
  onChange,
  placeholder = 'Select destination country',
  searchPlaceholder = 'Search countries...',
  ariaLabel = 'Destination Country',
  id,
  allOption,
  extraOptions = [],
  className,
  disabled = false,
}: CountrySelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [placement, setPlacement] = useState<{ openUpward: boolean; maxHeight: number }>({
    openUpward: false,
    maxHeight: 240,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const countries = useMemo(() => {
    const merged = new Set<string>(WORLD_COUNTRIES);
    for (const item of extraOptions) {
      const trimmed = item?.trim();
      if (trimmed) merged.add(trimmed);
    }
    if (value && (!allOption || value !== allOption.value)) {
      merged.add(value);
    }
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [extraOptions, value, allOption]);

  const filteredCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter((country) => country.toLowerCase().includes(q));
  }, [countries, query]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        setQuery('');
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const displayLabel =
    allOption && value === allOption.value
      ? allOption.label
      : value || placeholder;

  const isPlaceholder = !value || (allOption ? false : !value);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => {
            if (prev) {
              setQuery('');
              return false;
            }
            if (containerRef.current && typeof window !== 'undefined') {
              const rect = containerRef.current.getBoundingClientRect();
              const spaceBelow = window.innerHeight - rect.bottom - 12;
              const spaceAbove = rect.top - 12;
              const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;
              const available = openUpward ? spaceAbove : spaceBelow;
              setPlacement({
                openUpward,
                maxHeight: Math.max(130, Math.min(240, Math.floor(available - 52))),
              });
            }
            return true;
          });
        }}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs transition-all hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer',
          isPlaceholder && 'text-slate-400 dark:text-slate-500'
        )}
      >
        <span className="truncate text-left">{displayLabel}</span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150',
            open && 'rotate-180'
          )}
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          className={cn(
            'absolute left-0 right-0 z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900',
            placement.openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          )}
        >
          <div className="flex items-center gap-2 border-b border-slate-100 px-2.5 py-2 dark:border-slate-800">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (allOption && !query.trim()) {
                    handleSelect(allOption.value);
                  } else if (filteredCountries.length > 0) {
                    handleSelect(filteredCountries[0]);
                  }
                }
              }}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear country search"
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div
            role="listbox"
            aria-label={ariaLabel}
            style={{ maxHeight: `${placement.maxHeight}px` }}
            className="overflow-y-auto p-1"
          >
            {allOption &&
              (!query.trim() ||
                allOption.label.toLowerCase().includes(query.trim().toLowerCase())) && (
                <button
                  type="button"
                  role="option"
                  aria-selected={value === allOption.value}
                  onClick={() => handleSelect(allOption.value)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer',
                    value === allOption.value
                      ? 'bg-blue-50 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  )}
                >
                  <span className="truncate">{allOption.label}</span>
                  {value === allOption.value && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              )}

            {filteredCountries.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No countries found matching &ldquo;{query.trim()}&rdquo;
              </p>
            ) : (
              filteredCountries.map((country) => {
                const selected = value === country;
                return (
                  <button
                    key={country}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => handleSelect(country)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer',
                      selected
                        ? 'bg-blue-50 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    )}
                  >
                    <span className="truncate">{country}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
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
