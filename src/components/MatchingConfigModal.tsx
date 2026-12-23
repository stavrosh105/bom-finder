import { useEffect, useState } from 'react';
import { RotateCcw, X, AlertCircle } from 'lucide-react';
import type { MatchingRules } from '../types';
import {
  DEFAULT_MATCHING_RULES,
  validateMatchingRulesJson,
} from '../lib/alternateMatcher';

interface MatchingConfigModalProps {
  open: boolean;
  rules: MatchingRules;
  onClose: () => void;
  onApply: (nextRules: MatchingRules) => void;
}

export function MatchingConfigModal({
  open,
  rules,
  onClose,
  onApply,
}: MatchingConfigModalProps) {
  const [jsonText, setJsonText] = useState(() => JSON.stringify(rules, null, 2));
  const [tolerance, setTolerance] = useState(
    String(rules.mechanical.dimensionToleranceMm)
  );
  const [maxAlts, setMaxAlts] = useState(String(rules.maxAlternatesPerMpn));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setJsonText(JSON.stringify(rules, null, 2));
      setTolerance(String(rules.mechanical.dimensionToleranceMm));
      setMaxAlts(String(rules.maxAlternatesPerMpn));
      setError(null);
    }
  }, [open, rules]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const syncQuickFieldToJson = (
    nextTol: string,
    nextMax: string
  ) => {
    try {
      const parsed = JSON.parse(jsonText) as MatchingRules;
      const tNum = parseFloat(nextTol);
      if (Number.isFinite(tNum) && tNum >= 0 && parsed.mechanical) {
        parsed.mechanical.dimensionToleranceMm = tNum;
      }
      const mNum = parseInt(nextMax, 10);
      if (Number.isFinite(mNum) && mNum >= 1 && mNum <= 50) {
        parsed.maxAlternatesPerMpn = mNum;
      }
      setJsonText(JSON.stringify(parsed, null, 2));
      setError(null);
    } catch {
      // Leave JSON intact if user is mid-edit
    }
  };

  const handleJsonChange = (val: string) => {
    setJsonText(val);
    const check = validateMatchingRulesJson(val);
    if (!check.valid) {
      setError(check.error ?? 'Invalid configuration');
    } else if (check.rules) {
      setError(null);
      setTolerance(String(check.rules.mechanical.dimensionToleranceMm));
      setMaxAlts(String(check.rules.maxAlternatesPerMpn));
    }
  };

  const handleReset = () => {
    const raw = JSON.stringify(DEFAULT_MATCHING_RULES, null, 2);
    setJsonText(raw);
    setTolerance(String(DEFAULT_MATCHING_RULES.mechanical.dimensionToleranceMm));
    setMaxAlts(String(DEFAULT_MATCHING_RULES.maxAlternatesPerMpn));
    setError(null);
  };

  const handleApply = () => {
    const check = validateMatchingRulesJson(jsonText);
    if (!check.valid || !check.rules) {
      setError(check.error ?? 'Invalid matching rules JSON.');
      return;
    }
    onApply(check.rules);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Edit Alternate Matching Rules"
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#0F2942]">
              Alternate Matching Rules Configuration
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Edit dimensional tolerance, cap per MPN, lifecycle rules, and category weights.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                Dimension Tolerance (±mm)
              </span>
              <input
                type="number"
                step="0.05"
                min="0"
                max="5"
                value={tolerance}
                onChange={(e) => {
                  setTolerance(e.target.value);
                  syncQuickFieldToJson(e.target.value, maxAlts);
                }}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                Max Alternates per MPN
              </span>
              <input
                type="number"
                step="1"
                min="1"
                max="50"
                value={maxAlts}
                onChange={(e) => {
                  setMaxAlts(e.target.value);
                  syncQuickFieldToJson(tolerance, e.target.value);
                }}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="matching-rules-json"
                className="text-xs font-semibold text-slate-700"
              >
                Full Rules JSON (matchingRules.json)
              </label>
              <span className="text-[11px] text-slate-500">
                Synced live with controls above
              </span>
            </div>
            <textarea
              id="matching-rules-json"
              value={jsonText}
              onChange={(e) => handleJsonChange(e.target.value)}
              spellCheck={false}
              className="w-full h-72 p-4 font-mono text-xs leading-relaxed bg-[#0F172A] text-slate-100 rounded-lg border border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset to Defaults
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={Boolean(error)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] hover:bg-[#163A5C] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
            >
              Apply & Re-match
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
