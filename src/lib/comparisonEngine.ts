import {
  SUPPLIER_IDS,
  type ComparisonResult,
  type ComparisonRow,
  type ComparisonSummary,
  type ParsedQuoteRow,
  type ParsedSupplierFile,
  type SupplierId,
  type SupplierSlotComparison,
  type ValidationIssue,
} from '../types';
import { formatINR, naturalCompare, normalizeMfrKey } from './format';

const TIE_EPSILON = 1e-6;

export function runComparison(
  files: Partial<Record<SupplierId, ParsedSupplierFile>>
): ComparisonResult {
  const uploadedSuppliers = SUPPLIER_IDS.filter((id) => Boolean(files[id]));
  const allIssues: ValidationIssue[] = [];

  // 1. Collect file-level parsing issues
  for (const supId of uploadedSuppliers) {
    const file = files[supId];
    if (file) {
      allIssues.push(...file.issues);
    }
  }

  // 2. Group all rows by mpnKey
  const groups = new Map<
    string,
    {
      mpnKey: string;
      originals: Set<string>;
      bySupplier: Record<SupplierId, ParsedQuoteRow[]>;
    }
  >();

  for (const supId of uploadedSuppliers) {
    const file = files[supId];
    if (!file) continue;
    for (const row of file.rows) {
      let g = groups.get(row.mpnKey);
      if (!g) {
        g = {
          mpnKey: row.mpnKey,
          originals: new Set<string>(),
          bySupplier: {
            SIRICOM: [],
            SUPREME: [],
            JNG: [],
            'ONLINE SUPPLIER BOM': [],
          },
        };
        groups.set(row.mpnKey, g);
      }
      g.originals.add(row.mpnOriginal);
      g.bySupplier[supId].push(row);
    }
  }

  const comparisonRows: ComparisonRow[] = [];
  const winCounts: Record<SupplierId, number> = {
    SIRICOM: 0,
    SUPREME: 0,
    JNG: 0,
    'ONLINE SUPPLIER BOM': 0,
  };
  const discoveredOnlineDistributors = new Set<string>();

  let singleSourceCount = 0;
  let matchedTwoPlusCount = 0;
  let matchedAllUploadedCount = 0;
  let recommendedCount = 0;
  let priceTieCount = 0;
  let qtyDiffCount = 0;
  let missingPriceCount = 0;
  let duplicateMpnCount = 0;
  let mfrConflictCount = 0;
  let recommendedTotalValue = 0;
  let matchedValueRowCount = 0;
  let savingsVsHighest = 0;

  const sortedKeys = Array.from(groups.keys()).sort(naturalCompare);

  for (const mpnKey of sortedKeys) {
    const g = groups.get(mpnKey)!;
    const rowIssues: ValidationIssue[] = [];

    // Collect relevant file-level issues matching this MPN
    for (const issue of allIssues) {
      if (issue.mpn === mpnKey) {
        rowIssues.push(issue);
      }
    }

    const originalList = Array.from(g.originals);
    const mpnDisplay = mpnKey;
    const hasCaseVariation = originalList.length > 1;
    if (hasCaseVariation) {
      const issue: ValidationIssue = {
        id: `cmp-case-${mpnKey}`,
        severity: 'info',
        code: 'MPN_CASE_VARIATION',
        source: 'Cross-Supplier Comparison',
        mpn: mpnKey,
        message: `MPN formatting/casing variation detected: ${originalList.map((s) => `"${s}"`).join(', ')}. Matched under "${mpnKey}".`,
      };
      allIssues.push(issue);
      rowIssues.push(issue);
    }

    const suppliersMap = {} as Record<SupplierId, SupplierSlotComparison>;
    let quotedSupplierCount = 0;
    let validPriceSupplierCount = 0;
    let hasDuplicate = false;
    let hasInvalidData = false;

    const validSlotEntries: Array<{
      slotId: SupplierId;
      price: number;
      displayName: string;
    }> = [];
    const mfrSet = new Map<string, string>(); // normalized -> first display string
    const qtyEntries: Array<{ slotId: SupplierId; qty: number }> = [];

    for (const supId of SUPPLIER_IDS) {
      const recs = g.bySupplier[supId];
      if (recs.length === 0) {
        suppliersMap[supId] = {
          supplierId: supId,
          quoted: false,
          records: [],
          selectedRecord: null,
          hasDuplicate: false,
          unitPrice: null,
          qty: null,
          mfr: '',
          displaySupplier: supId,
          isLowest: false,
          isValidPrice: false,
        };
        if (uploadedSuppliers.includes(supId)) {
          const missIssue: ValidationIssue = {
            id: `cmp-miss-${mpnKey}-${supId}`,
            severity: 'info',
            code: 'MISSING_SUPPLIER_QUOTE',
            source: 'Cross-Supplier Comparison',
            mpn: mpnKey,
            message: `${mpnKey} was not quoted by ${supId}.`,
          };
          allIssues.push(missIssue);
          rowIssues.push(missIssue);
        }
        continue;
      }

      quotedSupplierCount++;
      const slotHasDup = recs.length > 1;
      if (slotHasDup) hasDuplicate = true;

      // Pick lowest valid positive unit price record within this supplier slot
      const validPriceRecs = recs.filter(
        (r) => r.unitPrice !== null && Number.isFinite(r.unitPrice) && r.unitPrice > 0
      );
      let selected: ParsedQuoteRow;
      if (validPriceRecs.length > 0) {
        selected = validPriceRecs.reduce((best, curr) =>
          (curr.unitPrice ?? Infinity) < (best.unitPrice ?? Infinity) ? curr : best
        );
        validPriceSupplierCount++;
        validSlotEntries.push({
          slotId: supId,
          price: selected.unitPrice!,
          displayName: selected.displaySupplier,
        });
      } else {
        selected = recs[0];
        hasInvalidData = true;
      }

      if (recs.some((r) => r.priceInvalid || r.qtyInvalid)) {
        hasInvalidData = true;
      }

      if (supId === 'ONLINE SUPPLIER BOM' && selected.portalSupplier) {
        discoveredOnlineDistributors.add(selected.portalSupplier);
      }

      if (selected.mfr && selected.mfr.trim()) {
        const nk = normalizeMfrKey(selected.mfr);
        if (nk && !mfrSet.has(nk)) {
          mfrSet.set(nk, selected.mfr.trim());
        }
      }

      if (selected.qty !== null && selected.qty > 0) {
        qtyEntries.push({ slotId: supId, qty: selected.qty });
      }

      suppliersMap[supId] = {
        supplierId: supId,
        quoted: true,
        records: recs,
        selectedRecord: selected,
        hasDuplicate: slotHasDup,
        unitPrice: selected.unitPrice,
        qty: selected.qty,
        mfr: selected.mfr,
        displaySupplier: selected.displaySupplier,
        isLowest: false,
        isValidPrice: selected.unitPrice !== null && selected.unitPrice > 0,
      };
    }

    if (hasDuplicate) duplicateMpnCount++;
    if (quotedSupplierCount === 1) singleSourceCount++;
    if (quotedSupplierCount >= 2) matchedTwoPlusCount++;
    if (uploadedSuppliers.length > 0 && quotedSupplierCount === uploadedSuppliers.length) {
      matchedAllUploadedCount++;
    }

    // MFR conflict detection (missing optional MFR is never flagged!)
    const mfrValues = Array.from(mfrSet.values());
    const hasMfrConflict = mfrValues.length > 1;
    if (hasMfrConflict) {
      mfrConflictCount++;
      const issue: ValidationIssue = {
        id: `cmp-mfr-${mpnKey}`,
        severity: 'warning',
        code: 'CONFLICTING_MFR',
        source: 'Cross-Supplier Comparison',
        mpn: mpnKey,
        message: `Manufacturer name differs across suppliers for ${mpnKey}: ${mfrValues.join(' vs ')}.`,
      };
      allIssues.push(issue);
      rowIssues.push(issue);
    }

    // QTY comparison (informational only — ignored for lowest price selection)
    const distinctQtys = new Set(qtyEntries.map((e) => e.qty));
    const qtyDiffers = distinctQtys.size > 1;
    let primaryQty: number | null = null;
    let qtySummary = '—';

    if (qtyDiffers) {
      qtyDiffCount++;
      const breakdown = qtyEntries.map((e) => `${e.slotId}: ${e.qty}`).join(' | ');
      qtySummary = `Differs (${breakdown})`;
      primaryQty = qtyEntries[0]?.qty ?? null;
      const issue: ValidationIssue = {
        id: `cmp-qty-${mpnKey}`,
        severity: 'info',
        code: 'QTY_MISMATCH',
        source: 'Cross-Supplier Comparison',
        mpn: mpnKey,
        message: `QTY mismatch for ${mpnKey} (ignored for unit price recommendation): ${breakdown}.`,
      };
      allIssues.push(issue);
      rowIssues.push(issue);
    } else if (qtyEntries.length > 0) {
      primaryQty = qtyEntries[0].qty;
      qtySummary = String(primaryQty);
    }

    // Pure lowest-unit-price determination
    let status: ComparisonRow['status'] = 'MISSING_PRICE';
    let recommendedSupplier = 'NO VALID PRICE';
    let recommendedSlot: ComparisonRow['recommendedSlot'] = 'NONE';
    let tiedSuppliers: string[] = [];
    let lowestUnitPrice: number | null = null;
    let highestUnitPrice: number | null = null;
    let savingsPerUnit = 0;
    let reason = 'No valid positive unit price found across uploaded suppliers.';

    if (validSlotEntries.length > 0) {
      lowestUnitPrice = Math.min(...validSlotEntries.map((e) => e.price));
      highestUnitPrice = Math.max(...validSlotEntries.map((e) => e.price));
      savingsPerUnit = Math.max(0, highestUnitPrice - lowestUnitPrice);

      const winners = validSlotEntries.filter(
        (e) => Math.abs(e.price - lowestUnitPrice!) <= TIE_EPSILON
      );

      for (const w of winners) {
        suppliersMap[w.slotId].isLowest = true;
      }

      if (winners.length === 1) {
        const w = winners[0];
        status = 'RECOMMENDED';
        recommendedSupplier = w.displayName;
        recommendedSlot = w.slotId;
        winCounts[w.slotId]++;
        recommendedCount++;
        reason =
          validSlotEntries.length === 1
            ? `Single valid quote available from ${w.displayName} at ${formatINR(w.price)}.`
            : `Lowest unit price across ${validSlotEntries.length} valid quotes (${formatINR(w.price)} vs highest ${formatINR(highestUnitPrice)}).`;
        if (qtyDiffers) {
          reason += ' QTY difference ignored per unit-price rule.';
        }
      } else {
        status = 'PRICE_TIE';
        tiedSuppliers = winners.map((w) => w.displayName);
        recommendedSupplier = `PRICE TIE – MULTIPLE SUPPLIERS (${tiedSuppliers.join(' / ')})`;
        recommendedSlot = 'MULTIPLE';
        priceTieCount++;
        reason = `${winners.length} suppliers tied at the lowest unit price of ${formatINR(lowestUnitPrice)} (${tiedSuppliers.join(', ')}).`;
        const issue: ValidationIssue = {
          id: `cmp-tie-${mpnKey}`,
          severity: 'warning',
          code: 'PRICE_TIE',
          source: 'Cross-Supplier Comparison',
          mpn: mpnKey,
          message: `Price tie at ${formatINR(lowestUnitPrice)} for ${mpnKey}: ${tiedSuppliers.join(' / ')}.`,
        };
        allIssues.push(issue);
        rowIssues.push(issue);
      }
    } else {
      missingPriceCount++;
      hasInvalidData = true;
    }

    // Financial totals (only include extended total for rows with non-differing qty & valid lowest price)
    let extendedTotal: number | null = null;
    let savingsTotal: number | null = null;
    if (lowestUnitPrice !== null && primaryQty !== null && !qtyDiffers) {
      extendedTotal = lowestUnitPrice * primaryQty;
      savingsTotal = savingsPerUnit * primaryQty;
      recommendedTotalValue += extendedTotal;
      savingsVsHighest += savingsTotal;
      matchedValueRowCount++;
    }

    const hasReviewFlag =
      status === 'MISSING_PRICE' ||
      status === 'PRICE_TIE' ||
      hasDuplicate ||
      hasMfrConflict ||
      hasInvalidData ||
      qtyDiffers;

    comparisonRows.push({
      mpnKey,
      mpnDisplay,
      mfr: mfrValues[0] ?? '',
      mfrValues,
      hasMfrConflict,
      qty: primaryQty,
      qtyDiffers,
      qtySummary,
      suppliers: suppliersMap,
      quotedSupplierCount,
      validPriceSupplierCount,
      status,
      recommendedSupplier,
      recommendedSlot,
      tiedSuppliers,
      lowestUnitPrice,
      highestUnitPrice,
      savingsPerUnit,
      savingsTotal,
      extendedTotal,
      reason,
      hasDuplicate,
      hasCaseVariation,
      hasInvalidData,
      hasReviewFlag,
      issues: rowIssues,
    });
  }

  const totalWins = Object.values(winCounts).reduce((a, b) => a + b, 0);
  const supplierWins = SUPPLIER_IDS.map((supId) => ({
    supplierId: supId,
    wins: winCounts[supId],
    sharePct: totalWins > 0 ? (winCounts[supId] / totalWins) * 100 : 0,
    uploaded: uploadedSuppliers.includes(supId),
  }));

  const errorCount = allIssues.filter((i) => i.severity === 'error').length;
  const warningCount = allIssues.filter((i) => i.severity === 'warning').length;
  const infoCount = allIssues.filter((i) => i.severity === 'info').length;

  const summary: ComparisonSummary = {
    totalUniqueMpns: comparisonRows.length,
    singleSourceCount,
    matchedTwoPlusCount,
    matchedAllUploadedCount,
    uploadedSupplierCount: uploadedSuppliers.length,
    recommendedCount,
    priceTieCount,
    qtyDiffCount,
    missingPriceCount,
    duplicateMpnCount,
    mfrConflictCount,
    supplierWins,
    discoveredOnlineDistributors: Array.from(discoveredOnlineDistributors).sort(naturalCompare),
    recommendedTotalValue,
    matchedValueRowCount,
    savingsVsHighest,
    errorCount,
    warningCount,
    infoCount,
  };

  return {
    rows: comparisonRows,
    summary,
    issues: allIssues,
    uploadedSuppliers,
    generatedAt: Date.now(),
  };
}
