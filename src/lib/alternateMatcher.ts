import defaultRulesRaw from '../config/matchingRules.json';
import catalogRaw from '../data/referenceCatalog.json';
import type {
  AlternateFinderResult,
  AlternateMatch,
  CatalogComponent,
  ComparisonRow,
  MatchingRules,
  ParameterComparison,
  ParameterCheckStatus,
} from '../types';
import { normalizeMpnKey } from './format';

export const DEFAULT_MATCHING_RULES: MatchingRules = defaultRulesRaw as unknown as MatchingRules;
export const REFERENCE_CATALOG: CatalogComponent[] = catalogRaw as unknown as CatalogComponent[];

const catalogByKey = new Map<string, CatalogComponent>();
for (const c of REFERENCE_CATALOG) {
  catalogByKey.set(normalizeMpnKey(c.mpn), c);
}

/**
 * Parse engineering quantities with units (capacitance, resistance, frequency, memory, voltage, current, etc.)
 * into a normalized base unit for apples-to-apples comparison.
 */
function parseEngineeringValue(raw: string | number | undefined): { num: number; unitGroup: string } | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return { num: raw, unitGroup: 'scalar' };
  }
  const s = String(raw).trim();
  const match = s.match(/^([+-]?\d+(?:\.\d+)?)\s*([a-zA-ZµΩ°/%]*)/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  if (!Number.isFinite(val)) return null;
  const unit = match[2].replace('µ', 'u').replace('Ω', 'ohm').toLowerCase();

  // Capacitance -> pF
  if (unit === 'pf') return { num: val, unitGroup: 'cap' };
  if (unit === 'nf') return { num: val * 1e3, unitGroup: 'cap' };
  if (unit === 'uf') return { num: val * 1e6, unitGroup: 'cap' };
  if (unit === 'mf') return { num: val * 1e9, unitGroup: 'cap' };
  if (unit === 'f') return { num: val * 1e12, unitGroup: 'cap' };

  // Resistance -> mOhm
  if (unit === 'mohm') return { num: val, unitGroup: 'res' };
  if (unit === 'ohm' || unit === 'r') return { num: val * 1e3, unitGroup: 'res' };
  if (unit === 'kohm' || unit === 'k') return { num: val * 1e6, unitGroup: 'res' };
  if (unit === 'megohm' || unit === 'm' || unit === 'mohms') return { num: val * 1e9, unitGroup: 'res' };

  // Memory -> KB
  if (unit === 'b') return { num: val / 1024, unitGroup: 'mem' };
  if (unit === 'kb') return { num: val, unitGroup: 'mem' };
  if (unit === 'mb') return { num: val * 1024, unitGroup: 'mem' };

  // Current -> mA
  if (unit === 'ua') return { num: val * 1e-3, unitGroup: 'curr' };
  if (unit === 'ma') return { num: val, unitGroup: 'curr' };
  if (unit === 'a') return { num: val * 1e3, unitGroup: 'curr' };

  // Voltage -> V
  if (unit === 'mv') return { num: val * 1e-3, unitGroup: 'volt' };
  if (unit === 'v') return { num: val, unitGroup: 'volt' };
  if (unit === 'kv') return { num: val * 1e3, unitGroup: 'volt' };

  // Power -> W
  if (unit === 'mw') return { num: val * 1e-3, unitGroup: 'pwr' };
  if (unit === 'w') return { num: val, unitGroup: 'pwr' };

  // Frequency -> MHz
  if (unit === 'khz') return { num: val * 1e-3, unitGroup: 'freq' };
  if (unit === 'mhz') return { num: val, unitGroup: 'freq' };
  if (unit === 'ghz') return { num: val * 1e3, unitGroup: 'freq' };

  return { num: val, unitGroup: unit || 'scalar' };
}

function parseRange(raw: string | number | undefined): { min: number; max: number } | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw)
    .replace(/°C|°F|V|A|Hz/gi, '')
    .replace(/\u2013|\u2014/g, '-')
    .trim();
  const match = s.match(/^([+-]?\d+(?:\.\d+)?)\s*(?:to|~|\.{2,}|\s-\s)\s*([+-]?\d+(?:\.\d+)?)$/i);
  if (!match) return null;
  const min = parseFloat(match[1]);
  const max = parseFloat(match[2]);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { min: Math.min(min, max), max: Math.max(min, max) };
}

function normalizeResistanceUnit(raw: string | number | undefined): { num: number; unitGroup: string } | null {
  if (typeof raw === 'string' && /MOhm/i.test(raw)) {
    const num = parseFloat(raw);
    if (Number.isFinite(num)) return { num: num * 1e9, unitGroup: 'res' };
  }
  return parseEngineeringValue(raw);
}

function compareParameterValues(
  origRaw: string | number | undefined,
  altRaw: string | number | undefined,
  direction: 'match' | 'gte' | 'lte' | 'range_contains'
): { status: ParameterCheckStatus; note?: string } {
  const missingOrig = origRaw === undefined || origRaw === null || String(origRaw).trim() === '';
  const missingAlt = altRaw === undefined || altRaw === null || String(altRaw).trim() === '';
  if (missingOrig || missingAlt) {
    return { status: 'missing', note: missingOrig ? 'Missing in original spec' : 'Missing in alternate spec' };
  }

  if (direction === 'range_contains') {
    const origRange = parseRange(origRaw);
    const altRange = parseRange(altRaw);
    if (!origRange || !altRange) {
      return String(origRaw).trim().toLowerCase() === String(altRaw).trim().toLowerCase()
        ? { status: 'matched' }
        : { status: 'differ' };
    }
    const covers = altRange.min <= origRange.min + 1e-6 && altRange.max >= origRange.max - 1e-6;
    if (covers) {
      const strictlyWider = altRange.min < origRange.min - 1e-6 || altRange.max > origRange.max + 1e-6;
      return strictlyWider
        ? { status: 'better', note: 'Wider operating range' }
        : { status: 'matched' };
    }
    return { status: 'differ', note: `Narrower range (${altRaw} vs ${origRaw})` };
  }

  const origEng = normalizeResistanceUnit(origRaw);
  const altEng = normalizeResistanceUnit(altRaw);

  if (origEng && altEng && origEng.unitGroup === altEng.unitGroup) {
    const eps = Math.max(1e-9, Math.abs(origEng.num) * 1e-6);
    if (direction === 'match') {
      return Math.abs(origEng.num - altEng.num) <= eps
        ? { status: 'matched' }
        : { status: 'differ' };
    }
    if (direction === 'gte') {
      if (Math.abs(altEng.num - origEng.num) <= eps) return { status: 'matched' };
      if (altEng.num > origEng.num) return { status: 'better', note: 'Higher rating' };
      return { status: 'differ', note: 'Lower than original' };
    }
    if (direction === 'lte') {
      if (Math.abs(altEng.num - origEng.num) <= eps) return { status: 'matched' };
      if (altEng.num < origEng.num) return { status: 'better', note: 'Tighter/lower value' };
      return { status: 'differ', note: 'Exceeds original' };
    }
  }

  // Fallback string comparison
  const a = String(origRaw).trim().toLowerCase();
  const b = String(altRaw).trim().toLowerCase();
  return a === b ? { status: 'matched' } : { status: 'differ' };
}

function formatKeyElectricalSpecs(comp: CatalogComponent): string {
  return Object.entries(comp.electrical)
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');
}

function formatDimensions(comp: CatalogComponent): string {
  const m = comp.mechanical;
  return `${m.lengthMm}×${m.widthMm}×${m.heightMm} mm`;
}

export function findAlternates(
  comparisonRows: ComparisonRow[],
  rules: MatchingRules = DEFAULT_MATCHING_RULES
): AlternateFinderResult {
  const excludeSet = new Set(rules.excludeLifecycles.map((s) => s.toLowerCase()));
  const flagSet = new Set(rules.flagLifecycles.map((s) => s.toLowerCase()));
  const tol = Number.isFinite(rules.mechanical.dimensionToleranceMm)
    ? Math.max(0, rules.mechanical.dimensionToleranceMm)
    : 0.1;

  const allMatches: AlternateMatch[] = [];
  let originalMpnsMatched = 0;
  let hiddenPriceGteOriginal = 0;
  let nrndFlaggedCount = 0;
  let excludedObsEolCount = 0;
  let unmatchedCatalogMpns = 0;

  for (const row of comparisonRows) {
    const orig = catalogByKey.get(normalizeMpnKey(row.mpnKey));
    if (!orig) {
      unmatchedCatalogMpns++;
      continue;
    }

    const originalPrice =
      row.lowestUnitPrice !== null && row.lowestUnitPrice > 0
        ? row.lowestUnitPrice
        : orig.unitPrice;

    const categoryRules = rules.categories[orig.category] ?? [];
    const candidates = REFERENCE_CATALOG.filter(
      (c) =>
        normalizeMpnKey(c.mpn) !== normalizeMpnKey(orig.mpn) &&
        c.category === orig.category
    );

    const validForOrig: AlternateMatch[] = [];

    for (const alt of candidates) {
      // Lifecycle exclusion
      if (excludeSet.has(alt.lifecycleStatus.toLowerCase())) {
        excludedObsEolCount++;
        continue;
      }

      const isNrnd = flagSet.has(alt.lifecycleStatus.toLowerCase());
      const comparisons: ParameterComparison[] = [];
      const differences: string[] = [];
      let earnedWeight = 0;
      let totalWeight = 0;
      let mustMatchFailed = false;

      // 1. Mechanical checks
      const mechWeights = rules.mechanical.weights;
      const mechChecks: Array<{
        key: keyof typeof mechWeights;
        label: string;
        type: 'exact' | 'dim';
      }> = [
        { key: 'package', label: 'Package', type: 'exact' },
        { key: 'lengthMm', label: 'Length (mm)', type: 'dim' },
        { key: 'widthMm', label: 'Width (mm)', type: 'dim' },
        { key: 'heightMm', label: 'Height (mm)', type: 'dim' },
        { key: 'pins', label: 'Pins', type: 'exact' },
        { key: 'pinPitchMm', label: 'Pin Pitch (mm)', type: 'dim' },
        { key: 'pinShape', label: 'Pin Shape', type: 'exact' },
        { key: 'pinSizeMm', label: 'Pin Size (mm)', type: 'dim' },
        { key: 'mountingType', label: 'Mounting Type', type: 'exact' },
      ];

      for (const mc of mechChecks) {
        const w = mechWeights[mc.key] ?? 0;
        if (w <= 0) continue;
        totalWeight += w;
        const oVal = orig.mechanical[mc.key];
        const aVal = alt.mechanical[mc.key];

        if (oVal === undefined || oVal === null || aVal === undefined || aVal === null) {
          comparisons.push({
            group: 'mechanical',
            key: mc.key,
            label: mc.label,
            originalValue: oVal !== undefined ? String(oVal) : '—',
            alternateValue: aVal !== undefined ? String(aVal) : '—',
            direction: mc.type === 'dim' ? `±${tol} mm` : 'exact match',
            status: 'missing',
            earnedWeight: 0,
            maxWeight: w,
          });
          if (rules.mechanical.mustMatch.includes(mc.key)) {
            mustMatchFailed = true;
          }
          continue;
        }

        let matched = false;
        let note: string | undefined;
        if (mc.type === 'dim') {
          const diff = Math.abs(Number(aVal) - Number(oVal));
          matched = diff <= tol + 1e-9;
          if (!matched) {
            note = `Diff ${diff.toFixed(2)} mm > ±${tol} mm`;
          }
        } else {
          matched = String(aVal).trim().toLowerCase() === String(oVal).trim().toLowerCase();
          if (!matched) note = `Expected ${oVal}`;
        }

        if (matched) {
          earnedWeight += w;
        } else {
          differences.push(`${mc.label}: ${aVal} (orig ${oVal})`);
          if (rules.mechanical.mustMatch.includes(mc.key)) {
            mustMatchFailed = true;
          }
        }

        comparisons.push({
          group: 'mechanical',
          key: mc.key,
          label: mc.label,
          originalValue: String(oVal),
          alternateValue: String(aVal),
          direction: mc.type === 'dim' ? `±${tol} mm` : 'exact match',
          status: matched ? 'matched' : 'differ',
          earnedWeight: matched ? w : 0,
          maxWeight: w,
          note,
        });
      }

      if (mustMatchFailed) continue;

      // 2. Electrical category rules
      for (const rule of categoryRules) {
        const w = rule.weight ?? 0;
        if (w <= 0) continue;
        totalWeight += w;
        const oRaw = orig.electrical[rule.key];
        const aRaw = alt.electrical[rule.key];
        const res = compareParameterValues(oRaw, aRaw, rule.direction);

        const earned = res.status === 'matched' || res.status === 'better' ? w : 0;
        earnedWeight += earned;

        if (res.status === 'differ') {
          differences.push(`${rule.label}: ${aRaw} (orig ${oRaw})`);
        } else if (res.status === 'missing') {
          differences.push(`${rule.label}: missing spec`);
        } else if (res.status === 'better') {
          differences.push(`${rule.label}: ${aRaw} (better than ${oRaw})`);
        }

        comparisons.push({
          group: 'electrical',
          key: rule.key,
          label: rule.label,
          originalValue: oRaw !== undefined ? String(oRaw) : '—',
          alternateValue: aRaw !== undefined ? String(aRaw) : '—',
          direction: rule.direction.replace('_', ' '),
          status: res.status,
          earnedWeight: earned,
          maxWeight: w,
          note: res.note,
        });
      }

      // Only keep alternates strictly lower in price than the original MPN's lowest quoted price
      if (!(alt.unitPrice < originalPrice - 1e-6)) {
        hiddenPriceGteOriginal++;
        continue;
      }

      if (isNrnd) {
        differences.unshift(`Lifecycle: ${alt.lifecycleStatus} (Verify supply continuity)`);
      }

      const matchScore =
        totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 1000) / 10 : 0;
      const priceDiffPct =
        originalPrice > 0 ? ((alt.unitPrice - originalPrice) / originalPrice) * 100 : 0;

      validForOrig.push({
        sno: 0,
        originalMpn: row.mpnDisplay,
        originalMfr: row.mfr || orig.mfr,
        originalUnitPrice: originalPrice,
        alternate: alt,
        matchScore,
        earnedWeight,
        totalWeight,
        isNrndFlagged: isNrnd,
        priceDiffPct,
        keyElectricalSpecs: formatKeyElectricalSpecs(alt),
        differences,
        dimensionsLabel: formatDimensions(alt),
        comparisons,
      });
    }

    // Sort by highest matchScore, then lowest unitPrice
    validForOrig.sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return a.alternate.unitPrice - b.alternate.unitPrice;
    });

    const capped = validForOrig.slice(0, Math.max(1, rules.maxAlternatesPerMpn));
    if (capped.length > 0) {
      originalMpnsMatched++;
      for (const m of capped) {
        if (m.isNrndFlagged) nrndFlaggedCount++;
        allMatches.push(m);
      }
    }
  }

  // Assign sequential SNo
  allMatches.forEach((m, idx) => {
    m.sno = idx + 1;
  });

  return {
    rows: allMatches,
    summary: {
      originalMpnsMatched,
      totalLowerCostAlternates: allMatches.length,
      hiddenPriceGteOriginal,
      nrndFlaggedCount,
      excludedObsEolCount,
      unmatchedCatalogMpns,
    },
    rulesUsed: rules,
  };
}

export function validateMatchingRulesJson(raw: string): {
  valid: boolean;
  rules?: MatchingRules;
  error?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      valid: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Configuration must be a JSON object.' };
  }
  const obj = parsed as Record<string, unknown>;

  if (typeof obj.disclaimerText !== 'string' || !obj.disclaimerText.trim()) {
    return { valid: false, error: 'disclaimerText must be a non-empty string.' };
  }
  if (typeof obj.manualVerificationText !== 'string' || !obj.manualVerificationText.trim()) {
    return { valid: false, error: 'manualVerificationText must be a non-empty string.' };
  }
  if (typeof obj.maxAlternatesPerMpn !== 'number' || obj.maxAlternatesPerMpn < 1 || obj.maxAlternatesPerMpn > 50) {
    return { valid: false, error: 'maxAlternatesPerMpn must be a number between 1 and 50.' };
  }
  if (!Array.isArray(obj.excludeLifecycles) || !Array.isArray(obj.flagLifecycles)) {
    return { valid: false, error: 'excludeLifecycles and flagLifecycles must be arrays of strings.' };
  }
  if (!obj.mechanical || typeof obj.mechanical !== 'object') {
    return { valid: false, error: 'mechanical section is required.' };
  }
  const mech = obj.mechanical as Record<string, unknown>;
  if (typeof mech.dimensionToleranceMm !== 'number' || mech.dimensionToleranceMm < 0) {
    return { valid: false, error: 'mechanical.dimensionToleranceMm must be a non-negative number.' };
  }
  if (!Array.isArray(mech.mustMatch)) {
    return { valid: false, error: 'mechanical.mustMatch must be an array.' };
  }
  if (!mech.weights || typeof mech.weights !== 'object') {
    return { valid: false, error: 'mechanical.weights object is required.' };
  }
  if (!obj.categories || typeof obj.categories !== 'object') {
    return { valid: false, error: 'categories object is required.' };
  }

  const validDirs = new Set(['match', 'gte', 'lte', 'range_contains']);
  for (const [cat, rulesArr] of Object.entries(obj.categories as Record<string, unknown>)) {
    if (!Array.isArray(rulesArr)) {
      return { valid: false, error: `categories.${cat} must be an array.` };
    }
    for (const r of rulesArr) {
      if (!r || typeof r !== 'object') {
        return { valid: false, error: `Invalid rule entry in categories.${cat}.` };
      }
      const rule = r as Record<string, unknown>;
      if (typeof rule.key !== 'string' || typeof rule.label !== 'string') {
        return { valid: false, error: `Each rule in categories.${cat} needs string key and label.` };
      }
      if (typeof rule.direction !== 'string' || !validDirs.has(rule.direction)) {
        return { valid: false, error: `Rule "${rule.key}" in categories.${cat} has invalid direction "${String(rule.direction)}".` };
      }
      if (typeof rule.weight !== 'number' || rule.weight < 0) {
        return { valid: false, error: `Rule "${rule.key}" in categories.${cat} must have a non-negative numeric weight.` };
      }
    }
  }

  return { valid: true, rules: parsed as MatchingRules };
}
