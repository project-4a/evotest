import React, { useMemo, useState } from 'react';
import { Code2 } from 'lucide-react';
import { computeLanguageBreakdown } from '../lib/staticAnalyzers';
import type { ProjectFile } from '../types/evotest';

interface LanguageBreakdownProps {
  files: ProjectFile[];
  compact?: boolean;
}

export function LanguageBreakdown({
  files,
  compact = false,
}: LanguageBreakdownProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const stats = useMemo(() => computeLanguageBreakdown(files), [files]);
  const totalLines = useMemo(
    () => stats.reduce((sum, item) => sum + item.lines, 0),
    [stats]
  );

  if (stats.length === 0) {
    return (
      <section className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#52525B] dark:text-[#A1A1AA]" />
            <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
              Project Language Composition
            </h3>
          </div>
          <span className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
            No project loaded
          </span>
        </div>

        <div
          aria-hidden="true"
          className="h-2.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden"
        />

        <p className="mt-4 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
          Language breakdown will appear here automatically once a project is uploaded, showing
          each language&apos;s exact share by lines and files.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Project language composition"
      className="bg-white dark:bg-[#111113] border border-black/[0.08] dark:border-white/10 rounded-xl p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-[#52525B] dark:text-[#A1A1AA]" />
          <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#FAFAFA]">
            Language Composition
          </h3>
        </div>
        <div className="text-xs font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
          {stats.length} {stats.length === 1 ? 'language' : 'languages'} · {files.length}{' '}
          {files.length === 1 ? 'file' : 'files'} · {totalLines.toLocaleString()} lines
        </div>
      </div>

      {/* Stacked proportion bar */}
      <div
        role="img"
        aria-label={`Languages used: ${stats.map((s) => `${s.name} ${s.percentage.toFixed(1)}%`).join(', ')}`}
        className="h-3 w-full rounded-full overflow-hidden flex gap-0.5 bg-black/[0.06] dark:bg-white/[0.08]"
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
              className={`flex items-center justify-between gap-3 py-1.5 px-2.5 rounded-lg transition-colors duration-150 ${
                isActive
                  ? 'bg-black/[0.06] dark:bg-white/10'
                  : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: lang.color }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#09090b] dark:text-[#FAFAFA] truncate">
                    {lang.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
                    {lang.lines.toLocaleString()} {lang.lines === 1 ? 'line' : 'lines'} ·{' '}
                    {lang.files} {lang.files === 1 ? 'file' : 'files'}
                  </div>
                </div>
              </div>
              <div className="font-mono text-xs font-semibold tabular-nums text-[#09090b] dark:text-[#FAFAFA] shrink-0">
                {lang.percentage.toFixed(1)}%
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
