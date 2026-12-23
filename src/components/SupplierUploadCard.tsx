import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  SlidersHorizontal,
  Trash2,
  Upload,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type {
  CanonicalField,
  ColumnMapping,
  ParsedSupplierFile,
  SupplierId,
} from '../types';
import { formatFileSize } from '../lib/format';
import { downloadSupplierTemplate } from '../lib/sampleData';

interface SupplierUploadCardProps {
  supplierId: SupplierId;
  file?: ParsedSupplierFile;
  onFileSelected: (supplierId: SupplierId, file: File) => void;
  onRemove: (supplierId: SupplierId) => void;
  onReparse: (
    supplierId: SupplierId,
    options: {
      selectedSheet?: string;
      headerRowIndex?: number;
      columnMapping?: ColumnMapping;
    }
  ) => void;
}

const FIELD_META: Array<{ key: CanonicalField; label: string; required?: boolean }> = [
  { key: 'mpn', label: 'MPN / Part Number', required: true },
  { key: 'unitPrice', label: 'Unit Price', required: true },
  { key: 'qty', label: 'QTY' },
  { key: 'mfr', label: 'MFR' },
  { key: 'supplier', label: 'Supplier / Portal' },
];

export function SupplierUploadCard({
  supplierId,
  file,
  onFileSelected,
  onRemove,
  onReparse,
}: SupplierUploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const missingRequired =
    Boolean(file) && (file!.columnMapping.mpn === null || file!.columnMapping.unitPrice === null);

  const [mappingOpen, setMappingOpen] = useState(missingRequired);

  useEffect(() => {
    if (missingRequired) {
      setMappingOpen(true);
    }
  }, [missingRequired, file?.fileName]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      onFileSelected(supplierId, dropped);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked) {
      onFileSelected(supplierId, picked);
    }
    e.target.value = '';
  };

  const handleMappingChange = (field: CanonicalField, val: string) => {
    if (!file) return;
    const next: ColumnMapping = {
      ...file.columnMapping,
      [field]: val === '' ? null : Number(val),
    };
    onReparse(supplierId, { columnMapping: next });
  };

  const maxHeaderChoice = file
    ? Math.min(25, Math.max(1, file.sheets[file.selectedSheet]?.rows.length ?? 1))
    : 1;

  const skippedTotal = file
    ? file.stats.leadingRowsSkipped +
      file.stats.blankRowsSkipped +
      file.stats.repeatedHeadersSkipped +
      file.stats.footerRowsSkipped
    : 0;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`bg-white rounded-xl border transition-colors flex flex-col ${
        dragging
          ? 'border-[#1D4ED8] bg-blue-50/40'
          : missingRequired
          ? 'border-red-300'
          : file
          ? 'border-slate-200'
          : 'border-dashed border-slate-300 hover:border-slate-400'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="sr-only"
        onChange={handleInputChange}
        aria-label={`Upload quotation file for ${supplierId}`}
      />

      {/* Card Header */}
      <div className="p-4 flex items-start justify-between gap-2 border-b border-slate-100">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#0F2942] truncate">{supplierId}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {file ? (
              missingRequired ? (
                <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Column mapping required
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Ready · {file.rows.length} rows
                </span>
              )
            ) : (
              'Optional slot · .xlsx, .xls, .csv'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadSupplierTemplate(supplierId)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
          title={`Download realistic demo template for ${supplierId}`}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Template
        </button>
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col gap-3">
        {!file ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex-1 min-h-[120px] flex flex-col items-center justify-center gap-2 text-center px-3 py-5 rounded-lg hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <Upload className="w-5 h-5 text-slate-400" aria-hidden="true" />
            <div className="text-xs font-medium text-slate-700">
              Drop quotation file or click to browse
            </div>
            <div className="text-[11px] text-slate-400">
              Auto-detects headers, sheets & merged cells
            </div>
          </button>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <FileSpreadsheet className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <div
                    className="text-xs font-semibold text-slate-900 truncate"
                    title={file.fileName}
                  >
                    {file.fileName}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {formatFileSize(file.fileSize)} · Sheet: {file.selectedSheet}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="px-2 py-1 text-[11px] font-medium text-[#1D4ED8] hover:bg-blue-50 rounded transition-colors"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(supplierId)}
                  className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                  aria-label={`Remove ${supplierId} file`}
                  title="Remove file"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Auto-fix stats as unboxed typographic text */}
            <div className="pt-2.5 border-t border-slate-100 text-[11px] text-slate-600 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>Header row</span>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  Row {file.stats.headerRowDetected} · {file.stats.columnsAutoMapped}/{file.stats.totalColumnsScanned} cols mapped
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Cleaned rows</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {skippedTotal} skipped
                  {file.stats.mergedCellsExpanded > 0
                    ? ` · ${file.stats.mergedCellsExpanded} merged`
                    : ''}
                </span>
              </div>
            </div>

            {/* Collapsible Columns & Rows toggle */}
            <button
              type="button"
              onClick={() => setMappingOpen((v) => !v)}
              className="mt-1 w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                Columns & Rows
              </span>
              {mappingOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              )}
            </button>

            {mappingOpen && (
              <div className="pt-2 space-y-2.5 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-600">Worksheet</span>
                    <select
                      value={file.selectedSheet}
                      onChange={(e) =>
                        onReparse(supplierId, { selectedSheet: e.target.value })
                      }
                      className="mt-1 w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    >
                      {file.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-600">Header Row</span>
                    <select
                      value={file.headerRowIndex + 1}
                      onChange={(e) =>
                        onReparse(supplierId, {
                          headerRowIndex: Number(e.target.value) - 1,
                        })
                      }
                      className="mt-1 w-full text-xs bg-white border border-slate-300 rounded-md px-2 py-1.5 text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    >
                      {Array.from({ length: maxHeaderChoice }, (_, i) => i + 1).map((rNum) => (
                        <option key={rNum} value={rNum}>
                          Row {rNum}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="space-y-1.5">
                  {FIELD_META.map((fm) => {
                    const currentVal = file.columnMapping[fm.key];
                    const missing = fm.required && currentVal === null;
                    return (
                      <label key={fm.key} className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-medium shrink-0 ${
                            missing ? 'text-red-700' : 'text-slate-600'
                          }`}
                        >
                          {fm.label}
                          {fm.required ? ' *' : ''}
                        </span>
                        <select
                          value={currentVal === null ? '' : String(currentVal)}
                          onChange={(e) => handleMappingChange(fm.key, e.target.value)}
                          className={`w-36 text-xs bg-white border rounded-md px-2 py-1 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${
                            missing ? 'border-red-400 bg-red-50' : 'border-slate-300'
                          }`}
                        >
                          <option value="">— Unmapped —</option>
                          {file.headers.map((h, idx) => (
                            <option key={idx} value={String(idx)}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
