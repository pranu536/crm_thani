'use client';

import React from 'react';
import { QUALIFICATION_LEVELS } from '@/lib/constants';
import {
  CUSTOM_QUALIFICATION_VALUE,
  NONE_QUALIFICATION_VALUE,
  isStandardQualification,
  resolveQualificationSelectValue,
} from '@/lib/qualification';
import { FormField } from '@/components/shared/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export {
  CUSTOM_QUALIFICATION_REQUIRED_MESSAGE,
  CUSTOM_QUALIFICATION_VALUE,
  NONE_QUALIFICATION_VALUE,
  isStandardQualification,
  resolveQualificationSelectValue,
  shouldStartInCustomQualificationMode,
  validateAndNormalizeQualification,
} from '@/lib/qualification';

interface HighestQualificationFieldProps {
  value: string | undefined;
  onChange: (nextValue: string) => void;
  customMode: boolean;
  onCustomModeChange: (enabled: boolean) => void;
  error?: string;
  onClearError?: () => void;
  inputId: string;
}

export function HighestQualificationField({
  value,
  onChange,
  customMode,
  onCustomModeChange,
  error,
  onClearError,
  inputId,
}: HighestQualificationFieldProps) {
  const selectValue = resolveQualificationSelectValue(value, customMode);

  return (
    <FormField label="Highest Qualification" error={error}>
      <Select
        value={selectValue}
        onValueChange={(nextSelection) => {
          onClearError?.();
          if (nextSelection === NONE_QUALIFICATION_VALUE) {
            onCustomModeChange(false);
            onChange('');
          } else if (nextSelection === CUSTOM_QUALIFICATION_VALUE) {
            onCustomModeChange(true);
            if (!value?.trim() || isStandardQualification(value)) {
              onChange('');
            }
          } else {
            onCustomModeChange(false);
            onChange(nextSelection);
          }
        }}
      >
        <SelectTrigger aria-label="Highest Qualification">
          <SelectValue placeholder="Select qualification" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE_QUALIFICATION_VALUE}>Not specified</SelectItem>
          {QUALIFICATION_LEVELS.map((qual) => (
            <SelectItem key={qual} value={qual}>
              {qual}
            </SelectItem>
          ))}
          <SelectItem value={CUSTOM_QUALIFICATION_VALUE}>Custom</SelectItem>
        </SelectContent>
      </Select>
      {selectValue === CUSTOM_QUALIFICATION_VALUE && (
        <Input
          id={inputId}
          className="mt-2"
          placeholder="Enter custom highest qualification"
          aria-label="Custom Highest Qualification"
          value={value ?? ''}
          onChange={(e) => {
            onClearError?.();
            onChange(e.target.value);
          }}
        />
      )}
    </FormField>
  );
}
