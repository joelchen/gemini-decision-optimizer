'use client';

import React, { useState } from 'react';
import {
  GitPullRequest,
  GitBranch,
  X,
  CheckCircle2,
  ExternalLink,
  Loader2,
  FileCode,
  KeyRound,
  Download,
  Copy,
  Check,
  HelpCircle,
  Terminal,
  Eye,
} from 'lucide-react';
import {
  GitProviderType,
  ParsedRepoUrl,
  PullRequestResult,
  RoiSummary,
  ScannedFileResult,
} from '@/lib/types';
import {
  getProviderDisplayName,
  getPrTerminology,
  getProviderPatGuide,
} from '@/lib/git/url-parser';
import { generatePrMarkdownBody } from '@/lib/gemini/pitch-service';
import { generateUnifiedGitPatch } from '@/lib/scanner/diff-engine';

interface PullRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  repoInfo: ParsedRepoUrl;
  baseBranch: string;
  roi: RoiSummary;
  files: ScannedFileResult[];
  pat?: string;
  onPatChange?: (pat: string) => void;
  initialCreatedResult?: PullRequestResult | null;
  onPrCreated: (result: PullRequestResult) => void;
}

const ALL_PROVIDERS: GitProviderType[] = [
  'github',
  'gitlab',
  'bitbucket',
  'gitea',
  'forgejo',
  'codeberg',
];

export function PullRequestModal({
  isOpen,
  onClose,
  repoInfo,
  baseBranch,
  roi,
  files,
  pat,
  onPatChange,
  initialCreatedResult,
  onPrCreated,
}: PullRequestModalProps) {
  const acceptedFiles = files.filter((f) => f.accepted && f.candidates.length > 0);
  const prTerm = getPrTerminology(repoInfo.provider);
  const providerName = getProviderDisplayName(repoInfo.provider);

  const [headBranch, setHeadBranch] = useState('feat/gemini-decision-1-optimization');
  const [title, setTitle] = useState(
    `perf(llm): migrate ${acceptedFiles.length} classification gates to Gemini Decision 1 (-${roi.tokenReductionPercent}% tokens)`
  );
  const [body, setBody] = useState(() =>
    generatePrMarkdownBody(repoInfo, roi, acceptedFiles)
  );
  const [modalPat, setModalPat] = useState(pat || '');
  const [showPatHelp, setShowPatHelp] = useState(false);
  const [selectedGuideProvider, setSelectedGuideProvider] = useState<GitProviderType>(
    repoInfo.provider
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<PullRequestResult | null>(
    initialCreatedResult || null
  );
  const [previewTab, setPreviewTab] = useState<'patch' | 'description' | 'cli'>('patch');
  const [copiedPatch, setCopiedPatch] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);

  if (!isOpen) return null;

  const patGuide = getProviderPatGuide(
    selectedGuideProvider,
    selectedGuideProvider === repoInfo.provider ? repoInfo.host : `${selectedGuideProvider}.com`
  );

  const handlePatInputChange = (val: string) => {
    setModalPat(val);
    onPatChange?.(val);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!headBranch.trim() || !title.trim()) {
      setErrorMsg('Branch name and Pull Request title are required.');
      return;
    }

    if (acceptedFiles.length === 0) {
      setErrorMsg('Please accept at least one file optimization before creating a PR.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/pr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: repoInfo.originalUrl,
          provider: repoInfo.provider,
          baseBranch,
          headBranch: headBranch.trim(),
          title: title.trim(),
          body,
          pat: modalPat.trim() || undefined,
          files: acceptedFiles.map((f) => ({
            path: f.path,
            content: f.optimizedContent,
            originalContent: f.originalContent,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to create Pull Request');
      }

      setCreatedResult(data);
      onPrCreated(data);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create Pull Request');
    } finally {
      setIsSubmitting(false);
    }
  };

  const computedPatch =
    createdResult?.patchContent ||
    generateUnifiedGitPatch(
      acceptedFiles.map((f) => ({
        path: f.path,
        content: f.optimizedContent,
        originalContent: f.originalContent,
      })),
      {
        title,
        headBranch,
        baseBranch: createdResult?.baseBranch || baseBranch,
      }
    );

  const computedCliCommands =
    createdResult?.cliCommands ||
    [
      `git checkout -b ${headBranch}`,
      `git apply gemini-decision-1.patch`,
      `git add ${acceptedFiles.map((f) => f.path).join(' ')}`,
      `git commit -m "${title.replace(/"/g, '\\"')}"`,
      `git push -u origin ${headBranch}`,
    ].join('\n');

  const patchDataUri = `data:text/x-patch;charset=utf-8,${encodeURIComponent(computedPatch)}`;
  const realRepoUrl =
    createdResult?.repoWebUrl ||
    `https://${repoInfo.host}/${repoInfo.owner}/${repoInfo.repo}`;

  const handleCopyPatch = async () => {
    try {
      await navigator.clipboard.writeText(computedPatch);
      setCopiedPatch(true);
      setTimeout(() => setCopiedPatch(false), 2000);
    } catch {
      // Clipboard fallback
    }
  };

  const handleCopyCli = async () => {
    try {
      await navigator.clipboard.writeText(computedCliCommands);
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 2000);
    } catch {
      // Clipboard fallback
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pr-modal-title"
      data-testid="pr-confirmation-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <GitPullRequest className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="pr-modal-title"
                className="text-base font-bold text-slate-900 dark:text-slate-50"
              >
                {createdResult
                  ? createdResult.simulated
                    ? `${prTerm.singular} Preview & Downloadable .patch`
                    : `Live ${prTerm.singular} Created on ${providerName}`
                  : `Create Automated ${prTerm.singular} on ${providerName}`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {repoInfo.owner}/{repoInfo.repo} • {acceptedFiles.length} optimized file(s) staged
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            data-testid="close-pr-modal-btn"
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {createdResult ? (
          /* Success / In-App PR Preview View */
          <div data-testid="pr-success-view" className="p-5 sm:p-6 space-y-4">
            <div
              className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                createdResult.simulated
                  ? 'border-blue-500/40 bg-blue-50/80 dark:bg-blue-950/40'
                  : 'border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/50'
              }`}
            >
              <div className="flex items-start gap-3">
                {createdResult.simulated ? (
                  <Eye className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`text-sm font-bold ${
                        createdResult.simulated
                          ? 'text-blue-950 dark:text-blue-100'
                          : 'text-emerald-950 dark:text-emerald-100'
                      }`}
                    >
                      {createdResult.message}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        createdResult.simulated
                          ? 'bg-blue-200/80 dark:bg-blue-900 text-blue-800 dark:text-blue-200'
                          : 'bg-emerald-200/80 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      {createdResult.simulated ? 'In-App Preview & .patch' : `Live ${providerName} ${prTerm.short}`}
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-xs ${
                      createdResult.simulated
                        ? 'text-blue-800 dark:text-blue-300'
                        : 'text-emerald-800 dark:text-emerald-300'
                    }`}
                  >
                    Branch <code className="font-mono font-bold">{createdResult.branchName}</code>{' '}
                    targeting{' '}
                    <code className="font-mono font-bold">
                      {createdResult.baseBranch || baseBranch}
                    </code>
                    .
                  </p>
                </div>
              </div>

              {createdResult.simulated && (
                <button
                  type="button"
                  onClick={() => {
                    setCreatedResult(null);
                    setShowPatHelp(true);
                  }}
                  data-testid="switch-to-pat-btn"
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-blue-400 dark:border-blue-700 bg-white dark:bg-slate-900 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-slate-800 shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Add PAT for Live {prTerm.short}</span>
                </button>
              )}
            </div>

            {/* In-App Pull Request Preview Tabs */}
            <div
              data-testid="in-app-pr-preview"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('patch')}
                    data-testid="preview-tab-patch"
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      previewTab === 'patch'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    Unified .patch Diff ({acceptedFiles.length} file{acceptedFiles.length === 1 ? '' : 's'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('description')}
                    data-testid="preview-tab-description"
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      previewTab === 'description'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {prTerm.short} Description &amp; ROI
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('cli')}
                    data-testid="preview-tab-cli"
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      previewTab === 'cli'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    Git CLI Commands
                  </button>
                </div>

                {previewTab === 'patch' && (
                  <button
                    type="button"
                    onClick={handleCopyPatch}
                    data-testid="copy-patch-btn"
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedPatch ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied .patch</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy .patch</span>
                      </>
                    )}
                  </button>
                )}

                {previewTab === 'cli' && (
                  <button
                    type="button"
                    onClick={handleCopyCli}
                    data-testid="copy-cli-btn"
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCli ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied Commands</span>
                      </>
                    ) : (
                      <>
                        <Terminal className="w-3.5 h-3.5" />
                        <span>Copy CLI Commands</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {previewTab === 'patch' && (
                <div
                  data-testid="patch-preview-code"
                  className="max-h-72 overflow-y-auto p-3.5 font-mono text-xs leading-relaxed space-y-0.5"
                >
                  {computedPatch.split('\n').map((line, idx) => {
                    let lineClass = 'text-slate-600 dark:text-slate-400';
                    if (line.startsWith('+') && !line.startsWith('+++')) {
                      lineClass =
                        'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 px-1.5 rounded-xs';
                    } else if (line.startsWith('-') && !line.startsWith('---')) {
                      lineClass =
                        'bg-rose-500/15 text-rose-800 dark:text-rose-300 px-1.5 rounded-xs';
                    } else if (line.startsWith('@@') || line.startsWith('diff --git')) {
                      lineClass = 'text-cyan-700 dark:text-cyan-400 font-bold pt-1';
                    }
                    return (
                      <div key={idx} className={`whitespace-pre-wrap break-all ${lineClass}`}>
                        {line || ' '}
                      </div>
                    );
                  })}
                </div>
              )}

              {previewTab === 'description' && (
                <div className="max-h-72 overflow-y-auto p-4 space-y-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {title}
                  </div>
                  <pre className="whitespace-pre-wrap font-mono text-xs text-slate-700 dark:text-slate-300">
                    {body}
                  </pre>
                </div>
              )}

              {previewTab === 'cli' && (
                <div className="p-4 space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Download <code className="font-mono">gemini-decision-1.patch</code> below, then
                    run these commands inside your local clone of{' '}
                    <code className="font-mono">
                      {repoInfo.owner}/{repoInfo.repo}
                    </code>
                    :
                  </p>
                  <pre className="p-3 rounded-lg bg-slate-900 text-emerald-300 font-mono text-xs overflow-x-auto">
                    {computedCliCommands}
                  </pre>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                {!createdResult.simulated && createdResult.prUrl ? (
                  <a
                    href={createdResult.prUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="created-pr-link"
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm"
                  >
                    <span>
                      Open {prTerm.singular}{' '}
                      {createdResult.prNumber ? `#${createdResult.prNumber}` : ''} on {providerName}
                    </span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : (
                  <a
                    href={patchDataUri}
                    download="gemini-decision-1.patch"
                    data-testid="download-patch-btn"
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download gemini-decision-1.patch</span>
                  </a>
                )}

                {!createdResult.simulated && (
                  <a
                    href={patchDataUri}
                    download="gemini-decision-1.patch"
                    data-testid="download-patch-btn"
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download .patch</span>
                  </a>
                )}

                {createdResult.simulated && (
                  <a
                    href={realRepoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="created-pr-link"
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Browse {repoInfo.owner}/{repoInfo.repo} on {providerName}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Confirmation Form */
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pr-branch-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  New Optimization Branch
                </label>
                <div className="relative flex items-center">
                  <GitBranch className="w-3.5 h-3.5 text-emerald-500 absolute left-3 pointer-events-none" />
                  <input
                    id="pr-branch-input"
                    type="text"
                    value={headBranch}
                    onChange={(e) => setHeadBranch(e.target.value)}
                    data-testid="pr-branch-input"
                    className="w-full min-h-[44px] pl-8 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Base Branch
                </label>
                <div className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/60 font-mono text-xs text-slate-600 dark:text-slate-400 flex items-center">
                  {baseBranch}
                </div>
              </div>
            </div>

            {/* Personal Access Token (PAT) Field & Provider Instructions */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="pr-modal-pat-input"
                  className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
                  <span>
                    {providerName} Personal Access Token (PAT){' '}
                    <span className="font-normal text-slate-500">
                      — required for live {prTerm.short} creation, or leave blank for In-App Preview &amp; .patch
                    </span>
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowPatHelp((prev) => !prev)}
                  data-testid="pat-instructions-toggle"
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>{showPatHelp ? 'Hide PAT Guide' : 'How to get a PAT?'}</span>
                </button>
              </div>

              <input
                id="pr-modal-pat-input"
                type="password"
                value={modalPat}
                onChange={(e) => handlePatInputChange(e.target.value)}
                placeholder={patGuide.placeholder}
                data-testid="pr-modal-pat-input"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-slate-100"
              />

              {showPatHelp && (
                <div
                  data-testid="pat-instructions-panel"
                  className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/30 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      How to generate a Personal Access Token:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {ALL_PROVIDERS.map((prov) => (
                        <button
                          key={prov}
                          type="button"
                          onClick={() => setSelectedGuideProvider(prov)}
                          data-testid={`pat-guide-tab-${prov}`}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                            selectedGuideProvider === prov
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {getProviderDisplayName(prov)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="text-[11px] font-medium text-blue-800 dark:text-blue-300">
                    Required scopes ({patGuide.providerName}):{' '}
                    <code className="font-mono font-bold">
                      {patGuide.requiredScopes.join(' / ')}
                    </code>
                  </div>

                  <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-300">
                    {patGuide.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>

                  <div className="pt-1">
                    <a
                      href={patGuide.settingsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="pat-provider-settings-link"
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <span>Open {patGuide.providerName} Token Settings</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="pr-title-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {prTerm.singular} Title
              </label>
              <input
                id="pr-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                data-testid="pr-title-input"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="pr-body-textarea"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Auto-Generated Markdown Description &amp; ROI Table
                </label>
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  <FileCode className="w-3 h-3" />
                  Markdown
                </span>
              </div>
              <textarea
                id="pr-body-textarea"
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                data-testid="pr-body-textarea"
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-800 dark:text-slate-200"
              />
            </div>

            {errorMsg && (
              <p
                role="alert"
                data-testid="pr-modal-error"
                className="text-xs font-semibold text-rose-600 dark:text-rose-400"
              >
                {errorMsg}
              </p>
            )}

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                data-testid="confirm-create-pr-btn"
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {modalPat.trim()
                        ? `Committing & Opening ${prTerm.short}...`
                        : `Generating ${prTerm.short} Preview...`}
                    </span>
                  </>
                ) : (
                  <>
                    <GitPullRequest className="w-4 h-4" />
                    <span>
                      {modalPat.trim()
                        ? `Commit & Open Live ${prTerm.singular}`
                        : `Commit & Open ${prTerm.singular}`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
