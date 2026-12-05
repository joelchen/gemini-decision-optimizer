'use client';

import React, { useState } from 'react';
import {
  Search,
  KeyRound,
  GitBranch,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Globe,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { GitProviderType, SampleRepoPreset } from '@/lib/types';
import { SAMPLE_REPO_PRESETS } from '@/lib/git/sample-repos';
import { getProviderDisplayName, parseRepoUrl } from '@/lib/git/url-parser';

interface RepoIngestionFormProps {
  onScanSubmit: (params: {
    repoUrl: string;
    pat?: string;
    branch?: string;
    providerHint?: GitProviderType;
  }) => Promise<void>;
  isScanning: boolean;
  activeRepoUrl: string;
}

export function RepoIngestionForm({
  onScanSubmit,
  isScanning,
}: RepoIngestionFormProps) {
  const [repoUrl, setRepoUrl] = useState('');
  const [pat, setPat] = useState('');
  const [branch, setBranch] = useState('main');
  const [providerHint, setProviderHint] = useState<GitProviderType | ''>('');
  const [authDrawerOpen, setAuthDrawerOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  let detectedProviderBadge: string | null = null;
  try {
    if (repoUrl.trim()) {
      const parsed = parseRepoUrl(repoUrl, providerHint || undefined);
      detectedProviderBadge = `${getProviderDisplayName(parsed.provider)}${
        parsed.isSelfHosted ? ' (Self-Hosted)' : ''
      }`;
    }
  } catch {
    detectedProviderBadge = null;
  }

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    try {
      parseRepoUrl(repoUrl, providerHint || undefined);
    } catch (err: unknown) {
      setValidationError(
        err instanceof Error ? err.message : 'Please enter a valid Git repository URL.'
      );
      return;
    }

    await onScanSubmit({
      repoUrl: repoUrl.trim(),
      pat: pat.trim() || undefined,
      branch: branch.trim() || 'main',
      providerHint: providerHint || undefined,
    });
  };

  const handleSelectSample = async (preset: SampleRepoPreset) => {
    setValidationError(null);
    setRepoUrl(preset.url);
    setBranch(preset.branch);
    await onScanSubmit({
      repoUrl: preset.url,
      pat: pat.trim() || undefined,
      branch: preset.branch,
      providerHint: preset.provider,
    });
  };

  return (
    <section
      aria-label="Repository Ingestion"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-6 shadow-sm"
    >
      <div className="max-w-3xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80 mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Multi-Host AST &amp; Semantic Scanner • Gemini Decision 1</span>
        </div>
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Scan any Git repository for low-latency LLM routing upgrades
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
          Supports GitHub, GitLab, Bitbucket, Gitea, Forgejo, and Codeberg across Python, TS/JS,
          Go, Java, C#, and Rust.
        </p>
      </div>

      <form onSubmit={handleFormSubmit} className="mt-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center">
              <Search className="w-4 h-4 text-slate-400" />
            </div>
            <input
              type="text"
              value={repoUrl}
              onChange={(e) => {
                setRepoUrl(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="https://github.com/owner/repo or gitlab.com / bitbucket.org / codeberg.org"
              data-testid="repo-url-input"
              aria-label="Git Repository URL"
              className="w-full min-h-[44px] pl-10 pr-28 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {detectedProviderBadge && (
              <div
                data-testid="detected-provider-badge"
                className="absolute inset-y-1.5 right-2 px-2.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1"
              >
                <Globe className="w-3 h-3 text-blue-500" />
                <span>{detectedProviderBadge}</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isScanning}
            data-testid="scan-repo-btn"
            className="min-h-[44px] px-5 py-2.5 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 shadow-sm shadow-blue-500/20 inline-flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Scanning Repo...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Scan Repository</span>
              </>
            )}
          </button>
        </div>

        {validationError && (
          <p
            role="alert"
            data-testid="url-validation-error"
            className="text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            {validationError}
          </p>
        )}

        {/* Collapsible Authentication & Branch Settings Drawer */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setAuthDrawerOpen((prev) => !prev)}
            data-testid="auth-drawer-toggle"
            aria-expanded={authDrawerOpen}
            className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Authentication &amp; Branch Settings (Optional PAT &amp; Target Branch)</span>
            {authDrawerOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {authDrawerOpen && (
            <div
              data-testid="auth-drawer-panel"
              className="mt-2 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <div>
                <label
                  htmlFor="pat-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Personal Access Token (PAT)
                </label>
                <div className="relative">
                  <input
                    id="pat-input"
                    type="password"
                    value={pat}
                    onChange={(e) => setPat(e.target.value)}
                    placeholder="ghp_... / glpat-... (for private repos & live PRs)"
                    data-testid="pat-input"
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="branch-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Target Base Branch
                </label>
                <div className="relative flex items-center">
                  <GitBranch className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    id="branch-input"
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    data-testid="branch-input"
                    className="w-full min-h-[44px] pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="provider-hint-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Self-Hosted Platform Hint
                </label>
                <select
                  id="provider-hint-select"
                  value={providerHint}
                  onChange={(e) => setProviderHint(e.target.value as GitProviderType | '')}
                  data-testid="provider-hint-select"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">Auto-detect from URL</option>
                  <option value="github">GitHub Enterprise</option>
                  <option value="gitlab">GitLab Self-Managed</option>
                  <option value="bitbucket">Bitbucket Data Center</option>
                  <option value="gitea">Gitea Instance</option>
                  <option value="forgejo">Forgejo Instance</option>
                  <option value="codeberg">Codeberg</option>
                </select>
              </div>
            </div>
          )}
        </div>
      </form>

      {/* Demo / Sample Repo Quick-Fill Pills */}
      <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Instant Demo Repositories (no PAT required):</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_REPO_PRESETS.map((preset) => {
            const isSelected = repoUrl.trim().toLowerCase() === preset.url.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectSample(preset)}
                data-testid={`sample-pill-${preset.id}`}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-left text-xs font-medium border transition-all flex items-center gap-2 cursor-pointer ${
                  isSelected
                    ? 'border-blue-500 bg-blue-50/90 dark:bg-blue-950/80 text-blue-700 dark:text-blue-200 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span className="font-semibold">{preset.name}</span>
                <span className="px-2 py-0.5 rounded-md text-[11px] bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {preset.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
