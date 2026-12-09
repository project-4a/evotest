import React, { useMemo, useState } from 'react';
import { diffLines } from 'diff';
import { Check, Edit3, Loader2, X } from 'lucide-react';
import type { Finding } from '../types/evotest';

interface PatchReviewModalProps {
  finding: Finding;
  isApplying: boolean;
  onApproveAndApply: (finding: Finding, finalCode: string) => void;
  onReject: (finding: Finding) => void;
  onClose: () => void;
}

export function PatchReviewModal({
  finding,
  isApplying,
  onApproveAndApply,
  onReject,
  onClose,
}: PatchReviewModalProps) {
  const [draftCode, setDraftCode] = useState(finding.editedCode ?? finding.proposedCode);
  const [editing, setEditing] = useState(false);

  const diffChunks = useMemo(() => {
    return diffLines(finding.originalSnippet || '', draftCode || '');
  }, [finding.originalSnippet, draftCode]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="patch-review-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {finding.issueCode} · {finding.filePath}:L{finding.startLine}-L{finding.endLine}
            </div>
            <h2
              id="patch-review-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5"
            >
              Patch Review — {finding.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close patch review dialog"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <p className="text-slate-600 dark:text-slate-400">
            Developer approval is strictly required. Applying this patch updates the working copy,
            runs automated re-testing, and records an RL feedback signal in Long-Term Memory.
          </p>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            {editing ? 'View Unified Diff' : 'Edit Proposed Patch'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {editing ? (
            <div>
              <label
                htmlFor="patch-editor-textarea"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2"
              >
                Editable Replacement Snippet
              </label>
              <textarea
                id="patch-editor-textarea"
                rows={12}
                value={draftCode}
                onChange={(e) => setDraftCode(e.target.value)}
                spellCheck={false}
                className="w-full p-4 font-mono text-xs leading-6 bg-[#FAFBFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Unified Diff · Original vs Proposed Patch
              </div>
              <pre className="p-3 text-xs font-mono leading-6 overflow-x-auto bg-[#FAFBFC] dark:bg-[#0B0F17]">
                {diffChunks.map((part, idx) => {
                  const lines = part.value.replace(/\n$/, '').split('\n');
                  return lines.map((line, lineIdx) => {
                    const bgClass = part.added
                      ? 'bg-emerald-500/12 text-emerald-900 dark:text-emerald-300'
                      : part.removed
                        ? 'bg-red-500/12 text-red-900 dark:text-red-300'
                        : 'text-slate-700 dark:text-slate-300';
                    const prefix = part.added ? '+' : part.removed ? '-' : ' ';
                    return (
                      <div key={`${idx}-${lineIdx}`} className={`px-2 whitespace-pre ${bgClass}`}>
                        <span className="inline-block w-5 select-none opacity-70">{prefix}</span>
                        <span>{line}</span>
                      </div>
                    );
                  });
                })}
              </pre>
            </div>
          )}

          <div className="text-xs text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-200">
              Recommendation:{' '}
            </span>
            {finding.recommendation}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-slate-900/40">
          <button
            type="button"
            disabled={isApplying}
            onClick={() => onReject(finding)}
            className="px-4 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-md transition-colors"
          >
            Reject Proposal
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isApplying}
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isApplying || !draftCode.trim()}
              onClick={() => onApproveAndApply(finding, draftCode)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-md transition-colors"
            >
              {isApplying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Applying & Re-Testing...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Approve, Apply & Re-Test
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
