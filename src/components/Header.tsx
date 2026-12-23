import { Download, Play } from 'lucide-react';

interface HeaderProps {
  hasResults: boolean;
  isExporting: boolean;
  onNavigate: (target: 'upload' | 'results' | 'validation' | 'alternates') => void;
  onPrimaryAction: () => void;
  canCompare: boolean;
}

export function Header({
  hasResults,
  isExporting,
  onNavigate,
  onPrimaryAction,
  canCompare,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single brand wordmark */}
        <a
          href="#upload"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('upload');
          }}
          className="text-lg font-bold tracking-tight text-[#0F2942] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
        >
          QuoteCompare
        </a>

        {/* Zone 2: 4 single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="whitespace-nowrap shrink-0 hover:text-[#0F2942] py-1 border-b-2 border-transparent hover:border-[#0F2942] transition-colors"
          >
            Upload Files
          </button>
          <button
            type="button"
            onClick={() => onNavigate('results')}
            className="whitespace-nowrap shrink-0 hover:text-[#0F2942] py-1 border-b-2 border-transparent hover:border-[#0F2942] transition-colors"
          >
            Results
          </button>
          <button
            type="button"
            onClick={() => onNavigate('validation')}
            className="whitespace-nowrap shrink-0 hover:text-[#0F2942] py-1 border-b-2 border-transparent hover:border-[#0F2942] transition-colors"
          >
            Validation
          </button>
          <button
            type="button"
            onClick={() => onNavigate('alternates')}
            className="whitespace-nowrap shrink-0 hover:text-[#0F2942] py-1 border-b-2 border-transparent hover:border-[#0F2942] transition-colors"
          >
            Alternates
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={hasResults ? isExporting : !canCompare}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F2942] hover:bg-[#163A5C] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
          >
            {hasResults ? (
              <>
                <Download className="w-4 h-4" aria-hidden="true" />
                {isExporting ? 'Exporting…' : 'Export Excel'}
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                Compare Quotations
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
