import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js';

export type { CountryCode };

export const DEFAULT_PHONE_COUNTRY: CountryCode = 'IN';

export interface PhoneCountryOption {
  code: CountryCode;
  name: string;
  dialCode: string;
  callingCode: string;
  flag: string;
}

const REGION_DISPLAY_NAMES =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

const COUNTRY_NAME_FALLBACKS: Partial<Record<CountryCode, string>> = {
  AC: 'Ascension Island',
  SH: 'Saint Helena',
  TA: 'Tristan da Cunha',
  XK: 'Kosovo',
};

const SHARED_CALLING_CODE_PRIMARY: Record<string, CountryCode> = {
  '1': 'US',
  '7': 'RU',
  '39': 'IT',
  '44': 'GB',
  '47': 'NO',
  '61': 'AU',
  '212': 'MA',
  '262': 'RE',
  '290': 'SH',
  '358': 'FI',
  '590': 'GP',
  '599': 'CW',
};

const COUNTRY_PLACEHOLDERS: Partial<Record<CountryCode, string>> = {
  IN: '98765 43210',
  US: '415 555 2671',
  CA: '416 555 0199',
  GB: '7400 123456',
  AE: '50 123 4567',
  SA: '50 123 4567',
  QA: '3312 3456',
  KW: '5001 2345',
  OM: '9212 3456',
  BH: '3600 1234',
  AU: '412 345 678',
  NZ: '21 123 4567',
  SG: '8123 4567',
  MY: '12 345 6789',
  DE: '1511 2345678',
  FR: '6 12 34 56 78',
  IE: '85 123 4567',
  PK: '301 2345678',
  BD: '1712 345678',
  LK: '71 234 5678',
  NP: '984 1234567',
};

export function isoToFlagEmoji(isoCode: string): string {
  const upper = isoCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🌐';
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65
  );
}

function resolveCountryName(code: CountryCode): string {
  try {
    const label = REGION_DISPLAY_NAMES?.of(code);
    if (label && label !== code) return label;
  } catch {
    // fallback below
  }
  return COUNTRY_NAME_FALLBACKS[code] ?? code;
}

export const PHONE_COUNTRY_OPTIONS: readonly PhoneCountryOption[] = (() => {
  const list: PhoneCountryOption[] = getCountries().map((code) => {
    const callingCode = getCountryCallingCode(code);
    return {
      code,
      name: resolveCountryName(code),
      callingCode,
      dialCode: `+${callingCode}`,
      flag: isoToFlagEmoji(code),
    };
  });

  list.sort((a, b) => {
    if (a.code === DEFAULT_PHONE_COUNTRY) return -1;
    if (b.code === DEFAULT_PHONE_COUNTRY) return 1;
    return a.name.localeCompare(b.name);
  });

  return list;
})();

const COUNTRY_OPTION_MAP = new Map<CountryCode, PhoneCountryOption>(
  PHONE_COUNTRY_OPTIONS.map((opt) => [opt.code, opt])
);

const OPTIONS_BY_LONGEST_CALLING_CODE = [...PHONE_COUNTRY_OPTIONS].sort(
  (a, b) => b.callingCode.length - a.callingCode.length
);

export function getPhoneCountryOption(country: CountryCode): PhoneCountryOption {
  return (
    COUNTRY_OPTION_MAP.get(country) ??
    COUNTRY_OPTION_MAP.get(DEFAULT_PHONE_COUNTRY) ?? {
      code: 'IN',
      name: 'India',
      callingCode: '91',
      dialCode: '+91',
      flag: isoToFlagEmoji('IN'),
    }
  );
}

export function getPhonePlaceholder(country: CountryCode): string {
  return COUNTRY_PLACEHOLDERS[country] ?? 'Enter phone number';
}

function findCountryByCallingPrefix(
  digitsWithCC: string,
  preferredCountry?: CountryCode
): CountryCode | null {
  if (preferredCountry) {
    const prefOpt = COUNTRY_OPTION_MAP.get(preferredCountry);
    if (prefOpt && digitsWithCC.startsWith(prefOpt.callingCode)) {
      return preferredCountry;
    }
  }
  for (const opt of OPTIONS_BY_LONGEST_CALLING_CODE) {
    if (digitsWithCC.startsWith(opt.callingCode)) {
      return SHARED_CALLING_CODE_PRIMARY[opt.callingCode] ?? opt.code;
    }
  }
  return null;
}

export function detectPhoneCountry(
  rawPhone: string | undefined | null,
  fallbackCountry: CountryCode = DEFAULT_PHONE_COUNTRY
): CountryCode {
  const trimmed = (rawPhone ?? '').trim();
  if (!trimmed) return fallbackCountry;

  if (trimmed.startsWith('+')) {
    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.country) {
      if (parsed.countryCallingCode) {
        const prefOpt = COUNTRY_OPTION_MAP.get(fallbackCountry);
        if (prefOpt && prefOpt.callingCode === parsed.countryCallingCode && !parsed.isValid()) {
          return fallbackCountry;
        }
      }
      return parsed.country;
    }
    const digits = trimmed.replace(/\D/g, '');
    const prefixCountry = findCountryByCallingPrefix(digits, fallbackCountry);
    return prefixCountry ?? fallbackCountry;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('00') && digits.length > 10) {
    const parsed = parsePhoneNumberFromString(`+${digits.slice(2)}`);
    if (parsed?.country) return parsed.country;
  }
  if (digits.length > 10 && !digits.startsWith('0')) {
    const parsed = parsePhoneNumberFromString(`+${digits}`);
    if (parsed?.country && parsed.isValid()) {
      return parsed.country;
    }
  }
  return fallbackCountry;
}

export function splitPhoneValueForInput(
  rawPhone: string | undefined | null,
  fallbackCountry: CountryCode = DEFAULT_PHONE_COUNTRY
): { country: CountryCode; nationalValue: string } {
  const trimmed = (rawPhone ?? '').trim();
  if (!trimmed) {
    return { country: fallbackCountry, nationalValue: '' };
  }

  if (trimmed.startsWith('+')) {
    const country = detectPhoneCountry(trimmed, fallbackCountry);
    const dialCode = getCountryCallingCode(country);
    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.countryCallingCode === dialCode && parsed.nationalNumber) {
      // Preserve trailing non-numeric characters? Prefer clean national digits if parseable
      const digitsOnly = trimmed.replace(/\D/g, '');
      if (/^\+?[\d\s().-]+$/.test(trimmed) && digitsOnly.startsWith(dialCode)) {
        const remainder = digitsOnly.slice(dialCode.length);
        return { country, nationalValue: remainder };
      }
      return { country, nationalValue: parsed.nationalNumber };
    }

    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.startsWith(dialCode)) {
      return { country, nationalValue: digitsOnly.slice(dialCode.length) };
    }
    // Preserve raw invalid characters so validation catches letters/symbols cleanly
    const escapedDial = dialCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const stripped = trimmed.replace(new RegExp(`^\\+\\s*${escapedDial}\\s*`), '');
    return { country, nationalValue: stripped === trimmed ? trimmed.slice(1).trimStart() : stripped };
  }

  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length > 10 && !digitsOnly.startsWith('0')) {
    const parsed = parsePhoneNumberFromString(`+${digitsOnly}`);
    if (parsed?.country && parsed.isValid()) {
      return { country: parsed.country, nationalValue: parsed.nationalNumber };
    }
  }

  return { country: fallbackCountry, nationalValue: trimmed };
}

export function composePhoneValueFromInput(
  country: CountryCode,
  nationalInput: string
): string {
  const trimmed = nationalInput.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('+')) {
    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.isValid()) {
      return parsed.number;
    }
    return trimmed;
  }

  if (!/^[\d\s().-]+$/.test(trimmed)) {
    // Keep non-numeric text prefixed so validation reports invalid character errors cleanly
    const dialCode = getCountryCallingCode(country);
    return `+${dialCode} ${trimmed}`;
  }

  const parsed = parsePhoneNumberFromString(trimmed, country);
  if (parsed?.isValid()) {
    return parsed.number;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  const dialCode = getCountryCallingCode(country);
  return `+${dialCode}${digits}`;
}

export const INTERNATIONAL_PHONE_VALIDATION_MESSAGE =
  'Enter a valid phone number for the selected country.';

export function validateInternationalPhone(
  phone: string | undefined | null,
  selectedCountry?: CountryCode
): string | null {
  const trimmed = (phone ?? '').trim();
  if (!trimmed) {
    return 'Phone number is required.';
  }

  if (!/^(?:\+\s*)?[\d\s().-]+$/.test(trimmed)) {
    return 'Phone number may contain only digits, spaces, hyphens, parentheses, and a leading +.';
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!digits || /^0+$/.test(digits)) {
    const countryOpt = getPhoneCountryOption(selectedCountry ?? DEFAULT_PHONE_COUNTRY);
    return `Enter a valid ${countryOpt.name} (${countryOpt.dialCode}) phone number.`;
  }

  const targetCountry =
    selectedCountry ?? detectPhoneCountry(trimmed, DEFAULT_PHONE_COUNTRY);
  const parsed = trimmed.startsWith('+')
    ? parsePhoneNumberFromString(trimmed)
    : parsePhoneNumberFromString(trimmed, targetCountry);

  const countryOpt = getPhoneCountryOption(
    parsed?.country && !selectedCountry ? parsed.country : targetCountry
  );

  if (!parsed || !parsed.isValid() || /^0+$/.test(parsed.nationalNumber)) {
    return `Enter a valid ${countryOpt.name} (${countryOpt.dialCode}) phone number.`;
  }

  return null;
}

export function isValidInternationalPhone(
  phone: string | undefined | null,
  selectedCountry?: CountryCode
): boolean {
  return validateInternationalPhone(phone, selectedCountry) === null;
}

export function isValidOptionalInternationalPhone(
  phone: string | undefined | null,
  selectedCountry?: CountryCode
): boolean {
  if (!(phone ?? '').trim()) return true;
  return isValidInternationalPhone(phone, selectedCountry);
}

export function toE164PhoneNumber(
  phone: string | undefined | null,
  fallbackCountry: CountryCode = DEFAULT_PHONE_COUNTRY
): string {
  const trimmed = (phone ?? '').trim();
  if (!trimmed) return '';

  const parsed = trimmed.startsWith('+')
    ? parsePhoneNumberFromString(trimmed)
    : parsePhoneNumberFromString(trimmed, fallbackCountry);

  if (parsed?.isValid()) {
    return parsed.number;
  }
  return trimmed;
}

/**
 * Normalizes any new E.164 or legacy stored phone number into a canonical
 * `+CC...` key for duplicate detection without conflating different countries.
 */
export function normalizeInternationalPhoneForCompare(
  phone: string | undefined | null,
  fallbackCountry: CountryCode = DEFAULT_PHONE_COUNTRY
): string {
  const trimmed = (phone ?? '').trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('+')) {
    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.isValid()) {
      return parsed.number;
    }
    const digits = trimmed.replace(/\D/g, '');
    return digits.length >= 6 ? `+${digits}` : '';
  }

  const rawDigits = trimmed.replace(/\D/g, '');
  if (rawDigits.length < 6) return '';

  if (rawDigits.startsWith('00') && rawDigits.length > 10) {
    return normalizeInternationalPhoneForCompare(`+${rawDigits.slice(2)}`, fallbackCountry);
  }

  if (rawDigits.length > 10) {
    if (rawDigits.startsWith('0') && rawDigits.length === 11) {
      const parsedFallback = parsePhoneNumberFromString(rawDigits, fallbackCountry);
      if (parsedFallback?.isValid()) {
        return parsedFallback.number;
      }
    }
    const parsedAsIntl = parsePhoneNumberFromString(`+${rawDigits}`);
    if (parsedAsIntl?.isValid()) {
      return parsedAsIntl.number;
    }
    return `+${rawDigits}`;
  }

  if (rawDigits.length === 10) {
    const parsedLocal = parsePhoneNumberFromString(rawDigits, fallbackCountry);
    if (parsedLocal?.number) {
      return parsedLocal.number;
    }
    return `+${getCountryCallingCode(fallbackCountry)}${rawDigits}`;
  }

  return rawDigits;
}

export function formatPhoneForDisplay(
  phone: string | undefined | null,
  fallbackCountry: CountryCode = DEFAULT_PHONE_COUNTRY
): string {
  const trimmed = (phone ?? '').trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('+')) {
    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.isValid()) {
      return parsed.formatInternational();
    }
    return trimmed;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10 || (digits.length === 11 && digits.startsWith('0'))) {
    const parsedLocal = parsePhoneNumberFromString(trimmed, fallbackCountry);
    if (parsedLocal?.isValid()) {
      return parsedLocal.formatInternational();
    }
  }
  if (digits.length > 10) {
    const parsedIntl = parsePhoneNumberFromString(`+${digits}`);
    if (parsedIntl?.isValid()) {
      return parsedIntl.formatInternational();
    }
  }

  return trimmed;
}

export function matchesPhoneSearch(
  storedPhone: string | undefined | null,
  query: string | undefined | null
): boolean {
  const raw = (storedPhone ?? '').trim();
  const q = (query ?? '').trim().toLowerCase();
  if (!raw || !q) return false;

  if (raw.toLowerCase().includes(q)) return true;

  const formatted = formatPhoneForDisplay(raw).toLowerCase();
  if (formatted.includes(q)) return true;

  const qDigits = q.replace(/\D/g, '');
  if (qDigits.length >= 2) {
    const storedDigits = raw.replace(/\D/g, '');
    if (storedDigits.includes(qDigits)) return true;
  }

  return false;
}
