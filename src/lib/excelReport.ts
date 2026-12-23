import ExcelJS from 'exceljs';
import type { AlternateFinderResult, ComparisonResult } from '../types';
import { naturalCompare } from './format';

const NAVY_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F2942' },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

const GREEN_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFDCFCE7' },
};

const AMBER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEF3C7' },
};

const RED_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEE2E2' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 11,
  bold: true,
  color: { argb: 'FFFFFFFF' },
};

const BODY_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  color: { argb: 'FF0F172A' },
};

const INR_FORMAT = '"₹"#,##0.00';

function styleHeaderRow(row: ExcelJS.Row, colCount: number): void {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = NAVY_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function autoFitColumns(ws: ExcelJS.Worksheet, minWidth = 10, maxWidth = 42): void {
  ws.columns.forEach((col) => {
    let maxLen = minWidth;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const val = cell.value;
      let str = '';
      if (val && typeof val === 'object' && 'text' in val) {
        str = String((val as { text: string }).text);
      } else if (val !== null && val !== undefined) {
        str = String(val);
      }
      // Skip very long merged banner rows from inflating col 1
      if (str.length > 90 && Number(cell.row) === 1) return;
      maxLen = Math.max(maxLen, Math.min(maxWidth, str.length + 3));
    });
    col.width = maxLen;
  });
}

function configureLandscapePrint(ws: ExcelJS.Worksheet): void {
  ws.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9, // A4
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };
}

export async function exportComparisonWorkbook(
  comparison: ComparisonResult,
  alternates: AlternateFinderResult
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QuoteCompare';
  wb.created = new Date();

  const sortedRows = [...comparison.rows].sort((a, b) =>
    naturalCompare(a.mpnDisplay, b.mpnDisplay)
  );

  // =========================================================
  // SHEET 1: FINAL_REPORT
  // =========================================================
  const ws1 = wb.addWorksheet('FINAL_REPORT', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const s1Headers = ['MPN', 'MFR', 'QTY', 'SUPPLIER', 'UNIT PRICE'];
  const s1HeadRow = ws1.addRow(s1Headers);
  styleHeaderRow(s1HeadRow, s1Headers.length);

  sortedRows.forEach((r, idx) => {
    const qtyVal = r.qtyDiffers ? r.qtySummary : r.qty ?? '—';
    const row = ws1.addRow([
      r.mpnDisplay,
      r.mfr || '—',
      qtyVal,
      r.recommendedSupplier,
      r.lowestUnitPrice !== null ? r.lowestUnitPrice : 'N/A',
    ]);
    row.height = 20;

    for (let c = 1; c <= 5; c++) {
      const cell = row.getCell(c);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 5 ? 'right' : c === 3 ? 'center' : 'left',
      };
    }

    if (r.lowestUnitPrice !== null) {
      row.getCell(5).numFmt = INR_FORMAT;
    }

    // Highlight status on Supplier & Price cells
    if (r.status === 'RECOMMENDED') {
      row.getCell(4).fill = GREEN_FILL;
      row.getCell(4).font = { ...BODY_FONT, bold: true, color: { argb: 'FF166534' } };
      row.getCell(5).fill = GREEN_FILL;
      row.getCell(5).font = { ...BODY_FONT, bold: true, color: { argb: 'FF166534' } };
    } else if (r.status === 'PRICE_TIE') {
      row.getCell(4).fill = AMBER_FILL;
      row.getCell(4).font = { ...BODY_FONT, bold: true, color: { argb: 'FF92400E' } };
      row.getCell(5).fill = AMBER_FILL;
    } else {
      row.getCell(4).fill = RED_FILL;
      row.getCell(4).font = { ...BODY_FONT, bold: true, color: { argb: 'FF991B1B' } };
      row.getCell(5).fill = RED_FILL;
    }

    if (r.qtyDiffers) {
      row.getCell(3).fill = AMBER_FILL;
      row.getCell(3).font = { ...BODY_FONT, color: { argb: 'FF92400E' } };
    }
  });

  ws1.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, sortedRows.length + 1), column: s1Headers.length },
  };
  autoFitColumns(ws1, 14, 48);
  configureLandscapePrint(ws1);

  // =========================================================
  // SHEET 2: SUPPLIER_COMPARISON
  // =========================================================
  const ws2 = wb.addWorksheet('SUPPLIER_COMPARISON', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const s2Headers = [
    'MPN',
    'MFR',
    'QTY',
    'SIRICOM UNIT PRICE',
    'SUPREME UNIT PRICE',
    'JNG UNIT PRICE',
    'ONLINE SUPPLIER BOM UNIT PRICE',
    'RECOMMENDED SUPPLIER',
    'LOWEST UNIT PRICE',
  ];
  const s2HeadRow = ws2.addRow(s2Headers);
  styleHeaderRow(s2HeadRow, s2Headers.length);

  const slotKeys: Array<'SIRICOM' | 'SUPREME' | 'JNG' | 'ONLINE SUPPLIER BOM'> = [
    'SIRICOM',
    'SUPREME',
    'JNG',
    'ONLINE SUPPLIER BOM',
  ];

  sortedRows.forEach((r, idx) => {
    const qtyVal = r.qtyDiffers ? r.qtySummary : r.qty ?? '—';
    const priceVals = slotKeys.map((sk) => {
      const s = r.suppliers[sk];
      if (!s.quoted || s.unitPrice === null) return 'N/A';
      return s.unitPrice;
    });

    const row = ws2.addRow([
      r.mpnDisplay,
      r.mfr || '—',
      qtyVal,
      ...priceVals,
      r.recommendedSupplier,
      r.lowestUnitPrice !== null ? r.lowestUnitPrice : 'N/A',
    ]);
    row.height = 20;

    for (let c = 1; c <= s2Headers.length; c++) {
      const cell = row.getCell(c);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
      cell.alignment = {
        vertical: 'middle',
        horizontal: c >= 4 && c <= 7 || c === 9 ? 'right' : c === 3 ? 'center' : 'left',
      };
    }

    // Supplier price columns (4..7)
    slotKeys.forEach((sk, sIdx) => {
      const colNum = 4 + sIdx;
      const s = r.suppliers[sk];
      const cell = row.getCell(colNum);
      if (s.unitPrice !== null) {
        cell.numFmt = INR_FORMAT;
      }
      if (s.isLowest) {
        cell.fill = r.status === 'PRICE_TIE' ? AMBER_FILL : GREEN_FILL;
        cell.font = {
          ...BODY_FONT,
          bold: true,
          color: { argb: r.status === 'PRICE_TIE' ? 'FF92400E' : 'FF166534' },
        };
      }
    });

    // Recommended & Lowest columns
    if (r.lowestUnitPrice !== null) {
      row.getCell(9).numFmt = INR_FORMAT;
    }
    if (r.status === 'RECOMMENDED') {
      row.getCell(8).fill = GREEN_FILL;
      row.getCell(8).font = { ...BODY_FONT, bold: true, color: { argb: 'FF166534' } };
    } else if (r.status === 'PRICE_TIE') {
      row.getCell(8).fill = AMBER_FILL;
      row.getCell(8).font = { ...BODY_FONT, bold: true, color: { argb: 'FF92400E' } };
    } else {
      row.getCell(8).fill = RED_FILL;
      row.getCell(8).font = { ...BODY_FONT, bold: true, color: { argb: 'FF991B1B' } };
    }
  });

  ws2.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, sortedRows.length + 1), column: s2Headers.length },
  };
  autoFitColumns(ws2, 13, 44);
  configureLandscapePrint(ws2);

  // =========================================================
  // SHEET 3: ALTERNATE_MPNS (24 exact columns)
  // =========================================================
  const ws3 = wb.addWorksheet('ALTERNATE_MPNS', {
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  const s3Headers = [
    'SNo',
    'Original MPN',
    'Original MFR',
    'Alternate MPN',
    'Alternate MFR',
    'Match %',
    'Package',
    'Dimensions (LxWxH)',
    'Pins',
    'Key electrical specs',
    'Differences',
    'Stock',
    'MOQ',
    'SPQ',
    'Lead Time',
    'Unit Price',
    'Price vs Original %',
    'Lifecycle',
    'EOL',
    'Supplier',
    'Authorized Distributor',
    'Country of Origin',
    'PCN/Capacity/Traceability (manual)',
    'Datasheet link',
  ];

  // Row 1: merged amber disclaimer banner
  ws3.mergeCells(1, 1, 1, s3Headers.length);
  const bannerCell = ws3.getCell(1, 1);
  bannerCell.value = `⚠ ${alternates.rulesUsed.disclaimerText}  |  ${alternates.rulesUsed.manualVerificationText}`;
  bannerCell.fill = AMBER_FILL;
  bannerCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF92400E' } };
  bannerCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws3.getRow(1).height = 24;

  // Row 2: Frozen headers
  const s3HeadRow = ws3.addRow(s3Headers);
  styleHeaderRow(s3HeadRow, s3Headers.length);

  alternates.rows.forEach((m, idx) => {
    const a = m.alternate;
    const row = ws3.addRow([
      m.sno,
      m.originalMpn,
      m.originalMfr,
      a.mpn,
      a.mfr,
      m.matchScore / 100, // Excel percentage format
      a.mechanical.package,
      m.dimensionsLabel,
      a.mechanical.pins,
      m.keyElectricalSpecs,
      m.differences.length > 0 ? m.differences.join('; ') : 'Drop-in match',
      a.stock,
      a.moq,
      a.spq,
      a.leadTime,
      a.unitPrice,
      m.priceDiffPct / 100, // Excel percentage format
      a.lifecycleStatus,
      a.eolDate,
      a.supplier,
      a.authorizedDistributor,
      a.countryOfOrigin,
      alternates.rulesUsed.manualVerificationText,
      { text: 'Datasheet', hyperlink: a.datasheetUrl },
    ]);
    row.height = 20;

    for (let c = 1; c <= s3Headers.length; c++) {
      const cell = row.getCell(c);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          c === 1 || c === 6 || c === 9 || c === 12 || c === 13 || c === 14 || c === 17 || c === 18
            ? 'center'
            : c === 16
            ? 'right'
            : 'left',
      };
    }

    // Match % color coding (col 6)
    const matchCell = row.getCell(6);
    matchCell.numFmt = '0.0%';
    if (m.matchScore >= 90) {
      matchCell.fill = GREEN_FILL;
      matchCell.font = { ...BODY_FONT, bold: true, color: { argb: 'FF166534' } };
    } else if (m.matchScore >= 70) {
      matchCell.fill = AMBER_FILL;
      matchCell.font = { ...BODY_FONT, bold: true, color: { argb: 'FF92400E' } };
    } else {
      matchCell.fill = RED_FILL;
      matchCell.font = { ...BODY_FONT, bold: true, color: { argb: 'FF991B1B' } };
    }

    // Stock, MOQ, SPQ number formats
    row.getCell(12).numFmt = '#,##0';
    row.getCell(13).numFmt = '#,##0';
    row.getCell(14).numFmt = '#,##0';

    // Unit Price (col 16)
    row.getCell(16).numFmt = INR_FORMAT;

    // Price vs Original % (col 17)
    const pricePctCell = row.getCell(17);
    pricePctCell.numFmt = '+0.0%;-0.0%;0.0%';
    if (m.priceDiffPct <= 0) {
      pricePctCell.fill = GREEN_FILL;
      pricePctCell.font = { ...BODY_FONT, bold: true, color: { argb: 'FF166534' } };
    }

    // Lifecycle (col 18)
    const lifeCell = row.getCell(18);
    if (a.lifecycleStatus === 'NRND') {
      lifeCell.fill = AMBER_FILL;
      lifeCell.font = { ...BODY_FONT, bold: true, color: { argb: 'FF92400E' } };
    } else if (a.lifecycleStatus === 'Active') {
      lifeCell.fill = GREEN_FILL;
      lifeCell.font = { ...BODY_FONT, bold: true, color: { argb: 'FF166534' } };
    }

    // Datasheet hyperlink styling (col 24)
    const linkCell = row.getCell(24);
    linkCell.font = { ...BODY_FONT, color: { argb: 'FF1D4ED8' }, underline: true };
  });

  ws3.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: Math.max(2, alternates.rows.length + 2), column: s3Headers.length },
  };
  autoFitColumns(ws3, 10, 38);
  ws3.getColumn(1).width = 6;
  ws3.getColumn(10).width = 34;
  ws3.getColumn(11).width = 34;
  ws3.getColumn(23).width = 36;
  configureLandscapePrint(ws3);

  // Trigger browser download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'FINAL_SUPPLIER_PRICE_COMPARISON_REPORT.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
