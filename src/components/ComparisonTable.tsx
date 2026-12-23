import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { SUPPLIER_IDS, type ComparisonRow, type ComparisonSummary } from '../types';
import { formatINR, naturalCompare } from '../lib/format';

interface ComparisonTableProps {
  rows: ComparisonRow[];
  summary: ComparisonSummary;
  onSelectRow: (row: ComparisonRow) => void;
}

type StatusFilter =
  | 'all'
  | 'recommended'
  | 'ties'
  | 'qty_diff'
  | 'matched_2plus'
  | 'review';

type SortKey = 'mpn' | 'mfr' | 'qty' | 'supplier' | 'price' | 'status';

export function ComparisonTable({
  rows,
  summary,
  onSelectRow,
}: ComparisonTableProps) {
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [viewMode, setViewMode] = useState<'recommendations' | 'side-by-side'>(
    'recommendations'
  );
  const [sortKey, setSortKey] = useState<SortKey>('mpn');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#0F2942]" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#0F2942]" aria-hidden="true" />
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (q) {
          const hay = [
            r.mpnDisplay,
            r.mfr,
            r.mfrValues.join(' '),
            r.recommendedSupplier,
            ...SUPPLIER_IDS.map((id) => r.suppliers[id].displaySupplier),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }

        if (supplierFilter !== 'ALL') {
          const matchSlot = r.recommendedSlot === supplierFilter;
          const matchPortal = r.recommendedSupplier === supplierFilter;
          const matchTied = r.tiedSuppliers.includes(supplierFilter);
          if (!matchSlot && !matchPortal && !matchTied) return false;
        }

        if (statusFilter === 'recommended' && r.status !== 'RECOMMENDED') return false;
        if (statusFilter === 'ties' && r.status !== 'PRICE_TIE') return false;
        if (statusFilter === 'qty_diff' && !r.qtyDiffers) return false;
        if (statusFilter === 'matched_2plus' && r.quotedSupplierCount < 2) return false;
        if (statusFilter === 'review' && !r.hasReviewFlag) return false;

        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        switch (sortKey) {
          case 'mpn':
            cmp = naturalCompare(a.mpnDisplay, b.mpnDisplay);
            break;
          case 'mfr':
            cmp = naturalCompare(a.mfr || 'zzz', b.mfr || 'zzz');
            break;
          case 'qty':
            cmp = (a.qty ?? -1) - (b.qty ?? -1);
            break;
          case 'supplier':
            cmp = naturalCompare(a.recommendedSupplier, b.recommendedSupplier);
            break;
          case 'price':
            cmp = (a.lowestUnitPrice ?? Number.MAX_SAFE_INTEGER) - (b.lowestUnitPrice ?? Number.MAX_SAFE_INTEGER);
            break;
          case 'status':
            cmp = naturalCompare(a.status, b.status);
            break;
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [rows, search, supplierFilter, statusFilter, sortKey, sortDir]);

  const filterChips: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: rows.length },
    { id: 'recommended', label: 'Recommended', count: summary.recommendedCount },
    { id: 'ties', label: 'Price Ties', count: summary.priceTieCount },
    { id: 'qty_diff', label: 'QTY Diffs', count: summary.qtyDiffCount },
    { id: 'matched_2plus', label: 'Matched 2+', count: summary.matchedTwoPlusCount },
    {
      id: 'review',
      label: 'Review Flags',
      count: rows.filter((r) => r.hasReviewFlag).length,
    },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search MPN, MFR, or supplier…"
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              aria-label="Filter by recommended supplier"
              className="py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              <option value="ALL">All Recommended Suppliers</option>
              <optgroup label="Supplier Slots">
                {SUPPLIER_IDS.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </optgroup>
              {summary.discoveredOnlineDistributors.length > 0 && (
                <optgroup label="Online Distributors">
                  {summary.discoveredOnlineDistributors.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {/* View Mode Toggle */}
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0 self-start">
            <button
              type="button"
              onClick={() => setViewMode('recommendations')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'recommendations'
                  ? 'bg-white text-[#0F2942] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Recommendations
            </button>
            <button
              type="button"
              onClick={() => setViewMode('side-by-side')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'side-by-side'
                  ? 'bg-white text-[#0F2942] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Side-by-Side
            </button>
          </div>
        </div>

        {/* Interactive Filter Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterChips.map((chip) => {
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0F2942] text-white border-[#0F2942]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {chip.label}
                  <span
                    className={`ml-1.5 font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            Showing {filtered.length} of {rows.length} MPNs
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('mpn')}
                  className="inline-flex items-center gap-1 hover:text-[#0F2942]"
                >
                  MPN {renderSortIcon('mpn')}
                </button>
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('mfr')}
                  className="inline-flex items-center gap-1 hover:text-[#0F2942]"
                >
                  MFR {renderSortIcon('mfr')}
                </button>
              </th>
              <th className="py-3 px-3 whitespace-nowrap text-right">
                <button
                  type="button"
                  onClick={() => handleSort('qty')}
                  className="inline-flex items-center gap-1 hover:text-[#0F2942]"
                >
                  QTY {renderSortIcon('qty')}
                </button>
              </th>

              {viewMode === 'side-by-side' &&
                SUPPLIER_IDS.map((supId) => (
                  <th
                    key={supId}
                    className="py-3 px-3 whitespace-nowrap text-right text-[#0F2942]"
                  >
                    {supId === 'ONLINE SUPPLIER BOM' ? 'ONLINE BOM' : supId}
                  </th>
                ))}

              <th className="py-3 px-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('supplier')}
                  className="inline-flex items-center gap-1 hover:text-[#0F2942]"
                >
                  Recommended Supplier {renderSortIcon('supplier')}
                </button>
              </th>
              <th className="py-3 px-3 whitespace-nowrap text-right">
                <button
                  type="button"
                  onClick={() => handleSort('price')}
                  className="inline-flex items-center gap-1 hover:text-[#0F2942]"
                >
                  Unit Price {renderSortIcon('price')}
                </button>
              </th>
              <th className="py-3 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('status')}
                  className="inline-flex items-center gap-1 hover:text-[#0F2942]"
                >
                  Status {renderSortIcon('status')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={viewMode === 'side-by-side' ? 10 : 6}
                  className="py-12 px-4 text-center text-sm text-slate-500"
                >
                  No MPNs match your current search and filter criteria.
                </td>
              </tr>
            ) : (
              filtered.map((row) => {
                const flags: string[] = [];
                if (row.hasDuplicate) flags.push('Dup');
                if (row.hasMfrConflict) flags.push('MFR diff');
                if (row.hasInvalidData && row.status !== 'MISSING_PRICE') flags.push('Check input');

                return (
                  <tr
                    key={row.mpnKey}
                    onClick={() => onSelectRow(row)}
                    className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-[#0F2942]">
                        {row.mpnDisplay}
                      </div>
                      {flags.length > 0 && (
                        <div className="text-[11px] text-amber-700 mt-0.5">
                          {flags.join(' · ')}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap max-w-[160px] truncate">
                      {row.mfr || <span className="text-slate-400">—</span>}
                      {row.hasMfrConflict && (
                        <span className="ml-1 text-[11px] text-amber-700">
                          ({row.mfrValues.length})
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-xs text-right font-mono tabular-nums whitespace-nowrap">
                      {row.qtyDiffers ? (
                        <span className="text-amber-700 font-medium" title={row.qtySummary}>
                          Differs
                        </span>
                      ) : row.qty !== null ? (
                        <span className="text-slate-800">{row.qty}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {viewMode === 'side-by-side' &&
                      SUPPLIER_IDS.map((supId) => {
                        const slot = row.suppliers[supId];
                        return (
                          <td
                            key={supId}
                            className={`py-2.5 px-3 text-xs text-right font-mono tabular-nums whitespace-nowrap ${
                              slot.isLowest
                                ? row.status === 'PRICE_TIE'
                                  ? 'bg-amber-50 text-amber-900 font-semibold'
                                  : 'bg-emerald-50 text-emerald-800 font-semibold'
                                : 'text-slate-700'
                            }`}
                          >
                            {!slot.quoted ? (
                              <span className="text-slate-300">—</span>
                            ) : slot.unitPrice !== null ? (
                              <div>
                                <div>{formatINR(slot.unitPrice)}</div>
                                {supId === 'ONLINE SUPPLIER BOM' &&
                                  slot.displaySupplier !== supId && (
                                    <div className="text-[10px] font-sans font-normal text-slate-500">
                                      {slot.displaySupplier}
                                    </div>
                                  )}
                              </div>
                            ) : (
                              <span className="text-red-600 font-sans text-[11px]">
                                Invalid
                              </span>
                            )}
                          </td>
                        );
                      })}

                    <td className="py-2.5 px-3 text-xs">
                      <span
                        className={`font-semibold ${
                          row.status === 'RECOMMENDED'
                            ? 'text-emerald-800'
                            : row.status === 'PRICE_TIE'
                            ? 'text-amber-800'
                            : 'text-red-700'
                        }`}
                      >
                        {row.recommendedSupplier}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 text-xs text-right font-mono tabular-nums whitespace-nowrap font-semibold text-slate-900">
                      {row.lowestUnitPrice !== null ? (
                        formatINR(row.lowestUnitPrice)
                      ) : (
                        <span className="text-red-600 font-sans">N/A</span>
                      )}
                    </td>

                    <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                      {row.status === 'RECOMMENDED' ? (
                        <span className="font-semibold text-emerald-700">
                          Recommended
                        </span>
                      ) : row.status === 'PRICE_TIE' ? (
                        <span className="font-semibold text-amber-700">
                          Price Tie
                        </span>
                      ) : (
                        <span className="font-semibold text-red-700">
                          Missing Price
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
