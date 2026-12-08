'use client';

import React, { useMemo, useState } from 'react';
import { HeaderBar } from './HeaderBar';
import { RepoIngestionForm } from './RepoIngestionForm';
import { RoiDashboardBanner } from './RoiDashboardBanner';
import { GeminiAudioPlayer } from './GeminiAudioPlayer';
import { DiffWorkspace } from './DiffWorkspace';
import { PullRequestModal } from './PullRequestModal';
import {
  GitProviderType,
  PullRequestResult,
  ScanResponse,
  ScannedFileResult,
} from '@/lib/types';
import { parseRepoUrl } from '@/lib/git/url-parser';
import { POLYGLOT_SAMPLE_FILES, SAMPLE_REPO_PRESETS } from '@/lib/git/sample-repos';
import { scanRepositoryFiles } from '@/lib/scanner/code-scanner';
import { calculateRoiSummary } from '@/lib/scanner/roi-calculator';
import {
  buildSpeechWaveform,
  estimateSpeechDurationSeconds,
} from '@/lib/gemini/pitch-service';

function buildInitialScanState(): ScanResponse {
  const defaultPreset = SAMPLE_REPO_PRESETS[0];
  const repoInfo = parseRepoUrl(defaultPreset.url, defaultPreset.provider);
  const { totalFilesScanned, candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);
  const roi = calculateRoiSummary(totalFilesScanned, candidateFiles);

  const transcript =
    `We scanned ${roi.totalFilesScanned} files in ${repoInfo.owner}/${repoInfo.repo} and found ` +
    `${roi.totalCandidatesCount} classification bottlenecks across ${roi.optimizedFilesCount} files. ` +
    `Right now, your pipeline invokes OpenAI GPT-4o, Claude 3.5 Sonnet, and OpenAI o1 Reasoning for synchronous ` +
    `intent classification, guardrail & policy gate, and sentiment & churn routing tasks. ` +
    `By swapping those over-provisioned calls to Gemini Decision 1, you reduce token consumption by ` +
    `${roi.tokenReductionPercent} percent, cut P95 request latency by ${roi.p95LatencySavedMs.toLocaleString()} milliseconds ` +
    `down to ${roi.decision1P95LatencyMs} milliseconds, and save an estimated $${roi.monthlyCostSavingsUsd.toLocaleString()} per month. ` +
    `Review the side-by-side diffs below and click Create Pull Request to ship this upgrade today.`;

  return {
    repoInfo,
    defaultBranch: defaultPreset.branch,
    files: candidateFiles,
    roi,
    pitch: {
      transcript,
      durationSeconds: estimateSpeechDurationSeconds(transcript),
      voiceName: 'Kore',
      waveformPeaks: buildSpeechWaveform(transcript),
      keyHighlights: [
        `${roi.totalCandidatesCount} bottlenecks in ${roi.optimizedFilesCount} of ${roi.totalFilesScanned} scanned files`,
        `${roi.tokenReductionPercent}% token reduction & $${roi.monthlyCostSavingsUsd.toLocaleString()}/mo saved`,
        `${roi.p95LatencySavedMs}ms P95 latency reduction (${roi.originalP95LatencyMs}ms → ${roi.decision1P95LatencyMs}ms)`,
      ],
      modelUsed: 'deterministic-fallback',
    },
    scannedAt: new Date().toISOString(),
    sourceMode: 'sample_repo',
    hydrogenReview: {
      model: 'gemini-4-hydrogen',
      status: 'not_configured',
      reviewedCandidates: 0,
      totalCandidates: roi.totalCandidatesCount,
      message: 'Sample preview uses static analysis. Configure GEMINI_API_KEY to enable Hydrogen semantic review on repository scans.',
    },
  };
}

export function OptimizerApp() {
  const initialData = useMemo(() => buildInitialScanState(), []);

  const [scanData, setScanData] = useState<ScanResponse>(initialData);
  const [files, setFiles] = useState<ScannedFileResult[]>(initialData.files);
  const [activeFilePath, setActiveFilePath] = useState<string>(
    initialData.files[0]?.path || ''
  );
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [currentPat, setCurrentPat] = useState<string | undefined>(undefined);
  const [prModalOpen, setPrModalOpen] = useState(false);
  const [createdPrResult, setCreatedPrResult] = useState<PullRequestResult | null>(null);

  // Dynamically recompute ROI whenever user toggles file accept/reject
  const liveRoi = useMemo(
    () => calculateRoiSummary(scanData.roi.totalFilesScanned, files),
    [scanData.roi.totalFilesScanned, files]
  );

  const handleScanSubmit = async ({
    repoUrl,
    pat,
    branch,
    providerHint,
  }: {
    repoUrl: string;
    pat?: string;
    branch?: string;
    providerHint?: GitProviderType;
  }) => {
    setIsScanning(true);
    setScanError(null);
    setCurrentPat(pat);
    setCreatedPrResult(null);

    try {
      const response = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl, pat, branch, providerHint }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Repository scan failed.');
      }

      const scanResult = data as ScanResponse;
      setScanData(scanResult);
      setFiles(scanResult.files);
      setActiveFilePath(scanResult.files[0]?.path || '');
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : 'Repository scan failed.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleToggleFileAccepted = (filePath: string) => {
    setFiles((prev) =>
      prev.map((file) =>
        file.path === filePath ? { ...file, accepted: !file.accepted } : file
      )
    );
  };

  const repoSlug = `${scanData.repoInfo.owner}/${scanData.repoInfo.repo}`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <HeaderBar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <RepoIngestionForm
          onScanSubmit={handleScanSubmit}
          isScanning={isScanning}
          activeRepoUrl={scanData.repoInfo.originalUrl}
        />

        {scanError && (
          <div
            role="alert"
            data-testid="scan-error-banner"
            className="p-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-xs sm:text-sm font-medium text-rose-800 dark:text-rose-200"
          >
            {scanError}
          </div>
        )}

        {scanData.hydrogenReview && (
          <div
            role="status"
            data-testid="hydrogen-review-status"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                <span aria-hidden="true" className="text-violet-600 dark:text-violet-400">✦</span>
                Gemini 4 Hydrogen semantic review
              </span>
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-600 dark:text-slate-300">
                {scanData.hydrogenReview.reviewedCandidates}/{scanData.hydrogenReview.totalCandidates} candidates reviewed
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {scanData.hydrogenReview.message || 'Review suitability, risks, and test suggestions below. AI review does not verify or apply patches.'}
            </p>
          </div>
        )}

        <RoiDashboardBanner
          roi={liveRoi}
          provider={scanData.repoInfo.provider}
          repoSlug={repoSlug}
          onOpenPrModal={() => setPrModalOpen(true)}
          createdPrUrl={createdPrResult?.prUrl}
          createdPrResult={createdPrResult}
        />

        <GeminiAudioPlayer pitch={scanData.pitch} />

        <DiffWorkspace
          files={files}
          activeFilePath={activeFilePath}
          onSelectFile={setActiveFilePath}
          onToggleFileAccepted={handleToggleFileAccepted}
        />
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-5 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        Gemini Decision 1 Code Optimizer &amp; PR Generator • Built for high-speed,
        ultra-low-latency structured decisioning
      </footer>

      <PullRequestModal
        key={`${repoSlug}-${liveRoi.optimizedFilesCount}-${prModalOpen}`}
        isOpen={prModalOpen}
        onClose={() => setPrModalOpen(false)}
        repoInfo={scanData.repoInfo}
        baseBranch={scanData.defaultBranch}
        roi={liveRoi}
        files={files}
        pat={currentPat}
        onPatChange={setCurrentPat}
        initialCreatedResult={createdPrResult}
        onPrCreated={(result) => setCreatedPrResult(result)}
      />
    </div>
  );
}
