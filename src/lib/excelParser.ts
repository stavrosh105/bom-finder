import * as XLSX from 'xlsx';
import type {
  AutoFixStats,
  CanonicalField,
  ColumnMapping,
  ParsedQuoteRow,
  ParsedSupplierFile,
  RawSheetData,
  SupplierId,
  ValidationIssue,
} from '../types';
import { normalizeMpnKey } from './format';

const MISSING_TOKENS = new Set([
  '',
  '-',
  '--',
  '—',
  'n/a',
  'na',
  'n.a.',
  'nil',
  'none',
  'tba',
  'tbd',
  'no quote',
  'noquote',
  'not quoted',
  'nq',
  'null',
  'pending',
  'quote later',
]);

const KNOWN_DISTRIBUTORS = [
  'element14',
  'mouser',
  'digikey',
  'digi-key',
  'farnell',
  'arrow',
  'avnet',
  'rs components',
  'rs online',
  'newark',
  'lcsc',
  'tme',
  'robu',
  'evelta',
  'future electronics',
  'tti',
  'onlinecomponents',
];

const FOOTER_KEYWORDS = [
  'total',
  'sub total',
  'subtotal',
  'grand total',
  'terms & conditions',
  'terms and conditions',
  'gst',
  'cgst',
  'sgst',
  'igst',
  'vat',
  'tax',
  'delivery',
  'payment terms',
  'validity',
  'freight',
  'shipping',
  'packing',
  'bank details',
  'account no',
  'ifsc',
  'authorized signatory',
  'authorised signatory',
  'for and on behalf',
  'remarks:',
  'note:',
  'notes:',
  'disclaimer',
  'warranty',
  'signature',
  'stamp',
  'lead time note',
  'hsn summary',
  'round off',
];

function cleanHeader(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[()[\]{}]/g, ' ')
    .replace(/[.,:/\\_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreHeaderForField(headerRaw: string, field: CanonicalField): number {
  const h = cleanHeader(headerRaw);
  if (!h) return 0;

  if (field === 'mpn') {
    if (/\b(desc|description|remark|remarks|note|notes|lead|date|sno|sr no|s no|serial|sl no|line no|index)\b/.test(h)) {
      return 0;
    }
    if (/^(mpn|manufacturer part number|mfr part number|mfg part number|mfr pn|mfg pn|part number|part no|part #|p\/n|p n|pn)$/.test(h)) return 100;
    if (h.includes('mpn') || h.includes('manufacturer part') || h.includes('mfr pn') || h.includes('mfg pn')) return 95;
    if (h.includes('part number') || h.includes('part no') || h.includes('part #') || h.includes('order code')) return 90;
    if (h.includes('item code') || h.includes('item no') || h.includes('component number') || h.includes('material code') || h.includes('product code')) return 82;
    if (h.includes('model no') || h.includes('sku') || h.includes('catalog no') || h.includes('cat no')) return 72;
    if (/\bpn\b/.test(h) || /\bp n\b/.test(h) || rawContainsPartHash(headerRaw)) return 75;
    if (h.includes('part') && !h.includes('party') && !h.includes('dept')) return 55;
    return 0;
  }

  if (field === 'unitPrice') {
    if (/\b(total|ext|extended|amount|value|sum|gst|tax|margin|discount|disc|saving|markup|landed total|net amount|line total)\b/.test(h)) {
      return 0;
    }
    if (/^(unit price|unit rate|price unit|price\/unit|u p|quoted price|net price|basic rate|rate|price|cost)$/.test(h)) return 100;
    if (h.includes('unit price') || h.includes('price unit') || h.includes('unit rate') || h.includes('quoted price')) return 95;
    if (h.includes('net price') || h.includes('basic rate') || h.includes('landed cost') || h.includes('inr price') || h.includes('unit cost')) return 90;
    if (h.includes('price') || h.includes('rate') || h.includes('cost')) {
      if (h.includes('inr') || h.includes('rs') || h.includes('usd') || headerRaw.includes('₹') || headerRaw.includes('$')) {
        return 88;
      }
      return 75;
    }
    return 0;
  }

  if (field === 'qty') {
    // Strictly reject stock/inventory/MOQ/SPQ/pack/lead-time columns
    if (/\b(avail|available|on hand|onhand|inv|inventory|bal|balance|stock|soh|qoh|moq|spq|pack|pkg|package|lead|lt|weeks|wks|days|min order|std pack|reel|box)\b/.test(h)) {
      return 0;
    }
    if (/^(qty|quantity|req qty|required qty|requested quantity|order qty|bom qty|demand|purchase qty|rfq qty|quoted qty|q ty)$/.test(h)) return 100;
    if (h.includes('required qty') || h.includes('requested qty') || h.includes('requested quantity') || h.includes('req qty')) return 95;
    if (h.includes('order qty') || h.includes('bom qty') || h.includes('rfq qty') || h.includes('purchase qty') || h.includes('quoted qty')) return 90;
    if (h.includes('quantity') || /\bqty\b/.test(h) || h.includes('demand') || /\bpcs\b/.test(h)) return 78;
    return 0;
  }

  if (field === 'mfr') {
    if (/\b(part|mpn|number|no|code|pn|sku|desc|price|qty)\b/.test(h)) {
      return 0;
    }
    if (/^(mfr|manufacturer|mfg|make|brand|oem|principal)$/.test(h)) return 100;
    if (h.includes('manufacturer') || h.includes('mfr') || h.includes('mfg')) return 90;
    if (h.includes('make') || h.includes('brand') || h.includes('oem') || h.includes('principal')) return 80;
    return 0;
  }

  if (field === 'supplier') {
    if (/\b(part|mpn|price|qty|date|code|no|ref|email|phone|contact)\b/.test(h)) {
      return 0;
    }
    if (/^(supplier|vendor|distributor|portal|online portal|platform|source|seller|company)$/.test(h)) return 100;
    if (h.includes('online portal') || h.includes('distributor') || h.includes('supplier') || h.includes('vendor')) return 90;
    if (h.includes('portal') || h.includes('platform') || h.includes('source') || h.includes('seller')) return 78;
    return 0;
  }

  return 0;
}

function rawContainsPartHash(raw: string): boolean {
  return /part\s*#|p\/n/i.test(raw);
}

function autoMapColumnsFromHeaders(headers: string[]): ColumnMapping {
  const fields: CanonicalField[] = ['mpn', 'unitPrice', 'qty', 'mfr', 'supplier'];
  const candidates: Array<{ field: CanonicalField; col: number; score: number }> = [];

  for (let col = 0; col < headers.length; col++) {
    const h = headers[col] ?? '';
    for (const field of fields) {
      const score = scoreHeaderForField(h, field);
      if (score >= 55) {
        candidates.push({ field, col, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const mapping: ColumnMapping = {
    mpn: null,
    unitPrice: null,
    qty: null,
    mfr: null,
    supplier: null,
  };
  const usedCols = new Set<number>();

  for (const c of candidates) {
    if (mapping[c.field] === null && !usedCols.has(c.col)) {
      mapping[c.field] = c.col;
      usedCols.add(c.col);
    }
  }

  return mapping;
}

function isRowBlank(row: string[]): boolean {
  return row.every((cell) => !cell || cell.trim() === '');
}

function isNumericLike(val: string): boolean {
  const cleaned = val
    .trim()
    .replace(/[₹$€£,]/g, '')
    .replace(/\b(inr|rs\.?|usd|eur|gbp|pcs|nos|ea|units?)\b/gi, '')
    .trim();
  if (!cleaned) return false;
  return /^[+-]?\d+(\.\d+)?$/.test(cleaned);
}

function detectHeaderRow(rows: string[][]): { index: number; score: number } {
  const scanLimit = Math.min(rows.length, 40);
  let bestIndex = 0;
  let bestScore = -1;

  for (let i = 0; i < scanLimit; i++) {
    const row = rows[i] ?? [];
    const nonEmpty = row.filter((c) => c && c.trim() !== '');
    if (nonEmpty.length < 2) continue;

    // Ignore numeric-heavy rows (likely data rows)
    const numericCount = nonEmpty.filter((c) => isNumericLike(c)).length;
    if (numericCount / nonEmpty.length > 0.5) continue;

    // Avoid long sentence/banner rows with only 1-2 filled cells
    const avgLen = nonEmpty.reduce((acc, s) => acc + s.trim().length, 0) / nonEmpty.length;
    if (avgLen > 45 && nonEmpty.length <= 3) continue;

    const mapping = autoMapColumnsFromHeaders(row);
    let score = 0;
    const fields: CanonicalField[] = ['mpn', 'unitPrice', 'qty', 'mfr', 'supplier'];
    for (const f of fields) {
      const col = mapping[f];
      if (col !== null) {
        const s = scoreHeaderForField(row[col] ?? '', f);
        score += s + (f === 'mpn' || f === 'unitPrice' ? 40 : 15);
      }
    }
    // Slight preference for rows with more distinct short header labels
    score += Math.min(nonEmpty.length, 10) * 1.5;

    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return { index: bestIndex, score: bestScore };
}

function inferMissingColumns(
  headers: string[],
  dataRows: string[][],
  mapping: ColumnMapping
): { mapping: ColumnMapping; inferred: CanonicalField[] } {
  const next: ColumnMapping = { ...mapping };
  const inferred: CanonicalField[] = [];
  const usedCols = new Set(
    Object.values(next).filter((v): v is number => v !== null)
  );
  const sample = dataRows.filter((r) => !isRowBlank(r)).slice(0, 25);
  if (sample.length === 0) return { mapping: next, inferred };

  const colCount = Math.max(
    headers.length,
    ...sample.map((r) => r.length)
  );

  // Infer supplier (known distributor names)
  if (next.supplier === null) {
    let bestCol: number | null = null;
    let bestHits = 0;
    for (let c = 0; c < colCount; c++) {
      if (usedCols.has(c)) continue;
      let hits = 0;
      for (const r of sample) {
        const v = (r[c] ?? '').toLowerCase().trim();
        if (v && KNOWN_DISTRIBUTORS.some((d) => v.includes(d))) hits++;
      }
      if (hits >= Math.max(2, Math.ceil(sample.length * 0.4)) && hits > bestHits) {
        bestHits = hits;
        bestCol = c;
      }
    }
    if (bestCol !== null) {
      next.supplier = bestCol;
      usedCols.add(bestCol);
      inferred.push('supplier');
    }
  }

  // Infer mpn (alphanumeric part codes with digits and letters or hyphens)
  if (next.mpn === null) {
    let bestCol: number | null = null;
    let bestScore = 0;
    for (let c = 0; c < colCount; c++) {
      if (usedCols.has(c)) continue;
      const h = cleanHeader(headers[c] ?? '');
      if (/\b(sno|sr|serial|desc|remark|note|date)\b/.test(h)) continue;
      let hits = 0;
      for (const r of sample) {
        const v = (r[c] ?? '').trim();
        if (
          v.length >= 4 &&
          v.length <= 32 &&
          !v.includes('  ') &&
          /[A-Za-z]/.test(v) &&
          /\d/.test(v) &&
          /^[A-Za-z0-9\-./_+ ]+$/.test(v) &&
          !/^[₹$€£]/.test(v)
        ) {
          hits++;
        }
      }
      const ratio = hits / sample.length;
      if (ratio >= 0.6 && hits > bestScore) {
        bestScore = hits;
        bestCol = c;
      }
    }
    if (bestCol !== null) {
      next.mpn = bestCol;
      usedCols.add(bestCol);
      inferred.push('mpn');
    }
  }

  // Infer unitPrice (numbers with currency symbols or decimals)
  if (next.unitPrice === null) {
    let bestCol: number | null = null;
    let bestScore = 0;
    for (let c = 0; c < colCount; c++) {
      if (usedCols.has(c)) continue;
      const h = cleanHeader(headers[c] ?? '');
      if (/\b(sno|sr|serial|qty|quantity|moq|spq|stock|total|amount|ext)\b/.test(h)) continue;
      let score = 0;
      let numericHits = 0;
      for (const r of sample) {
        const v = (r[c] ?? '').trim();
        if (!v) continue;
        if (/[₹$€£]|rs\.?|inr|usd/i.test(v) && /\d/.test(v)) {
          score += 2.5;
          numericHits++;
        } else if (/^\d{1,3}(,\d{3})*(\.\d{1,4})$/.test(v) || /^\d+\.\d{1,4}$/.test(v)) {
          score += 1.6;
          numericHits++;
        } else if (isNumericLike(v)) {
          score += 0.6;
          numericHits++;
        }
      }
      if (numericHits >= Math.max(2, Math.floor(sample.length * 0.45)) && score > bestScore) {
        bestScore = score;
        bestCol = c;
      }
    }
    if (bestCol !== null) {
      next.unitPrice = bestCol;
      usedCols.add(bestCol);
      inferred.push('unitPrice');
    }
  }

  // Infer qty (integers, skipping sequential serial numbers like 1,2,3,4...)
  if (next.qty === null) {
    let bestCol: number | null = null;
    let bestScore = 0;
    for (let c = 0; c < colCount; c++) {
      if (usedCols.has(c)) continue;
      const h = cleanHeader(headers[c] ?? '');
      if (/\b(sno|sr|serial|stock|avail|moq|spq|lead|price|rate|cost|total|amount)\b/.test(h)) continue;
      const vals: number[] = [];
      let intHits = 0;
      for (const r of sample) {
        const parsed = parseLooseNumber(r[c] ?? '');
        if (parsed.value !== null && !parsed.invalid && Number.isInteger(parsed.value) && parsed.value > 0) {
          intHits++;
          vals.push(parsed.value);
        }
      }
      if (vals.length >= 2) {
        // Check if sequential 1,2,3,...
        let sequentialCount = 0;
        for (let i = 1; i < vals.length; i++) {
          if (vals[i] === vals[i - 1] + 1) sequentialCount++;
        }
        if (sequentialCount / (vals.length - 1) > 0.75 && vals[0] <= 2) {
          continue; // skip serial number column
        }
      }
      if (intHits >= Math.max(2, Math.floor(sample.length * 0.5)) && intHits > bestScore) {
        bestScore = intHits;
        bestCol = c;
      }
    }
    if (bestCol !== null) {
      next.qty = bestCol;
      usedCols.add(bestCol);
      inferred.push('qty');
    }
  }

  return { mapping: next, inferred };
}

export function parseLooseNumber(raw: string): {
  value: number | null;
  missing: boolean;
  invalid: boolean;
} {
  const trimmed = (raw ?? '').trim();
  const lower = trimmed.toLowerCase();
  if (MISSING_TOKENS.has(lower)) {
    return { value: null, missing: true, invalid: false };
  }

  // Strip currency symbols, prefixes, commas, trailing units
  const stripped = trimmed
    .replace(/[₹$€£]/g, '')
    .replace(/\b(inr|rs\.?|usd|eur|gbp)\b/gi, '')
    .replace(/\b(pcs\.?|nos\.?|ea\.?|each|units?|qty)\b/gi, '')
    .replace(/\/-\s*$/, '')
    .replace(/,/g, '')
    .replace(/\s+/g, '')
    .trim();

  if (!stripped) {
    return { value: null, missing: true, invalid: false };
  }

  // Reject mixed text like "TBA", "Call", "Approx 50"
  if (!/^[+-]?\d+(\.\d+)?$/.test(stripped)) {
    return { value: null, missing: false, invalid: true };
  }

  const num = Number(stripped);
  if (!Number.isFinite(num)) {
    return { value: null, missing: false, invalid: true };
  }

  return { value: num, missing: false, invalid: false };
}

function isRepeatedHeaderRow(row: string[], headers: string[], mapping: ColumnMapping): boolean {
  const mpnCol = mapping.mpn;
  const priceCol = mapping.unitPrice;
  if (mpnCol !== null && headers[mpnCol]) {
    const cellClean = cleanHeader(row[mpnCol] ?? '');
    const headClean = cleanHeader(headers[mpnCol]);
    if (cellClean && headClean && cellClean === headClean) return true;
  }
  let matches = 0;
  let checked = 0;
  for (let c = 0; c < Math.min(row.length, headers.length); c++) {
    const h = cleanHeader(headers[c] ?? '');
    const v = cleanHeader(row[c] ?? '');
    if (!h || !v) continue;
    checked++;
    if (h === v) matches++;
  }
  return checked >= 2 && matches / checked >= 0.7;
}

function isFooterRow(row: string[], mpnRaw: string): boolean {
  const joined = row
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!joined) return false;

  const mpnLower = mpnRaw.toLowerCase().trim();
  if (mpnLower) {
    for (const kw of FOOTER_KEYWORDS) {
      if (
        mpnLower === kw ||
        mpnLower.startsWith(kw + ' ') ||
        mpnLower.startsWith(kw + ':') ||
        mpnLower.includes('authorized signatory') ||
        mpnLower.includes('authorised signatory') ||
        mpnLower.includes('terms & condition') ||
        mpnLower.includes('terms and condition') ||
        mpnLower.includes('payment terms') ||
        mpnLower.includes('bank details')
      ) {
        return true;
      }
    }
  } else {
    // If MPN cell is empty, check the whole row for footer/note markers
    for (const kw of FOOTER_KEYWORDS) {
      if (joined.includes(kw)) return true;
    }
    const nonEmpty = row.filter((c) => c && c.trim() !== '');
    if (nonEmpty.length === 1 && nonEmpty[0].trim().length > 18) {
      return true;
    }
  }

  return false;
}

function expandWorksheet(ws: XLSX.WorkSheet): { rows: string[][]; mergedCellsExpanded: number } {
  const ref = ws['!ref'];
  if (!ref) return { rows: [], mergedCellsExpanded: 0 };
  const range = XLSX.utils.decode_range(ref);
  const maxRow = Math.min(range.e.r, 5000);
  const maxCol = Math.min(range.e.c, 60);

  const grid: string[][] = Array.from({ length: maxRow + 1 }, () =>
    Array.from({ length: maxCol + 1 }, () => '')
  );

  for (let r = range.s.r; r <= maxRow; r++) {
    for (let c = range.s.c; c <= maxCol; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr] as XLSX.CellObject | undefined;
      if (!cell || cell.v === undefined || cell.v === null) continue;
      // Use formatted text if it contains currency symbols, else raw string
      const formatted = typeof cell.w === 'string' && cell.w.trim() !== '' ? cell.w : String(cell.v);
      grid[r][c] = formatted.trim();
    }
  }

  let mergedCellsExpanded = 0;
  const merges = ws['!merges'] ?? [];
  for (const m of merges) {
    const colSpan = m.e.c - m.s.c + 1;
    // Skip wide title banners spanning 5+ columns
    if (colSpan >= 5) continue;
    const anchor = grid[m.s.r]?.[m.s.c] ?? '';
    if (!anchor) continue;
    for (let r = m.s.r; r <= Math.min(m.e.r, maxRow); r++) {
      for (let c = m.s.c; c <= Math.min(m.e.c, maxCol); c++) {
        if (r === m.s.r && c === m.s.c) continue;
        if (!grid[r][c]) {
          grid[r][c] = anchor;
          mergedCellsExpanded++;
        }
      }
    }
  }

  return { rows: grid, mergedCellsExpanded };
}

function buildParsedResult(
  supplierId: SupplierId,
  fileName: string,
  fileSize: number,
  sheets: Record<string, RawSheetData>,
  sheetNames: string[],
  selectedSheet: string,
  headerRowIndexOverride?: number,
  mappingOverride?: ColumnMapping,
  isDemo?: boolean
): ParsedSupplierFile {
  const sheetData = sheets[selectedSheet] ?? { name: selectedSheet, rows: [], mergedCellsExpanded: 0 };
  const rawRows = sheetData.rows;

  const detected = detectHeaderRow(rawRows);
  const headerRowIndex =
    headerRowIndexOverride !== undefined
      ? Math.max(0, Math.min(headerRowIndexOverride, Math.max(0, rawRows.length - 1)))
      : detected.index;

  const rawHeaderRow = rawRows[headerRowIndex] ?? [];
  // Determine max columns across header & next 25 rows
  let totalColumnsScanned = rawHeaderRow.length;
  for (let i = headerRowIndex + 1; i < Math.min(rawRows.length, headerRowIndex + 26); i++) {
    totalColumnsScanned = Math.max(totalColumnsScanned, rawRows[i]?.length ?? 0);
  }

  const headers: string[] = [];
  for (let c = 0; c < totalColumnsScanned; c++) {
    const val = (rawHeaderRow[c] ?? '').trim();
    headers.push(val || `Column ${XLSX.utils.encode_col(c)}`);
  }

  const dataRowsSlice = rawRows.slice(headerRowIndex + 1);
  let mapping: ColumnMapping;
  let inferredFields: CanonicalField[] = [];

  if (mappingOverride) {
    mapping = { ...mappingOverride };
  } else {
    const headerMapped = autoMapColumnsFromHeaders(headers);
    const inferred = inferMissingColumns(headers, dataRowsSlice, headerMapped);
    mapping = inferred.mapping;
    inferredFields = inferred.inferred;
  }

  const columnsAutoMapped = Object.values(mapping).filter((v) => v !== null).length;

  const issues: ValidationIssue[] = [];
  if (rawRows.length === 0) {
    issues.push({
      id: `${supplierId}-empty`,
      severity: 'error',
      code: 'EMPTY_FILE',
      source: supplierId,
      message: `No rows found in worksheet "${selectedSheet}".`,
    });
  }

  if (mapping.mpn === null) {
    issues.push({
      id: `${supplierId}-missing-mpn-col`,
      severity: 'error',
      code: 'MISSING_COLUMN',
      source: supplierId,
      message: `Could not auto-detect the mandatory MPN / Part Number column in "${fileName}". Open Columns & Rows to map it manually.`,
    });
  }

  if (mapping.unitPrice === null) {
    issues.push({
      id: `${supplierId}-missing-price-col`,
      severity: 'error',
      code: 'MISSING_COLUMN',
      source: supplierId,
      message: `Could not auto-detect the Unit Price column in "${fileName}". Open Columns & Rows to map it manually.`,
    });
  }

  let blankRowsSkipped = 0;
  let repeatedHeadersSkipped = 0;
  let footerRowsSkipped = 0;
  const leadingRowsSkipped = headerRowIndex;

  const parsedRows: ParsedQuoteRow[] = [];
  const mpnCounts = new Map<string, number>();

  for (let i = headerRowIndex + 1; i < rawRows.length; i++) {
    const row = rawRows[i] ?? [];
    const excelRowNum = i + 1;

    if (isRowBlank(row)) {
      blankRowsSkipped++;
      continue;
    }

    if (isRepeatedHeaderRow(row, headers, mapping)) {
      repeatedHeadersSkipped++;
      continue;
    }

    const mpnOriginalRaw = mapping.mpn !== null ? (row[mapping.mpn] ?? '') : '';
    const mpnTrimmed = mpnOriginalRaw.trim();

    if (isFooterRow(row, mpnTrimmed)) {
      footerRowsSkipped++;
      continue;
    }

    // Check if MPN is empty or placeholder
    if (!mpnTrimmed || MISSING_TOKENS.has(mpnTrimmed.toLowerCase())) {
      // Only flag missing MPN if other mapped columns have content (i.e. genuine data row)
      const priceCell = mapping.unitPrice !== null ? (row[mapping.unitPrice] ?? '').trim() : '';
      const qtyCell = mapping.qty !== null ? (row[mapping.qty] ?? '').trim() : '';
      if (priceCell || qtyCell) {
        issues.push({
          id: `${supplierId}-row-${excelRowNum}-missing-mpn`,
          severity: 'warning',
          code: 'MISSING_MPN',
          source: supplierId,
          rowNumber: excelRowNum,
          message: `Row ${excelRowNum} has pricing/quantity data but is missing an MPN value.`,
        });
      } else {
        blankRowsSkipped++;
      }
      continue;
    }

    const mpnKey = normalizeMpnKey(mpnTrimmed);
    const mfr = mapping.mfr !== null ? (row[mapping.mfr] ?? '').trim() : '';
    const qtyRaw = mapping.qty !== null ? (row[mapping.qty] ?? '').trim() : '';
    const unitPriceRaw = mapping.unitPrice !== null ? (row[mapping.unitPrice] ?? '').trim() : '';
    const portalSupplier = mapping.supplier !== null ? (row[mapping.supplier] ?? '').trim() : '';

    // Parse QTY (optional)
    let qty: number | null = null;
    let qtyInvalid = false;
    if (mapping.qty !== null) {
      const q = parseLooseNumber(qtyRaw);
      if (q.missing) {
        issues.push({
          id: `${supplierId}-row-${excelRowNum}-missing-qty`,
          severity: 'info',
          code: 'MISSING_QTY',
          source: supplierId,
          mpn: mpnKey,
          rowNumber: excelRowNum,
          message: `Quantity missing for ${mpnTrimmed} (row ${excelRowNum}).`,
        });
      } else if (q.invalid || q.value === null || q.value <= 0) {
        qtyInvalid = true;
        issues.push({
          id: `${supplierId}-row-${excelRowNum}-invalid-qty`,
          severity: 'warning',
          code: 'INVALID_QTY',
          source: supplierId,
          mpn: mpnKey,
          rowNumber: excelRowNum,
          message: `Invalid quantity "${qtyRaw}" for ${mpnTrimmed} (row ${excelRowNum}).`,
        });
      } else {
        qty = q.value;
      }
    }

    // Parse Unit Price
    let unitPrice: number | null = null;
    let priceInvalid = false;
    if (mapping.unitPrice !== null) {
      const p = parseLooseNumber(unitPriceRaw);
      if (p.missing) {
        if (MISSING_TOKENS.has(unitPriceRaw.toLowerCase()) && unitPriceRaw !== '') {
          // Explicit text like "TBA" or "No Quote" -> mark invalid/warning
          if (unitPriceRaw.toLowerCase() === 'tba' || unitPriceRaw.toLowerCase() === 'tbd') {
            priceInvalid = true;
            issues.push({
              id: `${supplierId}-row-${excelRowNum}-invalid-price`,
              severity: 'warning',
              code: 'INVALID_PRICE',
              source: supplierId,
              mpn: mpnKey,
              rowNumber: excelRowNum,
              message: `Non-numeric unit price "${unitPriceRaw}" for ${mpnTrimmed} (row ${excelRowNum}).`,
            });
          } else {
            issues.push({
              id: `${supplierId}-row-${excelRowNum}-missing-price`,
              severity: 'warning',
              code: 'MISSING_UNIT_PRICE',
              source: supplierId,
              mpn: mpnKey,
              rowNumber: excelRowNum,
              message: `Missing unit price ("${unitPriceRaw}") for ${mpnTrimmed} (row ${excelRowNum}).`,
            });
          }
        } else {
          issues.push({
            id: `${supplierId}-row-${excelRowNum}-missing-price`,
            severity: 'warning',
            code: 'MISSING_UNIT_PRICE',
            source: supplierId,
            mpn: mpnKey,
            rowNumber: excelRowNum,
            message: `Missing unit price for ${mpnTrimmed} (row ${excelRowNum}).`,
          });
        }
      } else if (p.invalid || p.value === null || p.value <= 0) {
        priceInvalid = true;
        issues.push({
          id: `${supplierId}-row-${excelRowNum}-invalid-price`,
          severity: 'error',
          code: 'INVALID_PRICE',
          source: supplierId,
          mpn: mpnKey,
          rowNumber: excelRowNum,
          message: `Invalid or non-positive unit price "${unitPriceRaw}" for ${mpnTrimmed} (row ${excelRowNum}).`,
        });
      } else {
        unitPrice = p.value;
      }
    }

    const displaySupplier =
      supplierId === 'ONLINE SUPPLIER BOM' && portalSupplier
        ? portalSupplier
        : supplierId;

    mpnCounts.set(mpnKey, (mpnCounts.get(mpnKey) ?? 0) + 1);

    parsedRows.push({
      rowNumber: excelRowNum,
      supplierSlot: supplierId,
      mpnOriginal: mpnOriginalRaw.trim(),
      mpnKey,
      mfr,
      qty,
      qtyRaw,
      qtyInvalid,
      unitPrice,
      unitPriceRaw,
      priceInvalid,
      portalSupplier,
      displaySupplier,
      isDuplicate: false,
    });
  }

  // Flag duplicates within the same supplier file
  const duplicateMpns = new Set<string>();
  for (const r of parsedRows) {
    if ((mpnCounts.get(r.mpnKey) ?? 0) > 1) {
      r.isDuplicate = true;
      duplicateMpns.add(r.mpnKey);
    }
  }

  for (const dupKey of duplicateMpns) {
    const matching = parsedRows.filter((r) => r.mpnKey === dupKey);
    const rowList = matching.map((r) => r.rowNumber).join(', ');
    issues.push({
      id: `${supplierId}-dup-${dupKey}`,
      severity: 'warning',
      code: 'DUPLICATE_MPN',
      source: supplierId,
      mpn: dupKey,
      message: `Duplicate MPN ${dupKey} appears ${matching.length} times in ${supplierId} (rows ${rowList}). Lowest valid unit price will be selected.`,
    });
  }

  const stats: AutoFixStats = {
    headerRowDetected: headerRowIndex + 1,
    totalColumnsScanned,
    columnsAutoMapped,
    leadingRowsSkipped,
    blankRowsSkipped,
    repeatedHeadersSkipped,
    footerRowsSkipped,
    mergedCellsExpanded: sheetData.mergedCellsExpanded,
    inferredFields,
  };

  return {
    supplierId,
    fileName,
    fileSize,
    uploadedAt: Date.now(),
    sheetNames,
    selectedSheet,
    sheets,
    headerRowIndex,
    headers,
    columnMapping: mapping,
    rows: parsedRows,
    stats,
    issues,
    isDemo,
  };
}

export function parseWorkbook(
  supplierId: SupplierId,
  fileName: string,
  fileSize: number,
  workbook: XLSX.WorkBook,
  isDemo = false
): ParsedSupplierFile {
  const sheetNames = workbook.SheetNames;
  const sheets: Record<string, RawSheetData> = {};

  let bestSheetName = sheetNames[0] ?? 'Sheet1';
  let bestScore = -1;

  for (const name of sheetNames) {
    const ws = workbook.Sheets[name];
    const expanded = expandWorksheet(ws);
    sheets[name] = {
      name,
      rows: expanded.rows,
      mergedCellsExpanded: expanded.mergedCellsExpanded,
    };

    const detected = detectHeaderRow(expanded.rows);
    const hasRowsBonus = expanded.rows.length > 2 ? 5 : 0;
    const totalScore = detected.score + hasRowsBonus;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestSheetName = name;
    }
  }

  return buildParsedResult(
    supplierId,
    fileName,
    fileSize,
    sheets,
    sheetNames,
    bestSheetName,
    undefined,
    undefined,
    isDemo
  );
}

export async function parseUploadedFile(
  supplierId: SupplierId,
  file: File
): Promise<ParsedSupplierFile> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  return parseWorkbook(supplierId, file.name, file.size, workbook, false);
}

export function reparseSupplierFile(
  existing: ParsedSupplierFile,
  options: {
    selectedSheet?: string;
    headerRowIndex?: number;
    columnMapping?: ColumnMapping;
  }
): ParsedSupplierFile {
  const sheetChanged =
    options.selectedSheet !== undefined && options.selectedSheet !== existing.selectedSheet;
  const nextSheet = options.selectedSheet ?? existing.selectedSheet;
  const nextHeaderIdx = sheetChanged
    ? undefined
    : options.headerRowIndex ?? existing.headerRowIndex;
  const nextMapping =
    sheetChanged || options.headerRowIndex !== undefined
      ? options.columnMapping // undefined triggers fresh auto-map
      : options.columnMapping ?? existing.columnMapping;

  return buildParsedResult(
    existing.supplierId,
    existing.fileName,
    existing.fileSize,
    existing.sheets,
    existing.sheetNames,
    nextSheet,
    nextHeaderIdx,
    nextMapping,
    existing.isDemo
  );
}
