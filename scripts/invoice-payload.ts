// UsingQR payload encoding adapted from Puff.

import { z } from 'zod';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const PaymentForQrSchema = z.object({
  title: z.string().min(1).max(200),
  recipient: z.string().min(1).max(200),
  recipientOrgNumber: z.string().optional(),
  amountMinorUnits: z.number().int().positive(),
  currency: z.string().length(3).default('SEK'),
  dueDate: z.string().regex(DATE_RE),
  invoiceDate: z.string().regex(DATE_RE).optional(),
  ocr: z.string().optional(),
  reference: z.string().optional(),
  bankgiro: z.string().optional(),
  plusgiro: z.string().optional(),
  iban: z.string().optional(),
  bic: z.string().optional(),
  swishNumber: z.string().optional(),
  paymentUrl: z.string().url().optional(),
});

export type PaymentForQr = z.infer<typeof PaymentForQrSchema>;

export function normalizePaymentDigits(value: string | null | undefined): string | null {
  const normalized = value?.replace(/[^\d]/g, '') ?? '';
  return normalized.length > 0 ? normalized : null;
}

export function normalizeBankgiro(value: string | null | undefined): string | null {
  const digits = normalizePaymentDigits(value);
  if (!digits || digits.length < 7 || digits.length > 8) return null;
  return digits.length === 7
    ? `${digits.slice(0, 3)}-${digits.slice(3)}`
    : `${digits.slice(0, 4)}-${digits.slice(4)}`;
}

export function normalizePlusgiro(value: string | null | undefined): string | null {
  const digits = normalizePaymentDigits(value);
  if (!digits || digits.length < 2 || digits.length > 8) return null;
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, -1)}-${digits.slice(-1)}`;
}

export function normalizeOcr(value: string | null | undefined): string | null {
  const digits = normalizePaymentDigits(value);
  if (!digits || digits.length < 2 || digits.length > 25) return null;
  return digits;
}

export function buildPaymentQrPayload(payment: PaymentForQr): string {
  const parsed = PaymentForQrSchema.parse(payment);
  const bankgiro = normalizeBankgiro(parsed.bankgiro);
  const plusgiro = normalizePlusgiro(parsed.plusgiro);
  const paymentType = bankgiro ? 'BG' : plusgiro ? 'PG' : null;
  const account = bankgiro ?? plusgiro;
  if (!paymentType || !account) {
    throw new Error('Swedish invoice QR requires Bankgiro or Plusgiro');
  }
  const payload: Record<string, string | number> = {
    uqr: 1,
    tp: 1,
    nme: parsed.recipient,
  };
  const orgNumber = normalizeOrgNumber(parsed.recipientOrgNumber);
  if (orgNumber) payload.cid = orgNumber;
  const invoiceReference = normalizeOcr(parsed.ocr) ?? parsed.reference?.trim();
  if (invoiceReference) payload.iref = invoiceReference;
  if (parsed.invoiceDate) payload.idt = compactDate(parsed.invoiceDate);
  payload.ddt = compactDate(parsed.dueDate);
  payload.due = amountMajorUnits(parsed.amountMinorUnits);
  payload.cur = parsed.currency.toUpperCase();
  payload.pt = paymentType;
  payload.acc = account;
  return JSON.stringify(payload);
}

function compactDate(date: string): string {
  return date.replaceAll('-', '');
}

function amountMajorUnits(amountMinorUnits: number): number {
  return Number((amountMinorUnits / 100).toFixed(2));
}

function normalizeOrgNumber(value: string | null | undefined): string | null {
  const digits = normalizePaymentDigits(value);
  if (!digits || digits.length !== 10) return null;
  return `${digits.slice(0, 6)}-${digits.slice(6)}`;
}
