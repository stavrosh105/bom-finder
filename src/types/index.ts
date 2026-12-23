export const SUPPLIER_IDS = [
  'SIRICOM',
  'SUPREME',
  'JNG',
  'ONLINE SUPPLIER BOM',
] as const;

export type SupplierId = (typeof SUPPLIER_IDS)[number];

export type CanonicalField = 'mpn' | 'unitPrice' | 'qty' | 'mfr' | 'supplier';

export type ColumnMapping = Record<CanonicalField, number | null>;

export interface RawSheetData {
  name: string;
  rows: string[][];
  mergedCellsExpanded: number;
}

export interface AutoFixStats {
  headerRowDetected: number; // 1-based row index
  totalColumnsScanned: number;
  columnsAutoMapped: number;
  leadingRowsSkipped: number;
  blankRowsSkipped: number;
  repeatedHeadersSkipped: number;
  footerRowsSkipped: number;
  mergedCellsExpanded: number;
  inferredFields: CanonicalField[];
}

export interface ParsedQuoteRow {
  rowNumber: number; // 1-based Excel row index
  supplierSlot: SupplierId;
  mpnOriginal: string;
  mpnKey: string;
  mfr: string;
  qty: number | null;
  qtyRaw: string;
  qtyInvalid: boolean;
  unitPrice: number | null;
  unitPriceRaw: string;
  priceInvalid: boolean;
  portalSupplier: string;
  displaySupplier: string;
  isDuplicate: boolean;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  code:
    | 'MISSING_COLUMN'
    | 'MISSING_MPN'
    | 'MISSING_QTY'
    | 'INVALID_QTY'
    | 'MISSING_UNIT_PRICE'
    | 'INVALID_PRICE'
    | 'DUPLICATE_MPN'
    | 'CONFLICTING_MFR'
    | 'MPN_CASE_VARIATION'
    | 'MISSING_SUPPLIER_QUOTE'
    | 'QTY_MISMATCH'
    | 'PRICE_TIE'
    | 'EMPTY_FILE';
  source: SupplierId | 'Cross-Supplier Comparison';
  mpn?: string;
  rowNumber?: number;
  message: string;
}

export interface ParsedSupplierFile {
  supplierId: SupplierId;
  fileName: string;
  fileSize: number;
  uploadedAt: number;
  sheetNames: string[];
  selectedSheet: string;
  sheets: Record<string, RawSheetData>;
  headerRowIndex: number; // 0-based index into sheet rows
  headers: string[];
  columnMapping: ColumnMapping;
  rows: ParsedQuoteRow[];
  stats: AutoFixStats;
  issues: ValidationIssue[];
  isDemo?: boolean;
}

export type RecommendationStatus = 'RECOMMENDED' | 'PRICE_TIE' | 'MISSING_PRICE';

export interface SupplierSlotComparison {
  supplierId: SupplierId;
  quoted: boolean;
  records: ParsedQuoteRow[];
  selectedRecord: ParsedQuoteRow | null;
  hasDuplicate: boolean;
  unitPrice: number | null;
  qty: number | null;
  mfr: string;
  displaySupplier: string;
  isLowest: boolean;
  isValidPrice: boolean;
}

export interface ComparisonRow {
  mpnKey: string;
  mpnDisplay: string;
  mfr: string;
  mfrValues: string[];
  hasMfrConflict: boolean;
  qty: number | null;
  qtyDiffers: boolean;
  qtySummary: string;
  suppliers: Record<SupplierId, SupplierSlotComparison>;
  quotedSupplierCount: number;
  validPriceSupplierCount: number;
  status: RecommendationStatus;
  recommendedSupplier: string; // actual display name (portal name if ONLINE SUPPLIER BOM)
  recommendedSlot: SupplierId | 'MULTIPLE' | 'NONE';
  tiedSuppliers: string[];
  lowestUnitPrice: number | null;
  highestUnitPrice: number | null;
  savingsPerUnit: number;
  savingsTotal: number | null;
  extendedTotal: number | null;
  reason: string;
  hasDuplicate: boolean;
  hasCaseVariation: boolean;
  hasInvalidData: boolean;
  hasReviewFlag: boolean;
  issues: ValidationIssue[];
}

export interface SupplierWinStat {
  supplierId: SupplierId;
  wins: number;
  sharePct: number;
  uploaded: boolean;
}

export interface ComparisonSummary {
  totalUniqueMpns: number;
  singleSourceCount: number;
  matchedTwoPlusCount: number;
  matchedAllUploadedCount: number;
  uploadedSupplierCount: number;
  recommendedCount: number;
  priceTieCount: number;
  qtyDiffCount: number;
  missingPriceCount: number;
  duplicateMpnCount: number;
  mfrConflictCount: number;
  supplierWins: SupplierWinStat[];
  discoveredOnlineDistributors: string[];
  recommendedTotalValue: number;
  matchedValueRowCount: number;
  savingsVsHighest: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
}

export interface ComparisonResult {
  rows: ComparisonRow[];
  summary: ComparisonSummary;
  issues: ValidationIssue[];
  uploadedSuppliers: SupplierId[];
  generatedAt: number;
}

// Alternate MPN Finder types
export type ComponentCategory =
  | 'capacitor'
  | 'resistor'
  | 'diode'
  | 'transistor'
  | 'ic'
  | 'mcu'
  | 'module';

export type RuleDirection = 'match' | 'gte' | 'lte' | 'range_contains';

export interface ParameterRule {
  key: string;
  label: string;
  direction: RuleDirection;
  unit?: string;
  weight: number;
  required: boolean;
}

export interface MechanicalRules {
  dimensionToleranceMm: number;
  mustMatch: string[];
  weights: {
    package: number;
    lengthMm: number;
    widthMm: number;
    heightMm: number;
    pins: number;
    pinPitchMm: number;
    pinShape: number;
    pinSizeMm: number;
    mountingType: number;
  };
}

export interface MatchingRules {
  disclaimerText: string;
  manualVerificationText: string;
  maxAlternatesPerMpn: number;
  excludeLifecycles: string[];
  flagLifecycles: string[];
  mechanical: MechanicalRules;
  categories: Record<ComponentCategory, ParameterRule[]>;
}

export interface CatalogMechanical {
  package: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  pins: number;
  pinPitchMm: number;
  pinShape: string;
  pinSizeMm: number;
  mountingType: string;
}

export interface CatalogComponent {
  mpn: string;
  mfr: string;
  category: ComponentCategory;
  description: string;
  mechanical: CatalogMechanical;
  electrical: Record<string, string | number>;
  stock: number;
  moq: number;
  spq: number;
  leadTime: string;
  unitPrice: number; // INR
  lifecycleStatus: 'Active' | 'NRND' | 'Obsolete' | 'EOL';
  eolDate: string;
  supplier: string;
  authorizedDistributor: string;
  countryOfOrigin: string;
  datasheetUrl: string;
}

export type ParameterCheckStatus = 'matched' | 'better' | 'differ' | 'missing';

export interface ParameterComparison {
  group: 'mechanical' | 'electrical';
  key: string;
  label: string;
  originalValue: string;
  alternateValue: string;
  direction: string;
  status: ParameterCheckStatus;
  earnedWeight: number;
  maxWeight: number;
  note?: string;
}

export interface AlternateMatch {
  sno: number;
  originalMpn: string;
  originalMfr: string;
  originalUnitPrice: number;
  alternate: CatalogComponent;
  matchScore: number; // 0-100
  earnedWeight: number;
  totalWeight: number;
  isNrndFlagged: boolean;
  priceDiffPct: number; // negative when alternate is cheaper
  keyElectricalSpecs: string;
  differences: string[];
  dimensionsLabel: string;
  comparisons: ParameterComparison[];
}

export interface AlternateFinderSummary {
  originalMpnsMatched: number;
  totalLowerCostAlternates: number;
  hiddenPriceGteOriginal: number;
  nrndFlaggedCount: number;
  excludedObsEolCount: number;
  unmatchedCatalogMpns: number;
}

export interface AlternateFinderResult {
  rows: AlternateMatch[];
  summary: AlternateFinderSummary;
  rulesUsed: MatchingRules;
}
