import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAdminCaller } from '@/lib/supabase/admin-auth';
import {
  DEFAULT_DOCUMENT_NUMBERING,
  mapDocumentNumberingRow,
  type DbDocumentNumberingRow,
} from '@/lib/document-numbering';

const updateNumberingSchema = z.object({
  docType: z.enum(['quotation', 'invoice']),
  prefix: z
    .string()
    .trim()
    .min(1, 'Prefix is required')
    .max(24, 'Prefix cannot exceed 24 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Prefix may only contain letters, numbers, hyphens, and underscores'),
  includeYear: z.boolean(),
  includeMonth: z.boolean(),
  separator: z.enum(['-', '/', '']),
  sequenceDigits: z.number().int().min(2).max(8),
  sequencePlacement: z.enum(['after_date', 'before_date']),
  suffix: z
    .string()
    .trim()
    .max(24, 'Suffix cannot exceed 24 characters')
    .regex(/^[A-Za-z0-9_-]*$/, 'Suffix may only contain letters, numbers, hyphens, and underscores'),
  startingSequence: z.number().int().min(1).max(9999999),
  resetYearly: z.boolean(),
});

export async function GET() {
  try {
    const auth = await verifyAdminCaller();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { data, error } = await auth.supabase
      .from('document_numbering_configs')
      .select('*');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const quotationRow = (data ?? []).find((r) => r.doc_type === 'quotation') as
      | DbDocumentNumberingRow
      | undefined;
    const invoiceRow = (data ?? []).find((r) => r.doc_type === 'invoice') as
      | DbDocumentNumberingRow
      | undefined;

    return NextResponse.json({
      quotation: quotationRow
        ? mapDocumentNumberingRow(quotationRow)
        : DEFAULT_DOCUMENT_NUMBERING.quotation,
      invoice: invoiceRow
        ? mapDocumentNumberingRow(invoiceRow)
        : DEFAULT_DOCUMENT_NUMBERING.invoice,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to load numbering settings.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await verifyAdminCaller();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const parsed = updateNumberingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid document numbering configuration.' },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const { data: existing } = await auth.supabase
      .from('document_numbering_configs')
      .select('next_sequence, last_sequence_year')
      .eq('doc_type', v.docType)
      .maybeSingle();

    const currentNext = Math.max(1, Number(existing?.next_sequence ?? 1));
    // Preserve existing sequence progress when changing patterns; honor higher starting sequence
    const resolvedNextSeq = Math.max(currentNext, v.startingSequence);

    const { data: savedRow, error: saveError } = await auth.supabase
      .from('document_numbering_configs')
      .upsert(
        {
          doc_type: v.docType,
          prefix: v.prefix,
          include_year: v.includeYear,
          include_month: v.includeMonth,
          separator: v.separator,
          sequence_digits: v.sequenceDigits,
          sequence_placement: v.sequencePlacement,
          suffix: v.suffix,
          starting_sequence: v.startingSequence,
          next_sequence: resolvedNextSeq,
          reset_yearly: v.resetYearly,
          updated_by: auth.user.id,
        },
        { onConflict: 'doc_type' }
      )
      .select('*')
      .single<DbDocumentNumberingRow>();

    if (saveError || !savedRow) {
      return NextResponse.json(
        { error: saveError?.message ?? 'Failed to save numbering configuration.' },
        { status: 400 }
      );
    }

    const currentYear = new Date().getUTCFullYear().toString();
    const activeScope = v.resetYearly ? currentYear : 'GLOBAL';
    const { data: counterRow } = await auth.supabase
      .from('document_sequence_counters')
      .select('next_seq')
      .eq('doc_type', v.docType)
      .eq('scope_key', activeScope)
      .maybeSingle();

    if (counterRow) {
      if (counterRow.next_seq < v.startingSequence) {
        await auth.supabase
          .from('document_sequence_counters')
          .update({ next_seq: v.startingSequence })
          .eq('doc_type', v.docType)
          .eq('scope_key', activeScope);
      }
    } else {
      await auth.supabase.from('document_sequence_counters').insert({
        doc_type: v.docType,
        scope_key: activeScope,
        next_seq: resolvedNextSeq,
      });
    }

    await auth.supabase.from('activity_logs').insert({
      entity_type: v.docType,
      entity_id: auth.user.id,
      title: `${v.docType === 'quotation' ? 'Quotation' : 'Invoice'} Numbering Updated`,
      description: `Updated ${v.docType} pattern (prefix: ${v.prefix}, digits: ${v.sequenceDigits}, start: ${v.startingSequence}).`,
      actor_id: auth.user.id,
      actor_name: auth.profile.full_name || 'Workspace Admin',
    });

    return NextResponse.json({
      ok: true,
      config: mapDocumentNumberingRow(savedRow),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save numbering configuration.' },
      { status: 500 }
    );
  }
}
