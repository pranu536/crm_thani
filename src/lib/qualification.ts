export const QUALIFICATION_LEVELS = [
  'High School / 12th',
  'Diploma',
  "Bachelor's",
  "Master's",
  'Ph.D.',
] as const;

export const CUSTOM_QUALIFICATION_VALUE = '__CUSTOM__' as const;
export const NONE_QUALIFICATION_VALUE = '__NONE__' as const;
export const CUSTOM_QUALIFICATION_REQUIRED_MESSAGE =
  'Please enter the custom highest qualification.';

const QUALIFICATION_LIST = QUALIFICATION_LEVELS as readonly string[];

export function isStandardQualification(value?: string | null): boolean {
  const trimmed = value?.trim() ?? '';
  return trimmed !== '' && QUALIFICATION_LIST.includes(trimmed);
}

export function shouldStartInCustomQualificationMode(savedValue?: string | null): boolean {
  const trimmed = savedValue?.trim() ?? '';
  return Boolean(trimmed && !isStandardQualification(trimmed));
}

export function resolveQualificationSelectValue(
  value: string | undefined | null,
  customMode: boolean
): string {
  if (customMode) return CUSTOM_QUALIFICATION_VALUE;
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return '';
  return QUALIFICATION_LIST.includes(trimmed) ? trimmed : CUSTOM_QUALIFICATION_VALUE;
}

export function validateAndNormalizeQualification(
  value: string | undefined | null,
  customMode: boolean
): { value?: string; error?: string } {
  const trimmed = value?.trim() ?? '';
  if (customMode && !trimmed) {
    return { error: CUSTOM_QUALIFICATION_REQUIRED_MESSAGE };
  }
  return { value: trimmed || undefined };
}
