'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  AlignJustify,
  Check,
  X,
  Sparkles,
  Clock,
  Tag,
  Code2,
} from 'lucide-react';
import { AlignedDiffRow, DiffToken, ScannedFileResult, SupportedLanguage } from '@/lib/types';

interface DiffWorkspaceProps {
  files: ScannedFileResult[];
  activeFilePath: string;
  onSelectFile: (path: string) => void;
  onToggleFileAccepted: (path: string) => void;
}

const LANGUAGE_BADGE_MAP: Record<
  SupportedLanguage,
  { label: string; badgeClass: string }
> = {
  python: {
    label: 'PY',
    badgeClass:
      'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300/60 dark:border-amber-800',
  },
  typescript: {
    label: 'TS',
    badgeClass:
      'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border-blue-300/60 dark:border-blue-800',
  },
  javascript: {
    label: 'JS',
    badgeClass:
      'bg-yellow-100 text-yellow-800 dark:bg-yellow-950/80 dark:text-yellow-300 border-yellow-300/60 dark:border-yellow-800',
  },
  go: {
    label: 'GO',
    badgeClass:
      'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/80 dark:text-cyan-300 border-cyan-300/60 dark:border-cyan-800',
  },
  java: {
    label: 'JAVA',
    badgeClass:
      'bg-orange-100 text-orange-800 dark:bg-orange-950/80 dark:text-orange-300 border-orange-300/60 dark:border-orange-800',
  },
  csharp: {
    label: 'C#',
    badgeClass:
      'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border-purple-300/60 dark:border-purple-800',
  },
  rust: {
    label: 'RS',
    badgeClass:
      'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300/60 dark:border-rose-800',
  },
};

function renderHighlightedTokens(
  text: string,
  tokens: DiffToken[] | undefined,
  side: 'old' | 'new'
) {
  if (!tokens || tokens.length === 0) {
    return <span>{text || ' '}</span>;
  }

  return tokens.map((tok, i) => {
    if (!tok.changed) {
      return <span key={i}>{tok.text}</span>;
    }
    const highlightClass =
      side === 'old'
        ? 'bg-rose-300/70 dark:bg-rose-500/40 text-rose-950 dark:text-rose-100 rounded-xs px-0.5 font-semibold'
        : 'bg-emerald-300/70 dark:bg-emerald-500/40 text-emerald-950 dark:text-emerald-100 rounded-xs px-0.5 font-semibold';
    return (
      <mark key={i} className={highlightClass}>
        {tok.text}
      </mark>
    );
  });
}

export function DiffWorkspace({
  files,
  activeFilePath,
  onSelectFile,
  onToggleFileAccepted,
}: DiffWorkspaceProps) {
  const [viewMode, setViewMode] = useState<'split' | 'unified'>('split');
  const leftPaneRef = useRef<HTMLDivElement | null>(null);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);
  const isSyncingLeft = useRef(false);
  const isSyncingRight = useRef(false);

  // Automatically default to unified view on narrow mobile screens (< 768px)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setViewMode('unified');
    }
  }, []);

  const activeFile =
    files.find((f) => f.path === activeFilePath) || files[0] || null;

  if (!activeFile) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No optimization candidates detected in this repository.
        </p>
      </div>
    );
  }

  const handleLeftScroll = () => {
    if (isSyncingLeft.current) {
      isSyncingLeft.current = false;
      return;
    }
    if (leftPaneRef.current && rightPaneRef.current) {
      isSyncingRight.current = true;
      rightPaneRef.current.scrollTop = leftPaneRef.current.scrollTop;
      rightPaneRef.current.scrollLeft = leftPaneRef.current.scrollLeft;
    }
  };

  const handleRightScroll = () => {
    if (isSyncingRight.current) {
      isSyncingRight.current = false;
      return;
    }
    if (leftPaneRef.current && rightPaneRef.current) {
      isSyncingLeft.current = true;
      leftPaneRef.current.scrollTop = rightPaneRef.current.scrollTop;
      leftPaneRef.current.scrollLeft = rightPaneRef.current.scrollLeft;
    }
  };

  return (
    <section
      aria-label="Interactive Code Diff Workspace"
      data-testid="diff-workspace"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm overflow-hidden"
    >
      {/* Top Horizontal Scrollable File Tabs Bar */}
      <div
        role="tablist"
        aria-label="Scanned Optimization Candidate Files"
        data-testid="file-tabs-bar"
        className="flex items-center overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-900/90 px-2 pt-2 gap-1.5 no-scrollbar"
      >
        {files.map((file) => {
          const isSelected = file.path === activeFile.path;
          const langMeta = LANGUAGE_BADGE_MAP[file.language];
          const shortName = file.path.split('/').pop() || file.path;

          return (
            <button
              key={file.path}
              role="tab"
              type="button"
              aria-selected={isSelected}
              onClick={() => onSelectFile(file.path)}
              data-testid={`file-tab-${file.path}`}
              className={`min-h-[44px] px-3.5 py-2 rounded-t-xl text-xs font-medium flex items-center gap-2 border-t border-x transition-all shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 border-slate-200 dark:border-slate-800 font-semibold shadow-2xs'
                  : 'bg-slate-200/50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 border-transparent hover:bg-slate-200/90 dark:hover:bg-slate-800/60'
              }`}
            >
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${langMeta.badgeClass}`}
              >
                {langMeta.label}
              </span>
              <span className="truncate max-w-[180px]" title={file.path}>
                {shortName}
              </span>
              <span
                data-testid={`file-badge-count-${file.path}`}
                className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white"
              >
                {file.candidates.length}
              </span>
              <span
                className={`w-2 h-2 rounded-full ${
                  file.accepted ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
                }`}
                title={file.accepted ? 'Included in PR' : 'Excluded from PR'}
              />
            </button>
          );
        })}
      </div>

      {/* Active File Action & Metadata Toolbar */}
      <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Code2 className="w-4 h-4 text-blue-500 shrink-0" />
            <span
              data-testid="active-file-path"
              className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 break-all"
            >
              {activeFile.path}
            </span>
          </div>

          {activeFile.candidates.map((cand) => (
            <div
              key={cand.id}
              className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
            >
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100/80 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-medium">
                <Tag className="w-3 h-3" />
                {cand.categoryLabel}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-medium">
                <Clock className="w-3 h-3" />
                {cand.originalModel} ({cand.originalLatencyMs}ms) → Gemini Decision 1 (
                {cand.decision1LatencyMs}ms)
              </span>
              <span className="text-slate-500 dark:text-slate-400">{cand.reason}</span>
              {cand.hydrogenReview && (
                <div className="basis-full mt-1.5 rounded-lg border border-violet-200 dark:border-violet-900/80 bg-violet-50/60 dark:bg-violet-950/20 px-3 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-violet-900 dark:text-violet-200">
                      Hydrogen review
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        cand.hydrogenReview.suitability === 'likely_suitable'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : cand.hydrogenReview.suitability === 'not_suitable'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {cand.hydrogenReview.suitability.replaceAll('_', ' ')}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {Math.round(cand.hydrogenReview.confidence * 100)}% confidence · {cand.hydrogenReview.model}
                    </span>
                  </div>
                  <p className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                    {cand.hydrogenReview.taskSummary}
                  </p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    {cand.hydrogenReview.rationale}
                  </p>
                  {cand.hydrogenReview.risks.length > 0 && (
                    <p className="mt-1 text-rose-700 dark:text-rose-300">
                      <span className="font-semibold">Risks:</span>{' '}
                      {cand.hydrogenReview.risks.join(' · ')}
                    </p>
                  )}
                  {cand.hydrogenReview.suggestedTests.length > 0 && (
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">Suggested tests:</span>{' '}
                      {cand.hydrogenReview.suggestedTests.join(' · ')}
                    </p>
                  )}
                  <p className="mt-1 text-slate-500 dark:text-slate-400">
                    Advisory only; neither the review nor the generated diff proves the migration is valid.
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Controls: Split vs Unified View Toggle + Accept/Reject File Toggle */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Diff layout mode"
            className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('split')}
              data-testid="diff-view-split"
              aria-pressed={viewMode === 'split'}
              className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'split'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Split View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('unified')}
              data-testid="diff-view-unified"
              aria-pressed={viewMode === 'unified'}
              className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'unified'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <AlignJustify className="w-3.5 h-3.5" />
              <span>Unified View</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleFileAccepted(activeFile.path)}
            data-testid="toggle-accept-file"
            aria-pressed={activeFile.accepted}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
              activeFile.accepted
                ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-500'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {activeFile.accepted ? (
              <>
                <Check className="w-4 h-4" />
                <span>Accepted for PR</span>
              </>
            ) : (
              <>
                <X className="w-4 h-4" />
                <span>Rejected (Click to Include)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* VS Code-Style Diff Editor Viewport */}
      {viewMode === 'split' ? (
        <div
          data-testid="split-diff-container"
          className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800"
        >
          {/* LEFT PANE: BEFORE (Original Heavy LLM Invocation) */}
          <div className="min-w-0">
            <div className="px-4 py-2 bg-rose-50/70 dark:bg-rose-950/30 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-rose-800 dark:text-rose-300">
              <span>Before (Heavy Generative LLM)</span>
              <span className="font-mono text-[11px]">Original</span>
            </div>
            <div
              ref={leftPaneRef}
              onScroll={handleLeftScroll}
              data-testid="diff-left-scroll-pane"
              className="overflow-x-auto max-h-[540px] font-mono text-xs leading-6 bg-slate-50/50 dark:bg-slate-950"
            >
              <table className="w-full border-collapse">
                <tbody>
                  {activeFile.diffRows.map((row: AlignedDiffRow) => {
                    const isRemovedOrMod = row.type === 'removed' || row.type === 'modified';
                    const rowBg = isRemovedOrMod
                      ? 'bg-rose-100/75 dark:bg-rose-950/55 text-rose-950 dark:text-rose-100'
                      : 'text-slate-800 dark:text-slate-200';

                    return (
                      <tr
                        key={`left-${row.rowIndex}`}
                        data-testid={`split-left-row-${row.rowIndex}`}
                        className={rowBg}
                      >
                        <td
                          data-testid={`old-line-num-${row.rowIndex}`}
                          className="w-12 select-none text-right pr-3 pl-2 text-[11px] text-slate-400 dark:text-slate-500 border-r border-slate-200/80 dark:border-slate-800/80 font-mono"
                        >
                          {row.oldLineNumber ?? ''}
                        </td>
                        <td className="w-6 select-none text-center font-bold text-rose-600 dark:text-rose-400">
                          {row.oldLineNumber !== null && isRemovedOrMod ? '-' : ' '}
                        </td>
                        <td className="pl-2 pr-4 whitespace-pre">
                          {row.oldLineNumber !== null
                            ? renderHighlightedTokens(row.oldText, row.oldTokens, 'old')
                            : ' '}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT PANE: AFTER (Gemini Decision 1 Upgrade) */}
          <div className="min-w-0">
            <div className="px-4 py-2 bg-emerald-50/70 dark:bg-emerald-950/30 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                After (Gemini Decision 1 SDK)
              </span>
              <span className="font-mono text-[11px]">~68ms P95</span>
            </div>
            <div
              ref={rightPaneRef}
              onScroll={handleRightScroll}
              data-testid="diff-right-scroll-pane"
              className="overflow-x-auto max-h-[540px] font-mono text-xs leading-6 bg-slate-50/50 dark:bg-slate-950"
            >
              <table className="w-full border-collapse">
                <tbody>
                  {activeFile.diffRows.map((row: AlignedDiffRow) => {
                    const isAddedOrMod = row.type === 'added' || row.type === 'modified';
                    const rowBg = isAddedOrMod
                      ? 'bg-emerald-100/75 dark:bg-emerald-950/55 text-emerald-950 dark:text-emerald-100'
                      : 'text-slate-800 dark:text-slate-200';

                    return (
                      <tr
                        key={`right-${row.rowIndex}`}
                        data-testid={`split-right-row-${row.rowIndex}`}
                        className={rowBg}
                      >
                        <td
                          data-testid={`new-line-num-${row.rowIndex}`}
                          className="w-12 select-none text-right pr-3 pl-2 text-[11px] text-slate-400 dark:text-slate-500 border-r border-slate-200/80 dark:border-slate-800/80 font-mono"
                        >
                          {row.newLineNumber ?? ''}
                        </td>
                        <td className="w-6 select-none text-center font-bold text-emerald-600 dark:text-emerald-400">
                          {row.newLineNumber !== null && isAddedOrMod ? '+' : ' '}
                        </td>
                        <td className="pl-2 pr-4 whitespace-pre">
                          {row.newLineNumber !== null
                            ? renderHighlightedTokens(row.newText, row.newTokens, 'new')
                            : ' '}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* UNIFIED INLINE VIEW (Optimized for narrow mobile < 768px & compact reading) */
        <div
          data-testid="unified-diff-container"
          className="overflow-x-auto max-h-[540px] font-mono text-xs leading-6 bg-slate-50/50 dark:bg-slate-950"
        >
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-[11px] text-slate-500 dark:text-slate-400">
                <th className="w-12 py-1.5 text-right pr-2 font-mono">Old</th>
                <th className="w-12 py-1.5 text-right pr-2 font-mono border-r border-slate-200 dark:border-slate-800">
                  New
                </th>
                <th className="w-6 py-1.5 text-center">±</th>
                <th className="py-1.5 pl-2 text-left">Unified Inline Diff</th>
              </tr>
            </thead>
            <tbody>
              {activeFile.diffRows.map((row: AlignedDiffRow) => {
                if (row.type === 'unchanged') {
                  return (
                    <tr
                      key={`uni-${row.rowIndex}`}
                      className="text-slate-800 dark:text-slate-200"
                    >
                      <td className="w-12 select-none text-right pr-2 text-[11px] text-slate-400">
                        {row.oldLineNumber}
                      </td>
                      <td className="w-12 select-none text-right pr-2 text-[11px] text-slate-400 border-r border-slate-200 dark:border-slate-800">
                        {row.newLineNumber}
                      </td>
                      <td className="w-6 select-none text-center"> </td>
                      <td className="pl-2 pr-4 whitespace-pre">{row.oldText}</td>
                    </tr>
                  );
                }

                return (
                  <React.Fragment key={`uni-${row.rowIndex}`}>
                    {row.oldLineNumber !== null && (
                      <tr className="bg-rose-100/75 dark:bg-rose-950/55 text-rose-950 dark:text-rose-100">
                        <td className="w-12 select-none text-right pr-2 text-[11px] text-rose-500">
                          {row.oldLineNumber}
                        </td>
                        <td className="w-12 select-none text-right pr-2 text-[11px] text-slate-400 border-r border-slate-200 dark:border-slate-800">
                          {''}
                        </td>
                        <td className="w-6 select-none text-center font-bold text-rose-600">-</td>
                        <td className="pl-2 pr-4 whitespace-pre">
                          {renderHighlightedTokens(row.oldText, row.oldTokens, 'old')}
                        </td>
                      </tr>
                    )}
                    {row.newLineNumber !== null && (
                      <tr className="bg-emerald-100/75 dark:bg-emerald-950/55 text-emerald-950 dark:text-emerald-100">
                        <td className="w-12 select-none text-right pr-2 text-[11px] text-slate-400">
                          {''}
                        </td>
                        <td className="w-12 select-none text-right pr-2 text-[11px] text-emerald-500 border-r border-slate-200 dark:border-slate-800">
                          {row.newLineNumber}
                        </td>
                        <td className="w-6 select-none text-center font-bold text-emerald-600">
                          +
                        </td>
                        <td className="pl-2 pr-4 whitespace-pre">
                          {renderHighlightedTokens(row.newText, row.newTokens, 'new')}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
