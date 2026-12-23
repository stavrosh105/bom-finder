import { useMemo, useState } from 'react';
import { SUPPLIER_IDS, type ValidationIssue } from '../types';

interface ValidationPanelProps {
  issues: ValidationIssue[];
}

export function ValidationPanel({ issues }: ValidationPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');

  const counts = useMemo(
    () => ({
      all: issues.length,
      error: issues.filter((i) => i.severity === 'error').length,
      warning: issues.filter((i) => i.severity === 'warning').length,
      info: issues.filter((i) => i.severity === 'info').length,
    }),
    [issues]
  );

  const filtered = useMemo(() => {
    return issues.filter((i) => {
      if (severityFilter !== 'all' && i.severity !== severityFilter) return false;
      if (sourceFilter !== 'ALL' && i.source !== sourceFilter) return false;
      return true;
    });
  }, [issues, severityFilter, sourceFilter]);

  const chips: Array<{ id: 'all' | 'error' | 'warning' | 'info'; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'error', label: 'Errors', count: counts.error },
    { id: 'warning', label: 'Warnings', count: counts.warning },
    { id: 'info', label: 'Notices', count: counts.info },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => {
            const active = severityFilter === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSeverityFilter(c.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0F2942] text-white border-[#0F2942]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {c.label}
                <span
                  className={`ml-1.5 font-mono tabular-nums ${
                    active ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {c.count}
                </span>
              </button>
            );
          })}
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          aria-label="Filter validation log by source"
          className="py-2 px-3 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
        >
          <option value="ALL">All Sources</option>
          {SUPPLIER_IDS.map((supId) => (
            <option key={supId} value={supId}>
              {supId}
            </option>
          ))}
          <option value="Cross-Supplier Comparison">Cross-Supplier Comparison</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4 whitespace-nowrap">Severity</th>
              <th className="py-3 px-3 whitespace-nowrap">Code</th>
              <th className="py-3 px-3 whitespace-nowrap">Source</th>
              <th className="py-3 px-3 whitespace-nowrap">MPN</th>
              <th className="py-3 px-3 whitespace-nowrap">Row</th>
              <th className="py-3 px-4">Message</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 px-4 text-center text-slate-500">
                  No validation entries match the selected filter.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                    {item.severity === 'error' ? (
                      <span className="text-red-700">Error</span>
                    ) : item.severity === 'warning' ? (
                      <span className="text-amber-700">Warning</span>
                    ) : (
                      <span className="text-slate-600">Notice</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-700">
                    {item.code}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                    {item.source}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[#0F2942]">
                    {item.mpn || '—'}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums text-slate-500">
                    {item.rowNumber ?? '—'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 leading-relaxed">
                    {item.message}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
