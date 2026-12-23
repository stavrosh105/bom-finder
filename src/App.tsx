import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Play,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  SUPPLIER_IDS,
  type AlternateMatch,
  type ColumnMapping,
  type ComparisonResult,
  type ComparisonRow,
  type MatchingRules,
  type ParsedSupplierFile,
  type SupplierId,
} from './types';
import { parseUploadedFile, reparseSupplierFile } from './lib/excelParser';
import { runComparison } from './lib/comparisonEngine';
import {
  DEFAULT_MATCHING_RULES,
  findAlternates,
} from './lib/alternateMatcher';
import { loadAllDemoSupplierFiles } from './lib/sampleData';
import { exportComparisonWorkbook } from './lib/excelReport';
import { Header } from './components/Header';
import { SupplierUploadCard } from './components/SupplierUploadCard';
import { SummaryStrip } from './components/SummaryStrip';
import { ComparisonTable } from './components/ComparisonTable';
import { MpnDetailDrawer } from './components/MpnDetailDrawer';
import { ValidationPanel } from './components/ValidationPanel';
import { AlternateFinderPanel } from './components/AlternateFinderPanel';
import { AlternateDetailDrawer } from './components/AlternateDetailDrawer';
import { MatchingConfigModal } from './components/MatchingConfigModal';

type ResultsTab = 'comparison' | 'validation' | 'alternates';

export default function App() {
  const [files, setFiles] = useState<Partial<Record<SupplierId, ParsedSupplierFile>>>(() =>
    loadAllDemoSupplierFiles()
  );
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [rules, setRules] = useState<MatchingRules>(DEFAULT_MATCHING_RULES);
  const [activeTab, setActiveTab] = useState<ResultsTab>('comparison');
  const [selectedRow, setSelectedRow] = useState<ComparisonRow | null>(null);
  const [selectedAlt, setSelectedAlt] = useState<AlternateMatch | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const uploadRef = useRef<HTMLElement>(null);
  const resultsRef = useRef<HTMLElement>(null);

  // Run initial comparison automatically for the preloaded demo data
  useEffect(() => {
    const initial = runComparison(files);
    setComparison(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const uploadedList = useMemo(
    () => SUPPLIER_IDS.filter((id) => Boolean(files[id])),
    [files]
  );

  const blockingErrors = useMemo(() => {
    const errs: string[] = [];
    for (const id of uploadedList) {
      const f = files[id];
      if (!f) continue;
      if (f.columnMapping.mpn === null) {
        errs.push(`${id}: mandatory MPN / Part Number column is unmapped.`);
      }
      if (f.rows.length === 0) {
        errs.push(`${id}: 0 quotation rows detected after parsing.`);
      }
    }
    return errs;
  }, [files, uploadedList]);

  const canCompare = uploadedList.length > 0 && blockingErrors.length === 0;

  const alternateResult = useMemo(() => {
    if (!comparison) return null;
    return findAlternates(comparison.rows, rules);
  }, [comparison, rules]);

  const handleFileSelected = async (supplierId: SupplierId, file: File) => {
    setParseError(null);
    try {
      const parsed = await parseUploadedFile(supplierId, file);
      setFiles((prev) => ({ ...prev, [supplierId]: parsed }));
    } catch (err) {
      setParseError(
        `Could not parse "${file.name}" for ${supplierId}: ${
          err instanceof Error ? err.message : 'Unsupported file format'
        }`
      );
    }
  };

  const handleRemove = (supplierId: SupplierId) => {
    setFiles((prev) => {
      const next = { ...prev };
      delete next[supplierId];
      return next;
    });
  };

  const handleReparse = (
    supplierId: SupplierId,
    options: {
      selectedSheet?: string;
      headerRowIndex?: number;
      columnMapping?: ColumnMapping;
    }
  ) => {
    setFiles((prev) => {
      const existing = prev[supplierId];
      if (!existing) return prev;
      const updated = reparseSupplierFile(existing, options);
      return { ...prev, [supplierId]: updated };
    });
  };

  const handleLoadDemo = () => {
    setParseError(null);
    const demo = loadAllDemoSupplierFiles();
    setFiles(demo);
    const result = runComparison(demo);
    setComparison(result);
    setActiveTab('comparison');
  };

  const handleClearAll = () => {
    setParseError(null);
    setFiles({});
    setComparison(null);
    setSelectedRow(null);
    setSelectedAlt(null);
  };

  const handleCompare = () => {
    if (!canCompare) return;
    const result = runComparison(files);
    setComparison(result);
    setSelectedRow(null);
    setSelectedAlt(null);
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleExportExcel = async () => {
    if (!comparison || !alternateResult) return;
    setIsExporting(true);
    try {
      await exportComparisonWorkbook(comparison, alternateResult);
    } catch (err) {
      setParseError(
        `Failed to generate Excel report: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleNavigate = (
    target: 'upload' | 'results' | 'validation' | 'alternates'
  ) => {
    if (target === 'upload') {
      uploadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (!comparison) {
      uploadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (target === 'results') setActiveTab('comparison');
    if (target === 'validation') setActiveTab('validation');
    if (target === 'alternates') setActiveTab('alternates');
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleRerunAlternates = () => {
    if (!comparison) return;
    setRules((prev) => ({ ...prev }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FA] text-slate-900">
      <Header
        hasResults={Boolean(comparison)}
        isExporting={isExporting}
        canCompare={canCompare}
        onNavigate={handleNavigate}
        onPrimaryAction={comparison ? handleExportExcel : handleCompare}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        {/* Hero Section */}
        <section className="max-w-3xl">
          <div className="text-xs font-semibold text-[#1D4ED8] tracking-wide">
            AI-Powered Sourcing & Procurement Automation
          </div>
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F2942] mt-1.5"
            style={{ textWrap: 'balance' }}
          >
            Supplier Quotation Comparison System
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
            Upload 1 to 4 supplier quotation spreadsheets in any layout. Automatically map
            columns, select the lowest valid unit price across suppliers, inspect
            alternate MPNs, and export a formatted three-sheet Excel report.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-slate-600">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>Processed locally in your browser · No files leave your device</span>
          </div>
        </section>

        {/* Section 01 — Upload Supplier Quotations */}
        <section ref={uploadRef} id="upload" className="space-y-4 scroll-mt-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0F2942]">
                01. Upload Supplier Quotations
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                {uploadedList.length} of 4 supplier files ready
                {uploadedList.length > 0 ? ` · ${uploadedList.join(', ')}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F2942] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Load Demo Data
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={uploadedList.length === 0 && !comparison}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 hover:text-red-700 hover:border-red-300 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear All
              </button>
              <button
                type="button"
                onClick={handleCompare}
                disabled={!canCompare}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] hover:bg-[#163A5C] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Compare Quotations
              </button>
            </div>
          </div>

          {parseError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-900">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{parseError}</span>
            </div>
          )}

          {blockingErrors.length > 0 && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                Action required before comparing
              </div>
              <ul className="list-disc list-inside space-y-0.5 text-red-800">
                {blockingErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {SUPPLIER_IDS.map((supId) => (
              <SupplierUploadCard
                key={supId}
                supplierId={supId}
                file={files[supId]}
                onFileSelected={handleFileSelected}
                onRemove={handleRemove}
                onReparse={handleReparse}
              />
            ))}
          </div>
        </section>

        {/* Section 02 — Comparison Results & Recommendations */}
        <section ref={resultsRef} id="results" className="space-y-5 scroll-mt-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0F2942]">
                02. Comparison Results & Recommendations
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Pure lowest-unit-price rule across uploaded suppliers · QTY differences are informational only
              </p>
            </div>
          </div>

          {!comparison || !alternateResult ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <FileSpreadsheet
                className="w-8 h-8 text-slate-300 mx-auto mb-3"
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-[#0F2942]">
                No comparison generated yet
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Upload 1 to 4 supplier quotation files above and click Compare Quotations,
                or load the built-in demo dataset to explore all features.
              </p>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] hover:bg-[#163A5C] rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Load Demo Data
              </button>
            </div>
          ) : (
            <>
              <SummaryStrip summary={comparison.summary} />

              {/* Tabs */}
              <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('comparison')}
                  className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'comparison'
                      ? 'border-[#0F2942] text-[#0F2942]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Comparison Table
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('validation')}
                  className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'validation'
                      ? 'border-[#0F2942] text-[#0F2942]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Validation Log{' '}
                  <span className="font-mono tabular-nums text-xs text-slate-400 ml-1">
                    ({comparison.issues.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('alternates')}
                  className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'alternates'
                      ? 'border-[#0F2942] text-[#0F2942]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Alternate MPNs{' '}
                  <span className="font-mono tabular-nums text-xs text-slate-400 ml-1">
                    ({alternateResult.rows.length})
                  </span>
                </button>
              </div>

              {activeTab === 'comparison' && (
                <ComparisonTable
                  rows={comparison.rows}
                  summary={comparison.summary}
                  onSelectRow={(r) => setSelectedRow(r)}
                />
              )}

              {activeTab === 'validation' && (
                <ValidationPanel issues={comparison.issues} />
              )}

              {activeTab === 'alternates' && (
                <AlternateFinderPanel
                  result={alternateResult}
                  onEditRules={() => setConfigOpen(true)}
                  onRerun={handleRerunAlternates}
                  onSelectMatch={(m) => setSelectedAlt(m)}
                />
              )}

              {/* Excel Export Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <FileSpreadsheet
                    className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0F2942] font-mono break-all">
                      FINAL_SUPPLIER_PRICE_COMPARISON_REPORT.xlsx
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      3 formatted worksheets: FINAL_REPORT · SUPPLIER_COMPARISON ·
                      ALTERNATE_MPNS (24 columns with datasheet hyperlinks, frozen
                      headers, auto-filters, and INR formatting)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={isExporting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] hover:bg-[#163A5C] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  {isExporting ? 'Generating Workbook…' : 'Download Excel Report'}
                </button>
              </div>
            </>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>QuoteCompare · Supplier Quotation Comparison System</span>
          <span>100% client-side processing · Zero server uploads</span>
        </div>
      </footer>

      {/* Slide-over Drawers & Modals */}
      <MpnDetailDrawer row={selectedRow} onClose={() => setSelectedRow(null)} />
      <AlternateDetailDrawer
        match={selectedAlt}
        manualVerificationText={rules.manualVerificationText}
        onClose={() => setSelectedAlt(null)}
      />
      <MatchingConfigModal
        open={configOpen}
        rules={rules}
        onClose={() => setConfigOpen(false)}
        onApply={(nextRules) => {
          setRules(nextRules);
          setActiveTab('alternates');
        }}
      />
    </div>
  );
}
