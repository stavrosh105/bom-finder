import * as XLSX from 'xlsx';
import type { ParsedSupplierFile, SupplierId } from '../types';
import { parseWorkbook } from './excelParser';

interface DemoSheetDef {
  fileName: string;
  sheetName: string;
  aoa: (string | number)[][];
  merges?: XLSX.Range[];
}

const DEMO_DEFINITIONS: Record<SupplierId, DemoSheetDef> = {
  SIRICOM: {
    fileName: 'SIRICOM_RFQ_2026_Dec.xlsx',
    sheetName: 'Quotation',
    aoa: [
      ['SIRICOM ELECTRONIC COMPONENTS PVT. LTD. — COMMERCIAL QUOTATION', '', '', '', '', ''],
      ['RFQ Ref: SC-2026-8841   |   Currency: INR   |   Validity: 30 Days', '', '', '', '', ''],
      ['', '', '', '', '', ''],
      ['Sl No', 'Part Number', 'Make', 'Req Qty', 'Unit Rate (INR)', 'Stock Avail'],
      [1, 'GRM188R71H104KA93D', 'Murata', 1000, '₹1.35', 25000],
      [2, 'RC0603FR-0710KL', '', 2000, 0.48, 80000], // Missing optional MFR
      [3, '1N4148W', 'Vishay', 500, 2.85, 12000],
      [4, 'BSS138', 'onsemi', 300, 3.9, 15000],
      [5, 'LM358DR', 'Texas Instruments', 250, 10.5, 4500], // MFR conflict vs TI
      [6, 'NE555P', 'Texas Instruments', 200, 8.2, 6000], // Price tie with SUPREME
      [7, 'AMS1117-3.3', 'AMS', 300, 9.4, 18000], // MFR conflict vs Advanced Monolithic
      [8, 'ADS1115IDGSR', 'Texas Instruments', 40, 178.0, 400],
      [9, 'DRV8825PWP', 'Texas Instruments', 60, 142.5, 650],
      [10, '  STM32F407VGT6 ', 'STMicroelectronics', 50, 495.0, 220], // Leading/trailing whitespace
      [11, 'ESP32-WROOM-32E', 'Espressif', 100, 276.0, 1200],
      ['', '', '', '', '', ''],
      ['Terms & Conditions: GST 18% extra. Delivery ex-works Bengaluru.', '', '', '', '', ''],
      ['Authorized Signatory — SIRICOM Sales Desk', '', '', '', '', ''],
    ],
  },
  SUPREME: {
    fileName: 'SUPREME_Quote_Dec2026.xlsx',
    sheetName: 'PriceList',
    aoa: [
      ['SUPREME MICROTECH DISTRIBUTIONS', '', '', '', '', '', ''],
      ['', '', '', '', '', '', ''],
      ['MPN', 'Manufacturer', 'Order Qty', 'Quoted Price', 'MOQ', 'Lead Time', 'Remarks'],
      ['GRM188R71H104KA93D', 'Murata', 1000, 'Rs. 1.42', 1000, '2 wks', 'In stock'],
      ['RC0603FR-0710KL', 'Yageo', 2000, 'Rs. 0.52', 1000, '1 wk', 'Tape & Reel'],
      ['1N4148W', 'Vishay', 500, 'Rs. 3.05', 500, '2 wks', 'RoHS'],
      ['BSS138', 'onsemi', 300, 'Rs. 4.15', 300, '2 wks', ''],
      ['LM358DR', 'TI', 250, 'Rs. 11.20', 100, '3 wks', 'Factory pack'], // MFR alias conflict
      ['NE555P', 'TI', 200, 'Rs. 8.20', 50, '1 wk', 'Ready stock'], // Price tie with SIRICOM
      ['AMS1117-3.3', 'Advanced Monolithic', 300, 'Rs. 9.10', 100, '2 wks', ''], // MFR conflict
      ['ADS1115IDGSR', 'TI', 40, 'Rs. 184.00', 25, '3 wks', ''],
      ['DRV8825PWP', 'TI', 60, 'TBA', 20, '4 wks', 'Check allocation'], // Invalid text price
      ['STM32F407VGT6', 'STMicroelectronics', 100, 'Rs. 510.00', 10, '3 wks', 'Tray'], // QTY mismatch (100 vs 50)
      ['ESP32-WROOM-32E', 'Espressif', 100, 'Rs. 292.00', 10, '2 wks', 'Reel lot A'], // Duplicate 1
      ['ESP32-WROOM-32E', 'Espressif', 100, 'Rs. 272.00', 10, '3 wks', 'Promo lot B'], // Duplicate 2 (lower wins!)
      ['', '', '', '', '', '', ''],
      ['Subtotal / GST excluded. Payment Terms: 30 days net.', '', '', '', '', '', ''],
    ],
  },
  JNG: {
    fileName: 'JNG_Component_Offer.xlsx',
    sheetName: 'Offer',
    aoa: [
      ['JNG SEMICONDUCTORS INDIA', '', '', '', ''],
      ['Item Code', 'Brand', 'Quantity', 'Basic Rate', 'SPQ'],
      ['GRM188R71H104KA93D', 'Murata', 1000, 1.5, 4000],
      ['RC0603FR-0710KL', 'Yageo', 2000, 0.54, 5000],
      ['1N4148W', 'Vishay', 500, 2.65, 3000], // JNG wins
      ['BSS138', 'onsemi', 300, 3.72, 3000], // JNG wins
      ['LM358DR', 'Texas Instruments', 250, 9.95, 2500], // JNG wins
      ['NE555P', 'Texas Instruments', 200, 8.9, 1000],
      ['AMS1117-3.3', 'AMS', 300, 9.75, 2500],
      ['ADS1115IDGSR', 'Texas Instruments', 40, 189.0, 2500],
      ['DRV8825PWP', 'Texas Instruments', 60, 148.0, 2000],
      ['ATMEGA328P-PU', 'Microchip', 80, 205.0, 14], // Single-source MPN
      ['STM32F407VGT6', 'STMicroelectronics', 50, 528.0, 90],
      ['ESP32-WROOM-32E', 'Espressif', 100, 285.0, 650],
      ['Grand Total note: Prices subject to stock prior to sale.', '', '', '', ''],
    ],
  },
  'ONLINE SUPPLIER BOM': {
    fileName: 'ONLINE_BOM_Comparison_Export.xlsx',
    sheetName: 'OnlineQuotes',
    aoa: [
      ['ONLINE DISTRIBUTOR BOM EXPORT', '', '', '', '', ''],
      ['Generated locally from web carts — INR landed estimate', '', '', '', '', ''],
      ['Online Portal', 'Mfr PN', 'OEM', 'BOM Qty', 'Unit Price (INR)', 'Avail Stock'],
      ['Element14', 'GRM188R71H104KA93D', 'Murata', 1000, 1.28, 48500], // Element14 wins
      ['Mouser', 'RC0603FR-0710KL', 'Yageo', 2000, 0.44, 250000], // Mouser wins
      ['DigiKey', '1N4148W', 'Vishay', 500, 2.95, 62000],
      ['Element14', 'BSS138', 'onsemi', 300, 4.05, 75000],
      ['Mouser', 'LM358DR', 'Texas Instruments', 250, 10.8, 38000],
      ['DigiKey', 'NE555P', 'Texas Instruments', 200, 8.65, 42000],
      ['Element14', 'AMS1117-3.3', 'AMS', 300, 8.75, 54000], // Element14 wins
      ['DigiKey', 'ADS1115IDGSR', 'Texas Instruments', 40, 169.5, 14800], // DigiKey wins
      ['Mouser', 'DRV8825PWP', 'Texas Instruments', 60, 138.0, 8200], // Mouser wins
      ['Mouser', 'STM32F407VGT6', 'STMicroelectronics', 50, 489.0, 5200], // Mouser wins
      ['DigiKey', 'ESP32-WROOM-32E', 'Espressif', 100, 268.0, 18400], // DigiKey wins
      ['', '', '', '', '', ''],
      ['Remarks: Online cart pricing excludes import handling fee.', '', '', '', '', ''],
    ],
  },
};

function buildWorkbookFromDef(def: DemoSheetDef): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(def.aoa);
  if (def.merges) {
    ws['!merges'] = def.merges;
  }
  XLSX.utils.book_append_sheet(wb, ws, def.sheetName);

  // Add a secondary cover/notes sheet so multi-sheet auto-selection is actively exercised
  const notesWs = XLSX.utils.aoa_to_sheet([
    ['Quotation Summary Cover'],
    ['Generated for QuoteCompare demo'],
    ['Valid for 30 days from date of issue'],
  ]);
  XLSX.utils.book_append_sheet(wb, notesWs, 'CoverNotes');
  return wb;
}

export function loadAllDemoSupplierFiles(): Record<SupplierId, ParsedSupplierFile> {
  const result = {} as Record<SupplierId, ParsedSupplierFile>;
  (Object.keys(DEMO_DEFINITIONS) as SupplierId[]).forEach((supId) => {
    const def = DEMO_DEFINITIONS[supId];
    const wb = buildWorkbookFromDef(def);
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    result[supId] = parseWorkbook(supId, def.fileName, out.byteLength, wb, true);
  });
  return result;
}

export function downloadSupplierTemplate(supplierId: SupplierId): void {
  const def = DEMO_DEFINITIONS[supplierId];
  const wb = buildWorkbookFromDef(def);
  XLSX.writeFile(wb, `${supplierId.replace(/\s+/g, '_')}_Template.xlsx`);
}
