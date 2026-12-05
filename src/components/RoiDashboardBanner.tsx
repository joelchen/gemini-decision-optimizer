'use client';

import React from 'react';
import {
  TrendingDown,
  Zap,
  DollarSign,
  GitPullRequest,
  FileCode2,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { GitProviderType, PullRequestResult, RoiSummary } from '@/lib/types';
import { getPrTerminology } from '@/lib/git/url-parser';

interface RoiDashboardBannerProps {
  roi: RoiSummary;
  provider: GitProviderType;
  repoSlug: string;
  onOpenPrModal: () => void;
  createdPrUrl?: string | null;
  createdPrResult?: PullRequestResult | null;
}

export function RoiDashboardBanner({
  roi,
  provider,
  repoSlug,
  onOpenPrModal,
  createdPrUrl,
  createdPrResult,
}: RoiDashboardBannerProps) {
  const prTerm = getPrTerminology(provider);
  const livePrUrl =
    createdPrResult && !createdPrResult.simulated
      ? createdPrResult.prUrl
      : !createdPrResult && createdPrUrl
        ? createdPrUrl
        : null;
  const hasSimulatedPreview = Boolean(createdPrResult && createdPrResult.simulated);

  return (
    <section
      aria-label="ROI and Telemetry Summary"
      data-testid="roi-dashboard-banner"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-6 shadow-sm"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <FileCode2 className="w-4 h-4" />
            <span>
              Scanned {roi.totalFilesScanned} files in {repoSlug} • {roi.totalCandidatesCount}{' '}
              Gemini Decision 1 upgrades active across {roi.optimizedFilesCount} files
            </span>
          </div>
          <h2 className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
            Projected Production Telemetry &amp; Cost Savings
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {livePrUrl && (
            <a
              href={livePrUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="banner-pr-link"
              className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-2 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>
                View Open {prTerm.short}
                {createdPrResult?.prNumber ? ` #${createdPrResult.prNumber}` : ''}
              </span>
            </a>
          )}

          {hasSimulatedPreview && (
            <button
              type="button"
              onClick={onOpenPrModal}
              data-testid="banner-pr-link"
              className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-blue-500/40 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 inline-flex items-center gap-2 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
            >
              <Eye className="w-4 h-4 text-blue-500" />
              <span>View {prTerm.short} Preview &amp; .patch</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPrModal}
            disabled={roi.optimizedFilesCount === 0}
            data-testid="open-pr-modal-btn"
            className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 disabled:opacity-50 shadow-md shadow-emerald-600/20 inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <GitPullRequest className="w-4 h-4" />
            <span>Create Pull Request with Gemini Decision 1</span>
          </button>
        </div>
      </div>

      {/* 3 Primary Telemetry Cards */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Token Reduction */}
        <div
          data-testid="metric-token-reduction"
          className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Estimated Token Reduction
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-50">
              {roi.tokenReductionPercent}%
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              fewer prompt + output tokens
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Replaces verbose JSON/CoT scaffolding with compact structured decision tokens.
          </p>
        </div>

        {/* Card 2: Monthly Cost Savings */}
        <div
          data-testid="metric-cost-savings"
          className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Est. Monthly Cost Savings
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
              ${roi.monthlyCostSavingsUsd.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              / month saved
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Down from ${roi.monthlyOriginalCostUsd.toLocaleString()}/mo to $
            {roi.monthlyDecision1CostUsd.toLocaleString()}/mo at 250k reqs/endpoint.
          </p>
        </div>

        {/* Card 3: P95 Latency Improvement */}
        <div
          data-testid="metric-latency-saved"
          className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              P95 Latency Improvement
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-50">
              -{roi.p95LatencySavedMs.toLocaleString()} ms
            </span>
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
              per request
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Drops P95 response time from {roi.originalP95LatencyMs}ms to{' '}
            {roi.decision1P95LatencyMs}ms with Gemini Decision 1.
          </p>
        </div>
      </div>
    </section>
  );
}
