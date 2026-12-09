import React, { useMemo, useState } from 'react';
import { Code2 } from 'lucide-react';
import { computeLanguageBreakdown } from '../lib/staticAnalyzers';
import type { ProjectFile } from '../types/evotest';

interface LanguageBreakdownProps {
  files: ProjectFile[];
  compact?: boolean;
  onImportProject?: () => void;
  onLoadSampleProject?: () => void;
}

export function LanguageBreakdown({
  files,
  compact = false,
  onImportProject,
  onLoadSampleProject,
}: LanguageBreakdownProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const stats = useMemo(() => computeLanguageBreakdown(files), [files]);
  const totalLines = useMemo(
    () => stats.reduce((sum, item) => sum + item.lines, 0),
    [stats]
  );

  if (stats.length === 0) {
    return (
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Project Language Composition
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            No project loaded
          </span>
        </div>

        <div
          aria-hidden="true"
          className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden"
        />

        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Import a repository or load the sample service to inspect which programming languages
            are used and their exact share by lines and files.
          </p>
          {(onImportProject || onLoadSampleProject) && (
            <div className="flex items-center gap-3 shrink-0">
              {onImportProject && (
                <button
                  type="button"
                  onClick={onImportProject}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  Import Project
                </button>
              )}
              {onLoadSampleProject && (
                <button
                  type="button"
                  onClick={onLoadSampleProject}
                  className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline whitespace-nowrap"
                >
                  Load Sample
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Project language composition"
      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Language Composition
          </h3>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {stats.length} {stats.length === 1 ? 'language' : 'languages'} · {files.length}{' '}
          {files.length === 1 ? 'file' : 'files'} · {totalLines.toLocaleString()} lines
        </div>
      </div>

      {/* Stacked proportion bar */}
      <div
        role="img"
        aria-label={`Languages used: ${stats.map((s) => `${s.name} ${s.percentage.toFixed(1)}%`).join(', ')}`}
        className="h-3 w-full rounded-full overflow-hidden flex gap-0.5 bg-slate-100 dark:bg-slate-800"
      >
        {stats.map((lang) => {
          const isDimmed = hoveredKey !== null && hoveredKey !== lang.key;
          return (
            <div
              key={lang.key}
              onMouseEnter={() => setHoveredKey(lang.key)}
              onMouseLeave={() => setHoveredKey(null)}
              title={`${lang.name}: ${lang.percentage.toFixed(1)}% (${lang.lines.toLocaleString()} lines across ${lang.files} ${lang.files === 1 ? 'file' : 'files'})`}
              style={{
                width: `${Math.max(lang.percentage, 1.5)}%`,
                backgroundColor: lang.color,
              }}
              className={`h-full transition-opacity duration-150 ${
                isDimmed ? 'opacity-35' : 'opacity-100'
              }`}
            />
          );
        })}
      </div>

      {/* Quantitative breakdown */}
      <div
        className={`mt-4 grid gap-x-6 gap-y-2.5 ${
          compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {stats.map((lang) => {
          const isActive = hoveredKey === lang.key;
          return (
            <div
              key={lang.key}
              onMouseEnter={() => setHoveredKey(lang.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex items-center justify-between gap-3 py-1.5 px-2.5 rounded-md transition-colors duration-150 ${
                isActive ? 'bg-slate-100/90 dark:bg-slate-800/70' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: lang.color }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {lang.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {lang.lines.toLocaleString()} {lang.lines === 1 ? 'line' : 'lines'} ·{' '}
                    {lang.files} {lang.files === 1 ? 'file' : 'files'}
                  </div>
                </div>
              </div>
              <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                {lang.percentage.toFixed(1)}%
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
