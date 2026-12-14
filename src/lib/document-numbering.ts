import type {
  DocumentNumberType,
  DocumentNumberingConfig,
  DocumentSeparator,
  DocumentSequencePlacement,
} from '@/types';

export interface DbDocumentNumberingRow {
  doc_type: DocumentNumberType;
  prefix: string;
  include_year: boolean;
  include_month: boolean;
  separator: string;
  sequence_digits: number;
  sequence_placement: string;
  suffix: string;
  starting_sequence: number;
  next_sequence: number;
  reset_yearly: boolean;
  last_sequence_year: number | null;
}

export const DEFAULT_DOCUMENT_NUMBERING: Record<DocumentNumberType, DocumentNumberingConfig> = {
  quotation: {
    docType: 'quotation',
    prefix: 'QTN',
    includeYear: true,
    includeMonth: false,
    separator: '-',
    sequenceDigits: 3,
    sequencePlacement: 'after_date',
    suffix: '',
    startingSequence: 1,
    nextSequence: 1,
    resetYearly: true,
    lastSequenceYear: null,
  },
  invoice: {
    docType: 'invoice',
    prefix: 'INV',
    includeYear: true,
    includeMonth: false,
    separator: '-',
    sequenceDigits: 3,
    sequencePlacement: 'after_date',
    suffix: '',
    startingSequence: 1,
    nextSequence: 1,
    resetYearly: true,
    lastSequenceYear: null,
  },
};

export function mapDocumentNumberingRow(row: DbDocumentNumberingRow): DocumentNumberingConfig {
  const separator: DocumentSeparator =
    row.separator === '/' || row.separator === '' ? row.separator : '-';
  const sequencePlacement: DocumentSequencePlacement =
    row.sequence_placement === 'before_date' ? 'before_date' : 'after_date';

  return {
    docType: row.doc_type,
    prefix: row.prefix,
    includeYear: Boolean(row.include_year),
    includeMonth: Boolean(row.include_month),
    separator,
    sequenceDigits: Math.min(8, Math.max(2, Number(row.sequence_digits) || 3)),
    sequencePlacement,
    suffix: row.suffix ?? '',
    startingSequence: Math.max(1, Number(row.starting_sequence) || 1),
    nextSequence: Math.max(1, Number(row.next_sequence) || 1),
    resetYearly: Boolean(row.reset_yearly),
    lastSequenceYear: row.last_sequence_year,
  };
}

/**
 * Mirrors private.format_document_number() in PostgreSQL character-for-character
 * so Admin live previews match the exact server-generated document numbers.
 */
export function formatDocumentNumberPreview(
  config: DocumentNumberingConfig,
  options?: { date?: string; sequence?: number }
): string {
  const dateStr = options?.date || new Date().toISOString().slice(0, 10);
  const [yearStr, monthStr] = dateStr.split('-');
  const year = yearStr || String(new Date().getUTCFullYear());
  const month = monthStr || String(new Date().getUTCMonth() + 1).padStart(2, '0');

  const digits = Math.min(8, Math.max(2, config.sequenceDigits || 3));
  const rawSeq =
    options?.sequence ??
    (config.resetYearly &&
    config.lastSequenceYear &&
    Number(year) !== config.lastSequenceYear
      ? config.startingSequence
      : Math.max(config.nextSequence, config.startingSequence));
  const seqStr = String(Math.max(1, rawSeq)).padStart(digits, '0');

  const dateParts: string[] = [];
  if (config.includeYear) dateParts.push(year);
  if (config.includeMonth) dateParts.push(month);

  const prefix = (config.prefix ?? '').trim();
  const suffix = (config.suffix ?? '').trim();
  const parts: string[] = [];

  if (prefix) parts.push(prefix);

  if (config.sequencePlacement === 'before_date') {
    parts.push(seqStr);
    parts.push(...dateParts);
  } else {
    parts.push(...dateParts);
    parts.push(seqStr);
  }

  if (suffix) parts.push(suffix);

  return parts.join(config.separator ?? '-');
}
