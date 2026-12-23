import { useEffect } from 'react';
import { X, AlertTriangle, Info, AlertCircle } from 'lucide-react';
import { SUPPLIER_IDS, type ComparisonRow } from '../types';
import { formatINR } from '../lib/format';

interface MpnDetailDrawerProps {
  row: ComparisonRow | null;
  onClose: () => void;
}

export function MpnDetailDrawer({ row, onClose }: MpnDetailDrawerProps) {
  useEffect(() => {
    if (!row) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [row, onClose]);

  if (!row) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Quotation details for ${row.mpnDisplay}`}
    >
      <div
        className="w-full max-w-xl bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">MPN Quote Breakdown</div>
            <h3 className="text-lg font-bold font-mono text-[#0F2942] break-all mt-0.5">
              {row.mpnDisplay}
            </h3>
            <div className="text-xs text-slate-600 mt-1">
              {row.mfr || 'MFR unspecified'} · {row.quotedSupplierCount} of 4 slots quoted
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Close detail drawer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1">
          {/* Final Recommendation Summary */}
          <div
            className={`p-4 rounded-xl border ${
              row.status === 'RECOMMENDED'
                ? 'bg-emerald-50/70 border-emerald-200'
                : row.status === 'PRICE_TIE'
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-red-50/70 border-red-200'
            }`}
          >
            <div className="text-xs font-semibold text-slate-600">Final Recommendation</div>
            <div
              className={`text-base font-bold mt-1 ${
                row.status === 'RECOMMENDED'
                  ? 'text-emerald-900'
                  : row.status === 'PRICE_TIE'
                  ? 'text-amber-900'
                  : 'text-red-900'
              }`}
            >
              {row.recommendedSupplier}
            </div>
            <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">{row.reason}</p>

            <div className="mt-4 pt-3 border-t border-slate-200/70 grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Lowest Unit Price</div>
                <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {row.lowestUnitPrice !== null ? formatINR(row.lowestUnitPrice) : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Extended Total</div>
                <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {row.extendedTotal !== null ? formatINR(row.extendedTotal) : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Savings / Unit</div>
                <div className="font-mono tabular-nums font-bold text-emerald-700 mt-0.5">
                  {row.savingsPerUnit > 0 ? formatINR(row.savingsPerUnit) : '—'}
                </div>
              </div>
            </div>
          </div>

          {row.qtyDiffers && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <span className="font-semibold">Informational QTY difference:</span>{' '}
              {row.qtySummary}. Ignored when selecting the lowest unit price.
            </div>
          )}

          {/* All 4 Supplier Quote Slots */}
          <div>
            <h4 className="text-xs font-semibold text-[#0F2942] mb-3">
              Supplier Quotes (All 4 Slots)
            </h4>
            <div className="space-y-2.5">
              {SUPPLIER_IDS.map((supId) => {
                const slot = row.suppliers[supId];
                return (
                  <div
                    key={supId}
                    className={`rounded-xl border p-3.5 ${
                      slot.isLowest
                        ? row.status === 'PRICE_TIE'
                          ? 'border-amber-300 bg-amber-50/40'
                          : 'border-emerald-300 bg-emerald-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#0F2942]">
                        {supId}
                        {slot.displaySupplier !== supId && slot.quoted && (
                          <span className="ml-1.5 font-medium text-[#1D4ED8]">
                            ({slot.displaySupplier})
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold">
                        {slot.isLowest ? (
                          <span
                            className={
                              row.status === 'PRICE_TIE'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }
                          >
                            {row.status === 'PRICE_TIE' ? 'Tied Lowest' : 'Lowest Selected'}
                          </span>
                        ) : slot.quoted ? (
                          <span className="text-slate-500">Quoted</span>
                        ) : (
                          <span className="text-slate-400">Not quoted</span>
                        )}
                      </div>
                    </div>

                    {slot.quoted && (
                      <div className="mt-2.5 space-y-1.5">
                        {slot.records.map((rec, idx) => {
                          const isUsed = slot.selectedRecord?.rowNumber === rec.rowNumber && idx === slot.records.indexOf(slot.selectedRecord);
                          return (
                            <div
                              key={`${supId}-${rec.rowNumber}-${idx}`}
                              className={`flex items-center justify-between gap-3 text-xs py-1.5 px-2.5 rounded-md ${
                                isUsed ? 'bg-slate-100/90 font-medium' : 'bg-slate-50/50 text-slate-600'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="font-mono text-[11px] text-slate-500">
                                  Row {rec.rowNumber}
                                </span>
                                {rec.mfr && <span className="ml-2">{rec.mfr}</span>}
                                <span className="ml-2 text-slate-500">
                                  Qty: {rec.qty !== null ? rec.qty : rec.qtyRaw || '—'}
                                </span>
                                {slot.hasDuplicate && (
                                  <span className="ml-2 text-[11px] text-amber-700 font-medium">
                                    {isUsed ? 'Duplicate · Used' : 'Duplicate · Ignored'}
                                  </span>
                                )}
                              </div>
                              <div className="font-mono tabular-nums shrink-0">
                                {rec.unitPrice !== null ? (
                                  <span className="text-slate-900">
                                    {formatINR(rec.unitPrice)}
                                  </span>
                                ) : (
                                  <span className="text-red-600 font-sans">
                                    {rec.unitPriceRaw || 'Missing'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Row-level Validation Notices */}
          <div>
            <h4 className="text-xs font-semibold text-[#0F2942] mb-3">
              Validation Notices ({row.issues.length})
            </h4>
            {row.issues.length === 0 ? (
              <p className="text-xs text-slate-500">No warnings or notices for this MPN.</p>
            ) : (
              <div className="space-y-2">
                {row.issues.map((issue) => (
                  <div
                    key={issue.id}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs ${
                      issue.severity === 'error'
                        ? 'bg-red-50/70 border-red-200 text-red-900'
                        : issue.severity === 'warning'
                        ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {issue.severity === 'error' ? (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                    ) : issue.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
                    ) : (
                      <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold">
                        {issue.code} · {issue.source}
                      </div>
                      <div className="mt-0.5 leading-relaxed">{issue.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
