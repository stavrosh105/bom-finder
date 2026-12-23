import type { ComparisonSummary, SupplierId } from '../types';
import { formatINR } from '../lib/format';

interface SummaryStripProps {
  summary: ComparisonSummary;
}

const BAR_COLORS: Record<SupplierId, string> = {
  SIRICOM: 'bg-[#0F2942]',
  SUPREME: 'bg-[#1D4ED8]',
  JNG: 'bg-teal-600',
  'ONLINE SUPPLIER BOM': 'bg-emerald-600',
};

const SWATCH_COLORS: Record<SupplierId, string> = {
  SIRICOM: 'bg-[#0F2942]',
  SUPREME: 'bg-[#1D4ED8]',
  JNG: 'bg-teal-600',
  'ONLINE SUPPLIER BOM': 'bg-emerald-600',
};

export function SummaryStrip({ summary }: SummaryStripProps) {
  const kpis = [
    {
      label: 'Total Unique MPNs',
      value: summary.totalUniqueMpns,
      sub: `${summary.singleSourceCount} single-source`,
      valueClass: 'text-[#0F2942]',
    },
    {
      label: 'Matched MPNs',
      value: summary.matchedTwoPlusCount,
      sub: `${summary.matchedAllUploadedCount} in all ${summary.uploadedSupplierCount} files`,
      valueClass: 'text-[#1D4ED8]',
    },
    {
      label: 'Recommended',
      value: summary.recommendedCount,
      sub: 'Clear lowest price',
      valueClass: 'text-emerald-700',
    },
    {
      label: 'Price Ties',
      value: summary.priceTieCount,
      sub: 'Multiple lowest quotes',
      valueClass: summary.priceTieCount > 0 ? 'text-amber-700' : 'text-slate-900',
    },
    {
      label: 'QTY Diffs',
      value: summary.qtyDiffCount,
      sub: 'Ignored · ref only',
      valueClass: summary.qtyDiffCount > 0 ? 'text-amber-700' : 'text-slate-900',
    },
    {
      label: 'Missing / Invalid',
      value: summary.missingPriceCount,
      sub: `${summary.duplicateMpnCount} dup · ${summary.mfrConflictCount} MFR diff`,
      valueClass:
        summary.missingPriceCount > 0 || summary.duplicateMpnCount > 0
          ? 'text-red-700'
          : 'text-slate-900',
    },
  ];

  const totalWins = summary.supplierWins.reduce((a, b) => a + b.wins, 0);

  return (
    <div className="space-y-4">
      {/* 6-column KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-xl p-4"
          >
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${kpi.valueClass}`}
            >
              {kpi.value}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Allocation bar + Financial totals */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 lg:p-5 flex flex-col lg:flex-row lg:items-center gap-6">
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <h4 className="text-xs font-semibold text-[#0F2942]">
              Supplier Win Allocation
            </h4>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {totalWins} clear recommendations
            </span>
          </div>

          <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex">
            {summary.supplierWins.map((sw) =>
              sw.wins > 0 ? (
                <div
                  key={sw.supplierId}
                  className={`${BAR_COLORS[sw.supplierId]} h-full transition-all`}
                  style={{ width: `${sw.sharePct}%` }}
                  title={`${sw.supplierId}: ${sw.wins} wins (${sw.sharePct.toFixed(1)}%)`}
                />
              ) : null
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
            {summary.supplierWins.map((sw) => (
              <div
                key={sw.supplierId}
                className={`inline-flex items-center gap-1.5 ${
                  sw.uploaded ? 'text-slate-700' : 'text-slate-400'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-sm ${
                    sw.uploaded ? SWATCH_COLORS[sw.supplierId] : 'bg-slate-200'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-medium">{sw.supplierId}</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {sw.wins} ({sw.sharePct.toFixed(0)}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:border-l border-slate-200 lg:pl-6 flex flex-col sm:flex-row lg:flex-col gap-4 sm:gap-8 lg:gap-3 shrink-0">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Recommended Total Value ({summary.matchedValueRowCount} matched-qty rows)
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-[#0F2942] mt-0.5">
              {formatINR(summary.recommendedTotalValue)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Savings vs Highest Quoted
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {formatINR(summary.savingsVsHighest)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
