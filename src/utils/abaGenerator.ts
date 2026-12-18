/**
 * Australian Direct Entry (CEMTEX / ABA) 120-character batch payment file generator.
 * Compatible with NAB Business Internet Banking, CommBank, ANZ, Westpac, and other AU banks.
 */

export interface AbaSenderDetails {
  bankCode?: string; // 3-char bank code e.g. 'NAB', 'CBA', 'ANZ', 'WBC'
  accountName: string; // e.g. 'Happy in the Home'
  bsb: string; // e.g. '086-554'
  accountNumber: string; // e.g. '506627847'
  apcaUserId?: string; // 6-digit APCA ID (defaults to '000000' for NAB Business Internet Banking)
  description?: string; // Up to 12 chars e.g. 'SUPPLIER PAY'
  processingDate?: Date;
  includeBalancingRecord?: boolean; // Defaults to true (self-balancing Type 1 code 13 debit line)
}

export interface AbaPaymentItem {
  accountName: string;
  bsb: string;
  accountNumber: string;
  amount: number; // AUD dollars e.g. 150.50
  reference: string; // Lodgement reference up to 18 chars (e.g. invoice number)
}

function sanitizeAscii(input: string): string {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatBsb(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length !== 6) {
    throw new Error(`Invalid BSB "${raw}". Australian BSB must be 6 digits (e.g. 086-554).`);
  }
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}`;
}

export function formatAccountNumber(raw: string): string {
  const clean = String(raw || '').replace(/[\s-]/g, '');
  if (!/^[A-Za-z0-9]{1,9}$/.test(clean)) {
    throw new Error(`Invalid Bank Account Number "${raw}". Must be 1 to 9 alphanumeric characters.`);
  }
  return clean.padStart(9, ' ');
}

export function inferBankCode(bankName?: string): string {
  const name = String(bankName || '').trim().toUpperCase();
  if (!name) return 'NAB';
  if (name.includes('NAB') || name.includes('NATIONAL AUSTRALIA')) return 'NAB';
  if (name.includes('COMMONWEALTH') || name.includes('CBA') || name.includes('COMMBANK')) return 'CBA';
  if (name.includes('WESTPAC') || name.includes('WBC')) return 'WBC';
  if (name.includes('ANZ')) return 'ANZ';
  if (name.includes('BENDIGO')) return 'BBL';
  if (name.includes('ST GEORGE') || name.includes('ST. GEORGE')) return 'SGB';
  if (name.includes('MACQUARIE')) return 'MBL';
  if (name.includes('SUNCORP')) return 'SUN';
  if (name.includes('BANKWEST')) return 'BWA';
  if (name.includes('ING')) return 'ING';
  if (name.includes('BOQ') || name.includes('BANK OF QUEENSLAND')) return 'BQL';
  const alphaOnly = name.replace(/[^A-Z]/g, '');
  return (alphaOnly.slice(0, 3) || 'NAB').padEnd(3, ' ');
}

function padRight(str: string, len: number): string {
  return sanitizeAscii(str).slice(0, len).padEnd(len, ' ');
}

function formatCents(cents: number, len = 10): string {
  const rounded = Math.round(Math.abs(cents));
  const str = String(rounded);
  if (str.length > len) {
    throw new Error(`Amount exceeds maximum ABA field width (${len} digits).`);
  }
  return str.padStart(len, '0');
}

function formatDateDDMMYY(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = String(date.getFullYear()).slice(-2);
  return `${d}${m}${y}`;
}

export function generateAbaFile(
  sender: AbaSenderDetails,
  items: AbaPaymentItem[]
): { content: string; filename: string; totalCents: number; recordCount: number } {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one bill payment is required to generate an ABA file.');
  }

  const traceBsb = formatBsb(sender.bsb);
  const traceAccount = formatAccountNumber(sender.accountNumber);
  const bankCode = (sender.bankCode ? sanitizeAscii(sender.bankCode).toUpperCase().slice(0, 3).padEnd(3, ' ') : inferBankCode('NAB'));
  const userName = padRight(sender.accountName || 'Happy in the Home', 26);
  const remitterName = padRight(sender.accountName || 'Happy in the Home', 16);
  const apcaDigits = String(sender.apcaUserId || '000000').replace(/\D/g, '').slice(0, 6).padStart(6, '0');
  const description = padRight(sender.description || 'SUPPLIER PAY', 12);
  const procDate = sender.processingDate || new Date();
  const dateStr = formatDateDDMMYY(procDate);
  const includeBalancing = sender.includeBalancingRecord !== false;

  const lines: string[] = [];

  // Record Type 0: Descriptive Header (120 chars)
  const header =
    '0' +
    ' '.repeat(17) +
    '01' +
    bankCode +
    ' '.repeat(7) +
    userName +
    apcaDigits +
    description +
    dateStr +
    ' '.repeat(40);

  if (header.length !== 120) {
    throw new Error(`ABA Header length mismatch: expected 120, got ${header.length}`);
  }
  lines.push(header);

  let totalCreditCents = 0;
  let totalDebitCents = 0;
  let detailCount = 0;

  // Record Type 1: Credit Detail Records (Transaction Code '50')
  for (const item of items) {
    const amountCents = Math.round(Number(item.amount || 0) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      throw new Error(`Invalid payment amount for "${item.accountName}": ${item.amount}`);
    }

    const payeeBsb = formatBsb(item.bsb);
    const payeeAccount = formatAccountNumber(item.accountNumber);
    const payeeTitle = padRight(item.accountName || 'Supplier', 32);
    const lodgementRef = padRight(item.reference || 'BILL PAYMENT', 18);

    const detail =
      '1' +
      payeeBsb +
      payeeAccount +
      ' ' +
      '50' +
      formatCents(amountCents, 10) +
      payeeTitle +
      lodgementRef +
      traceBsb +
      traceAccount +
      remitterName +
      '00000000';

    if (detail.length !== 120) {
      throw new Error(`ABA Detail length mismatch: expected 120, got ${detail.length}`);
    }
    lines.push(detail);
    totalCreditCents += amountCents;
    detailCount += 1;
  }

  // Optional Self-Balancing Debit Record (Transaction Code '13')
  if (includeBalancing) {
    const debitLine =
      '1' +
      traceBsb +
      traceAccount +
      ' ' +
      '13' +
      formatCents(totalCreditCents, 10) +
      padRight(sender.accountName || 'Happy in the Home', 32) +
      padRight(sender.description || 'SUPPLIER PAY', 18) +
      traceBsb +
      traceAccount +
      remitterName +
      '00000000';

    if (debitLine.length !== 120) {
      throw new Error(`ABA Balancing Record length mismatch: expected 120, got ${debitLine.length}`);
    }
    lines.push(debitLine);
    totalDebitCents = totalCreditCents;
    detailCount += 1;
  }

  const netTotalCents = Math.abs(totalCreditCents - totalDebitCents);

  // Record Type 7: File Total Trailer (120 chars)
  const trailer =
    '7' +
    '999-999' +
    ' '.repeat(12) +
    formatCents(netTotalCents, 10) +
    formatCents(totalCreditCents, 10) +
    formatCents(totalDebitCents, 10) +
    ' '.repeat(24) +
    String(detailCount).padStart(6, '0') +
    ' '.repeat(40);

  if (trailer.length !== 120) {
    throw new Error(`ABA Trailer length mismatch: expected 120, got ${trailer.length}`);
  }
  lines.push(trailer);

  const ymd = `${procDate.getFullYear()}${String(procDate.getMonth() + 1).padStart(2, '0')}${String(procDate.getDate()).padStart(2, '0')}`;
  return {
    content: lines.join('\r\n') + '\r\n',
    filename: `NAB-Supplier-Payments-${ymd}.aba`,
    totalCents: totalCreditCents,
    recordCount: items.length,
  };
}
