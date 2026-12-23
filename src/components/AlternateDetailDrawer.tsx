import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { AlternateMatch } from '../types';
import { formatINR, formatNumber, formatPct } from '../lib/format';

interface AlternateDetailDrawerProps {
  match: AlternateMatch | null;
  manualVerificationText: string;
  onClose: () => void;
}

export function AlternateDetailDrawer({
  match,
  manualVerificationText,
  onClose,
}: AlternateDetailDrawerProps) {
  useEffect(() => {
    if (!match) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [match, onClose]);

  if (!match) return null;

  const alt = match.alternate;
  const mechanical = match.comparisons.filter((c) => c.group === 'mechanical');
  const electrical = match.comparisons.filter((c) => c.group === 'electrical');

  const statusColor = (status: string) => {
    if (status === 'matched') return 'text-emerald-700 font-semibold';
    if (status === 'better') return 'text-[#1D4ED8] font-semibold';
    if (status === 'differ') return 'text-amber-700 font-semibold';
    return 'text-red-700 font-semibold';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Alternate verification for ${alt.mpn}`}
    >
      <div
        className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              Alternate for{' '}
              <span className="font-mono font-semibold text-slate-800">
                {match.originalMpn}
              </span>
            </div>
            <h3 className="text-lg font-bold font-mono text-[#0F2942] mt-0.5 break-all">
              {alt.mpn}
            </h3>
            <div className="text-xs text-slate-600 mt-0.5">
              {alt.mfr} · {alt.description}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Close alternate drawer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1">
          {/* Score & Pricing summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[11px] text-slate-500">Match Score</div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${
                  match.matchScore >= 90
                    ? 'text-emerald-700'
                    : match.matchScore >= 70
                    ? 'text-amber-700'
                    : 'text-red-700'
                }`}
              >
                {match.matchScore.toFixed(1)}%
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {match.earnedWeight}/{match.totalWeight} pts
              </div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[11px] text-slate-500">Alt Unit Price</div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                {formatINR(alt.unitPrice)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                Orig {formatINR(match.originalUnitPrice)}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[11px] text-slate-500">Price vs Orig</div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                {formatPct(match.priceDiffPct)}
              </div>
              <div className="text-[11px] text-slate-500">Strictly lower</div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[11px] text-slate-500">Lifecycle</div>
              <div
                className={`text-base font-bold mt-1 ${
                  match.isNrndFlagged ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {alt.lifecycleStatus}
              </div>
              <div className="text-[11px] text-slate-500">
                Stock {formatNumber(alt.stock)}
              </div>
            </div>
          </div>

          {match.isNrndFlagged && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <span className="font-semibold">NRND Lifecycle Warning:</span> This component
              is Not Recommended for New Designs. Verify supply continuity and LTB risk before
              qualification.
            </div>
          )}

          {/* Mechanical Comparison Table */}
          <div>
            <h4 className="text-xs font-semibold text-[#0F2942] mb-2">
              Mechanical Parameters
            </h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2 px-3">Parameter</th>
                    <th className="py-2 px-3">Original</th>
                    <th className="py-2 px-3">Alternate</th>
                    <th className="py-2 px-3">Result</th>
                    <th className="py-2 px-3 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mechanical.map((c) => (
                    <tr key={c.key}>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        <div>{c.label}</div>
                        <div className="text-[10px] text-slate-400">{c.direction}</div>
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                        {c.originalValue}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-900">
                        {c.alternateValue}
                      </td>
                      <td className={`py-2 px-3 capitalize ${statusColor(c.status)}`}>
                        {c.status}
                        {c.note && (
                          <div className="text-[10px] font-normal text-slate-500">
                            {c.note}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {c.earnedWeight}/{c.maxWeight}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Electrical Comparison Table */}
          <div>
            <h4 className="text-xs font-semibold text-[#0F2942] mb-2">
              Electrical Parameters
            </h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2 px-3">Parameter</th>
                    <th className="py-2 px-3">Original</th>
                    <th className="py-2 px-3">Alternate</th>
                    <th className="py-2 px-3">Result</th>
                    <th className="py-2 px-3 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {electrical.map((c) => (
                    <tr key={c.key}>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        <div>{c.label}</div>
                        <div className="text-[10px] text-slate-400">{c.direction}</div>
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                        {c.originalValue}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-900">
                        {c.alternateValue}
                      </td>
                      <td className={`py-2 px-3 capitalize ${statusColor(c.status)}`}>
                        {c.status}
                        {c.note && (
                          <div className="text-[10px] font-normal text-slate-500">
                            {c.note}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {c.earnedWeight}/{c.maxWeight}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Commercial & Manual Verification */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-2">
            <div className="grid grid-cols-2 gap-y-2 gap-x-4">
              <div>
                <span className="text-slate-500">Distributor:</span>{' '}
                <span className="font-medium text-slate-900">{alt.authorizedDistributor}</span>
              </div>
              <div>
                <span className="text-slate-500">MOQ / SPQ:</span>{' '}
                <span className="font-mono tabular-nums text-slate-900">
                  {formatNumber(alt.moq)} / {formatNumber(alt.spq)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Lead Time:</span>{' '}
                <span className="text-slate-900">{alt.leadTime}</span>
              </div>
              <div>
                <span className="text-slate-500">Origin:</span>{' '}
                <span className="text-slate-900">{alt.countryOfOrigin}</span>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200 text-slate-600">
              {manualVerificationText}
            </div>
            <a
              href={alt.datasheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#1D4ED8] font-semibold hover:underline pt-1"
            >
              Open Manufacturer Datasheet
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
