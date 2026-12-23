import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { AlternateFinderResult, AlternateMatch } from '../types';
import { formatINR, formatNumber, formatPct } from '../lib/format';

interface AlternateFinderPanelProps {
  result: AlternateFinderResult;
  onEditRules: () => void;
  onRerun: () => void;
  onSelectMatch: (match: AlternateMatch) => void;
}

export function AlternateFinderPanel({
  result,
  onEditRules,
  onRerun,
  onSelectMatch,
}: AlternateFinderPanelProps) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'nrnd'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return result.rows.filter((m) => {
      if (filterMode === 'nrnd' && !m.isNrndFlagged) return false;
      if (!q) return true;
      const hay = [
        m.originalMpn,
        m.originalMfr,
        m.alternate.mpn,
        m.alternate.mfr,
        m.alternate.mechanical.package,
        m.alternate.authorizedDistributor,
        m.keyElectricalSpecs,
        m.differences.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [result.rows, search, filterMode]);

  const s = result.summary;
  const tol = result.rulesUsed.mechanical.dimensionToleranceMm;

  return (
    <div className="space-y-4">
      {/* Disclaimer Banner */}
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">{result.rulesUsed.disclaimerText}</span>{' '}
            <span className="text-amber-900">
              Only alternates strictly lower than the original quoted unit price are shown.{' '}
              {result.rulesUsed.manualVerificationText}.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onEditRules}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F2942] bg-white border border-amber-300 hover:bg-amber-100/60 rounded-lg transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            Edit Matching Rules (±{tol} mm)
          </button>
          <button
            type="button"
            onClick={onRerun}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2942] hover:bg-[#163A5C] rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Re-run Finder
          </button>
        </div>
      </div>

      {/* 5-card summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Original MPNs</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F2942] mt-1">
            {s.originalMpnsMatched}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {s.unmatchedCatalogMpns} not in catalog
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Lower-Cost Alternates</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {s.totalLowerCostAlternates}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Strictly cheaper</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Hidden Price ≥ Orig</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-700 mt-1">
            {s.hiddenPriceGteOriginal}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Filtered out</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">NRND Flagged</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {s.nrndFlaggedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Verify supply risk</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 sm:col-span-1">
          <div className="text-xs font-medium text-slate-500">Excluded Obs/EOL</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {s.excludedObsEolCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Blocked by lifecycle</div>
        </div>
      </div>

      {/* Wide 24-column table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search original or alternate MPN, specs…"
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'all'
                  ? 'bg-white text-[#0F2942] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({result.rows.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('nrnd')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                filterMode === 'nrnd'
                  ? 'bg-white text-amber-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              NRND Flagged ({s.nrndFlaggedCount})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2.5 px-3 whitespace-nowrap">SNo</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Original MPN</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Original MFR</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Alternate MPN</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Alternate MFR</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-center">Match %</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Package</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Dimensions (LxWxH)</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-center">Pins</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Key electrical specs</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Differences</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Stock</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">MOQ</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">SPQ</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Lead Time</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Unit Price</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Price vs Orig %</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Lifecycle</th>
                <th className="py-2.5 px-3 whitespace-nowrap">EOL</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Supplier</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Authorized Distributor</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Country of Origin</th>
                <th className="py-2.5 px-3 whitespace-nowrap">PCN/Capacity/Traceability</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Datasheet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={24} className="py-10 px-4 text-center text-slate-500">
                    No lower-cost alternate components match your filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const a = m.alternate;
                  return (
                    <tr
                      key={`${m.originalMpn}-${a.mpn}`}
                      onClick={() => onSelectMatch(m)}
                      className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                        {m.sno}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                        {m.originalMpn}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {m.originalMfr}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0F2942] whitespace-nowrap">
                        {a.mpn}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {a.mfr}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono tabular-nums text-center font-bold whitespace-nowrap ${
                          m.matchScore >= 90
                            ? 'text-emerald-700'
                            : m.matchScore >= 70
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {m.matchScore.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                        {a.mechanical.package}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                        {m.dimensionsLabel}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-center">
                        {a.mechanical.pins}
                      </td>
                      <td className="py-2.5 px-3 min-w-[220px] text-slate-700">
                        {m.keyElectricalSpecs}
                      </td>
                      <td className="py-2.5 px-3 min-w-[200px] text-slate-600">
                        {m.differences.length > 0 ? (
                          <span className={m.isNrndFlagged ? 'text-amber-800 font-medium' : ''}>
                            {m.differences.join('; ')}
                          </span>
                        ) : (
                          <span className="text-emerald-700">Drop-in match</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                        {formatNumber(a.stock)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                        {formatNumber(a.moq)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                        {formatNumber(a.spq)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                        {a.leadTime}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(a.unitPrice)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {formatPct(m.priceDiffPct)}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                          m.isNrndFlagged ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {a.lifecycleStatus}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                        {a.eolDate}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                        {a.supplier}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                        {a.authorizedDistributor}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                        {a.countryOfOrigin}
                      </td>
                      <td className="py-2.5 px-3 min-w-[200px] text-slate-500">
                        {result.rulesUsed.manualVerificationText}
                      </td>
                      <td
                        className="py-2.5 px-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={a.datasheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline font-medium"
                        >
                          Datasheet
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
