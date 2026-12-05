import {
  GitProviderType,
  ParsedRepoUrl,
  PullRequestPayload,
  PullRequestResult,
  RepoFile,
} from '../types';
import {
  detectLanguageFromPath,
  getProviderDisplayName,
  getPrTerminology,
  parseRepoUrl,
} from './url-parser';
import { getSampleFilesForRepo, SAMPLE_REPO_PRESETS } from './sample-repos';
import { generateUnifiedGitPatch } from '../scanner/diff-engine';

export interface GitProviderAdapter {
  readonly provider: GitProviderType;
  fetchRepositoryFiles(
    parsedUrl: ParsedRepoUrl,
    options?: { pat?: string; branch?: string; maxFiles?: number }
  ): Promise<{ files: RepoFile[]; defaultBranch: string; sourceMode: 'live_api' | 'sample_repo' }>;
  createPullRequest(
    parsedUrl: ParsedRepoUrl,
    payload: PullRequestPayload
  ): Promise<PullRequestResult>;
}

const MAX_SCAN_FILES = 30;

function isSampleRepo(parsedUrl: ParsedRepoUrl): boolean {
  const fullSlug = `${parsedUrl.owner}/${parsedUrl.repo}`.toLowerCase();
  return SAMPLE_REPO_PRESETS.some((preset) =>
    preset.url.toLowerCase().includes(fullSlug)
  );
}

export function buildPatchPreviewResult(
  parsedUrl: ParsedRepoUrl,
  payload: PullRequestPayload
): PullRequestResult {
  const providerName = getProviderDisplayName(parsedUrl.provider);
  const term = getPrTerminology(parsedUrl.provider);
  const patchContent = generateUnifiedGitPatch(payload.files, {
    title: payload.title,
    headBranch: payload.headBranch,
    baseBranch: payload.baseBranch,
  });

  const safeTitle = payload.title.replace(/"/g, '\\"');
  const cliCommands = [
    `git checkout -b ${payload.headBranch}`,
    `git apply gemini-decision-1.patch`,
    `git add ${payload.files.map((f) => f.path).join(' ')}`,
    `git commit -m "${safeTitle}"`,
    `git push -u origin ${payload.headBranch}`,
  ].join('\n');

  const repoWebUrl = `https://${parsedUrl.host}/${parsedUrl.owner}/${parsedUrl.repo}`;

  return {
    success: true,
    prUrl: '',
    branchName: payload.headBranch,
    baseBranch: payload.baseBranch,
    provider: parsedUrl.provider,
    simulated: true,
    repoWebUrl,
    patchContent,
    cliCommands,
    message: `Generated ${term.singular} Preview & Git .patch for ${parsedUrl.owner}/${parsedUrl.repo}. Provide a ${providerName} Personal Access Token to commit and open a live ${term.singular} automatically.`,
  };
}

/**
 * GitHub REST API v3 Adapter
 */
export class GitHubAdapter implements GitProviderAdapter {
  readonly provider: GitProviderType = 'github';

  async fetchRepositoryFiles(
    parsedUrl: ParsedRepoUrl,
    options?: { pat?: string; branch?: string; maxFiles?: number }
  ): Promise<{ files: RepoFile[]; defaultBranch: string; sourceMode: 'live_api' | 'sample_repo' }> {
    let targetBranch = options?.branch || parsedUrl.branch || 'main';
    if (isSampleRepo(parsedUrl)) {
      return {
        files: getSampleFilesForRepo(parsedUrl.owner, parsedUrl.repo),
        defaultBranch: targetBranch,
        sourceMode: 'sample_repo',
      };
    }

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'gemini-decision-optimizer',
    };
    if (options?.pat) {
      headers.Authorization = `Bearer ${options.pat}`;
    }

    try {
      const apiBase = parsedUrl.isSelfHosted
        ? `https://${parsedUrl.host}/api/v3`
        : 'https://api.github.com';

      let treeRes = await fetch(
        `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
        { headers, signal: AbortSignal.timeout(6000) }
      );

      // If requested branch (e.g. 'main') was not found, check repository default_branch or fallback to 'master'
      if (!treeRes.ok) {
        const repoMetaRes = await fetch(
          `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}`,
          { headers, signal: AbortSignal.timeout(5000) }
        );
        if (repoMetaRes.ok) {
          const repoMeta = await repoMetaRes.json();
          if (repoMeta.default_branch && repoMeta.default_branch !== targetBranch) {
            targetBranch = repoMeta.default_branch;
            treeRes = await fetch(
              `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
              { headers, signal: AbortSignal.timeout(6000) }
            );
          }
        } else if (targetBranch !== 'master') {
          targetBranch = 'master';
          treeRes = await fetch(
            `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/git/trees/master?recursive=1`,
            { headers, signal: AbortSignal.timeout(6000) }
          );
        }
      }

      if (!treeRes.ok) {
        throw new Error(`GitHub tree API returned ${treeRes.status}`);
      }

      const treeData = await treeRes.json();
      const blobs = (treeData.tree || [])
        .filter((item: { type: string; path: string }) => {
          return item.type === 'blob' && detectLanguageFromPath(item.path) !== null;
        })
        .slice(0, options?.maxFiles ?? MAX_SCAN_FILES);

      const files: RepoFile[] = [];
      for (const blob of blobs) {
        const lang = detectLanguageFromPath(blob.path);
        if (!lang) continue;

        const rawUrl = parsedUrl.isSelfHosted
          ? `https://${parsedUrl.host}/${parsedUrl.owner}/${parsedUrl.repo}/raw/${targetBranch}/${blob.path}`
          : `https://raw.githubusercontent.com/${parsedUrl.owner}/${parsedUrl.repo}/${targetBranch}/${blob.path}`;

        const rawRes = await fetch(rawUrl, { headers, signal: AbortSignal.timeout(5000) });
        if (rawRes.ok) {
          const content = await rawRes.text();
          files.push({
            path: blob.path,
            content,
            language: lang,
            size: content.length,
          });
        }
      }

      if (files.length > 0) {
        return { files, defaultBranch: targetBranch, sourceMode: 'live_api' };
      }
    } catch {
      // Fallback to realistic polyglot repository snapshot when offline or rate-limited
    }

    return {
      files: getSampleFilesForRepo(parsedUrl.owner, parsedUrl.repo),
      defaultBranch: targetBranch,
      sourceMode: 'sample_repo',
    };
  }

  async createPullRequest(
    parsedUrl: ParsedRepoUrl,
    payload: PullRequestPayload
  ): Promise<PullRequestResult> {
    const pat = payload.pat?.trim();
    if (!pat) {
      return buildPatchPreviewResult(parsedUrl, payload);
    }

    const apiBase = parsedUrl.isSelfHosted
      ? `https://${parsedUrl.host}/api/v3`
      : 'https://api.github.com';

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${pat}`,
      'Content-Type': 'application/json',
      'User-Agent': 'gemini-decision-optimizer',
    };

    // 1. Verify authenticated user
    const userRes = await fetch(`${apiBase}/user`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!userRes.ok) {
      throw new Error(
        `GitHub authentication failed (HTTP ${userRes.status}). Please verify your Personal Access Token has "repo" or "Contents & Pull requests: Read/Write" permissions.`
      );
    }
    const userData = await userRes.json();
    const viewerLogin: string = userData.login;

    // 2. Inspect target repository metadata & permissions
    const repoRes = await fetch(
      `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}`,
      { headers, signal: AbortSignal.timeout(8000) }
    );
    if (!repoRes.ok) {
      throw new Error(
        `Repository ${parsedUrl.owner}/${parsedUrl.repo} not found on GitHub (HTTP ${repoRes.status}).`
      );
    }
    const repoData = await repoRes.json();
    const canPushDirectly = Boolean(repoData.permissions?.push);

    // 3. Resolve base branch ref on upstream repository
    let resolvedBaseBranch = payload.baseBranch || repoData.default_branch || 'main';
    let baseRefRes = await fetch(
      `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/git/ref/heads/${encodeURIComponent(resolvedBaseBranch)}`,
      { headers, signal: AbortSignal.timeout(8000) }
    );
    if (!baseRefRes.ok && repoData.default_branch && repoData.default_branch !== resolvedBaseBranch) {
      resolvedBaseBranch = repoData.default_branch;
      baseRefRes = await fetch(
        `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/git/ref/heads/${encodeURIComponent(resolvedBaseBranch)}`,
        { headers, signal: AbortSignal.timeout(8000) }
      );
    }
    if (!baseRefRes.ok) {
      throw new Error(
        `Could not locate base branch "${resolvedBaseBranch}" on ${parsedUrl.owner}/${parsedUrl.repo} (HTTP ${baseRefRes.status}).`
      );
    }
    const baseRefData = await baseRefRes.json();
    const baseSha: string = baseRefData.object.sha;

    // 4. Determine target repository for branch & commit (direct repo or automatic fork)
    let pushOwner = parsedUrl.owner;
    let pushRepo = parsedUrl.repo;

    if (!canPushDirectly) {
      const forkRes = await fetch(
        `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/forks`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ default_branch_only: true }),
          signal: AbortSignal.timeout(10000),
        }
      );
      if (!forkRes.ok) {
        const errBody = await forkRes.text();
        throw new Error(
          `You do not have direct push access to ${parsedUrl.owner}/${parsedUrl.repo}, and automatic forking failed (HTTP ${forkRes.status}). Please use a GitHub Personal Access Token (classic) with the "public_repo" scope (fine-grained tokens do not support 3rd-party public repositories): ${errBody}`
        );
      }
      const forkData = await forkRes.json();
      pushOwner = forkData.owner?.login || viewerLogin;
      pushRepo = forkData.name || parsedUrl.repo;

      // Wait briefly for GitHub to finish initializing the fork's Git refs
      for (let attempt = 0; attempt < 8; attempt++) {
        const checkForkRef = await fetch(
          `${apiBase}/repos/${pushOwner}/${pushRepo}/git/commits/${baseSha}`,
          { headers, signal: AbortSignal.timeout(5000) }
        );
        if (checkForkRef.ok) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }

    // 5. Fetch base commit to get base tree SHA
    const baseCommitRes = await fetch(
      `${apiBase}/repos/${pushOwner}/${pushRepo}/git/commits/${baseSha}`,
      { headers, signal: AbortSignal.timeout(8000) }
    );
    if (!baseCommitRes.ok) {
      throw new Error(
        `Failed to read base commit ${baseSha.slice(0, 7)} on ${pushOwner}/${pushRepo} (HTTP ${baseCommitRes.status}).`
      );
    }
    const baseCommitData = await baseCommitRes.json();
    const baseTreeSha: string = baseCommitData.tree.sha;

    // 6. Create Git tree with optimized file contents
    const treeCreateRes = await fetch(
      `${apiBase}/repos/${pushOwner}/${pushRepo}/git/trees`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: payload.files.map((f) => ({
            path: f.path,
            mode: '100644',
            type: 'blob',
            content: f.content,
          })),
        }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!treeCreateRes.ok) {
      const errText = await treeCreateRes.text();
      throw new Error(`Failed to create Git tree on ${pushOwner}/${pushRepo} (HTTP ${treeCreateRes.status}): ${errText}`);
    }
    const newTreeData = await treeCreateRes.json();

    // 7. Create Git commit
    const commitCreateRes = await fetch(
      `${apiBase}/repos/${pushOwner}/${pushRepo}/git/commits`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: payload.title,
          tree: newTreeData.sha,
          parents: [baseSha],
        }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!commitCreateRes.ok) {
      const errText = await commitCreateRes.text();
      throw new Error(`Failed to create Git commit on ${pushOwner}/${pushRepo} (HTTP ${commitCreateRes.status}): ${errText}`);
    }
    const newCommitData = await commitCreateRes.json();

    // 8. Create or update head branch ref on pushOwner/pushRepo
    const existingHeadRef = await fetch(
      `${apiBase}/repos/${pushOwner}/${pushRepo}/git/ref/heads/${encodeURIComponent(payload.headBranch)}`,
      { headers, signal: AbortSignal.timeout(6000) }
    );

    if (existingHeadRef.ok) {
      const updateRefRes = await fetch(
        `${apiBase}/repos/${pushOwner}/${pushRepo}/git/refs/heads/${encodeURIComponent(payload.headBranch)}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ sha: newCommitData.sha, force: true }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!updateRefRes.ok) {
        const errText = await updateRefRes.text();
        throw new Error(`Failed to update branch ${payload.headBranch} (HTTP ${updateRefRes.status}): ${errText}`);
      }
    } else {
      const createRefRes = await fetch(
        `${apiBase}/repos/${pushOwner}/${pushRepo}/git/refs`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            ref: `refs/heads/${payload.headBranch}`,
            sha: newCommitData.sha,
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!createRefRes.ok) {
        const errText = await createRefRes.text();
        throw new Error(`Failed to create branch ${payload.headBranch} (HTTP ${createRefRes.status}): ${errText}`);
      }
    }

    // 9. Open Pull Request on upstream repo (or check if already open)
    const isCrossFork = pushOwner.toLowerCase() !== parsedUrl.owner.toLowerCase();
    const headSpec = isCrossFork ? `${pushOwner}:${payload.headBranch}` : payload.headBranch;

    const prRes = await fetch(
      `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/pulls`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: payload.title,
          body: payload.body,
          head: headSpec,
          base: resolvedBaseBranch,
        }),
        signal: AbortSignal.timeout(10000),
      }
    );

    const preview = buildPatchPreviewResult(parsedUrl, payload);

    if (prRes.ok) {
      const prData = await prRes.json();
      return {
        ...preview,
        prUrl: prData.html_url,
        prNumber: prData.number,
        baseBranch: resolvedBaseBranch,
        simulated: false,
        message: `Created live Pull Request #${prData.number} on GitHub (${parsedUrl.owner}/${parsedUrl.repo}).`,
      };
    }

    // Check if an open PR for this branch already exists
    if (prRes.status === 422) {
      const existingPrsRes = await fetch(
        `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/pulls?head=${encodeURIComponent(headSpec)}&state=open`,
        { headers, signal: AbortSignal.timeout(8000) }
      );
      if (existingPrsRes.ok) {
        const existingPrs = await existingPrsRes.json();
        if (Array.isArray(existingPrs) && existingPrs.length > 0) {
          return {
            ...preview,
            prUrl: existingPrs[0].html_url,
            prNumber: existingPrs[0].number,
            baseBranch: resolvedBaseBranch,
            simulated: false,
            message: `Updated branch ${payload.headBranch} on existing Pull Request #${existingPrs[0].number}.`,
          };
        }
      }
    }

    const prErrText = await prRes.text();
    throw new Error(`GitHub Pull Request creation failed (HTTP ${prRes.status}): ${prErrText}`);
  }
}

/**
 * GitLab REST API v4 Adapter (supports gitlab.com & self-hosted GitLab instances)
 */
export class GitLabAdapter implements GitProviderAdapter {
  readonly provider: GitProviderType = 'gitlab';

  async fetchRepositoryFiles(
    parsedUrl: ParsedRepoUrl,
    options?: { pat?: string; branch?: string; maxFiles?: number }
  ): Promise<{ files: RepoFile[]; defaultBranch: string; sourceMode: 'live_api' | 'sample_repo' }> {
    let targetBranch = options?.branch || parsedUrl.branch || 'main';
    if (isSampleRepo(parsedUrl)) {
      return {
        files: getSampleFilesForRepo(parsedUrl.owner, parsedUrl.repo),
        defaultBranch: targetBranch,
        sourceMode: 'sample_repo',
      };
    }

    const projectId = encodeURIComponent(`${parsedUrl.owner}/${parsedUrl.repo}`);
    const headers: Record<string, string> = {};
    if (options?.pat) {
      headers['PRIVATE-TOKEN'] = options.pat;
    }

    try {
      const apiBase = `https://${parsedUrl.host}/api/v4`;
      let treeRes = await fetch(
        `${apiBase}/projects/${projectId}/repository/tree?ref=${encodeURIComponent(targetBranch)}&recursive=true&per_page=50`,
        { headers, signal: AbortSignal.timeout(6000) }
      );

      if (!treeRes.ok && targetBranch !== 'master') {
        targetBranch = 'master';
        treeRes = await fetch(
          `${apiBase}/projects/${projectId}/repository/tree?ref=master&recursive=true&per_page=50`,
          { headers, signal: AbortSignal.timeout(6000) }
        );
      }

      if (treeRes.ok) {
        const items = await treeRes.json();
        const blobs = (items || [])
          .filter((item: { type: string; path: string }) => {
            return item.type === 'blob' && detectLanguageFromPath(item.path) !== null;
          })
          .slice(0, options?.maxFiles ?? MAX_SCAN_FILES);

        const files: RepoFile[] = [];
        for (const blob of blobs) {
          const lang = detectLanguageFromPath(blob.path);
          if (!lang) continue;
          const filePathEnc = encodeURIComponent(blob.path);
          const rawRes = await fetch(
            `${apiBase}/projects/${projectId}/repository/files/${filePathEnc}/raw?ref=${encodeURIComponent(targetBranch)}`,
            { headers, signal: AbortSignal.timeout(4000) }
          );
          if (rawRes.ok) {
            const content = await rawRes.text();
            files.push({
              path: blob.path,
              content,
              language: lang,
              size: content.length,
            });
          }
        }
        if (files.length > 0) {
          return { files, defaultBranch: targetBranch, sourceMode: 'live_api' };
        }
      }
    } catch {
      // Fallback
    }

    return {
      files: getSampleFilesForRepo(parsedUrl.owner, parsedUrl.repo),
      defaultBranch: targetBranch,
      sourceMode: 'sample_repo',
    };
  }

  async createPullRequest(
    parsedUrl: ParsedRepoUrl,
    payload: PullRequestPayload
  ): Promise<PullRequestResult> {
    const pat = payload.pat?.trim();
    if (!pat) {
      return buildPatchPreviewResult(parsedUrl, payload);
    }

    const apiBase = `https://${parsedUrl.host}/api/v4`;
    const projectIdEnc = encodeURIComponent(`${parsedUrl.owner}/${parsedUrl.repo}`);
    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': pat,
      'Content-Type': 'application/json',
    };

    const projRes = await fetch(`${apiBase}/projects/${projectIdEnc}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!projRes.ok) {
      throw new Error(
        `GitLab authentication or project lookup failed for ${parsedUrl.owner}/${parsedUrl.repo} (HTTP ${projRes.status}). Verify your GitLab Personal Access Token has "api" and "write_repository" scopes.`
      );
    }
    const projData = await projRes.json();
    const resolvedBase = projData.default_branch || payload.baseBranch || 'main';
    const targetProjectId: number = projData.id;

    // Create branch (ignore error if branch already exists)
    await fetch(
      `${apiBase}/projects/${targetProjectId}/repository/branches?branch=${encodeURIComponent(payload.headBranch)}&ref=${encodeURIComponent(resolvedBase)}`,
      { method: 'POST', headers, signal: AbortSignal.timeout(8000) }
    );

    // Commit updated files
    const commitRes = await fetch(
      `${apiBase}/projects/${targetProjectId}/repository/commits`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          branch: payload.headBranch,
          commit_message: payload.title,
          actions: payload.files.map((f) => ({
            action: 'update',
            file_path: f.path,
            content: f.content,
          })),
        }),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!commitRes.ok) {
      const errText = await commitRes.text();
      throw new Error(`Failed to commit files to GitLab branch ${payload.headBranch} (HTTP ${commitRes.status}): ${errText}`);
    }

    // Create Merge Request
    const mrRes = await fetch(`${apiBase}/projects/${targetProjectId}/merge_requests`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        source_branch: payload.headBranch,
        target_branch: resolvedBase,
        title: payload.title,
        description: payload.body,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!mrRes.ok) {
      const errText = await mrRes.text();
      throw new Error(`Failed to open GitLab Merge Request (HTTP ${mrRes.status}): ${errText}`);
    }

    const mrData = await mrRes.json();
    const preview = buildPatchPreviewResult(parsedUrl, payload);
    return {
      ...preview,
      prUrl: mrData.web_url,
      prNumber: mrData.iid,
      baseBranch: resolvedBase,
      simulated: false,
      message: `Created live Merge Request !${mrData.iid} on GitLab (${parsedUrl.owner}/${parsedUrl.repo}).`,
    };
  }
}

/**
 * Bitbucket Cloud v2.0 Adapter
 */
export class BitbucketAdapter implements GitProviderAdapter {
  readonly provider: GitProviderType = 'bitbucket';

  private buildAuthHeader(pat: string): string {
    if (pat.includes(':')) {
      return `Basic ${Buffer.from(pat).toString('base64')}`;
    }
    return `Bearer ${pat}`;
  }

  async fetchRepositoryFiles(
    parsedUrl: ParsedRepoUrl,
    options?: { pat?: string; branch?: string; maxFiles?: number }
  ): Promise<{ files: RepoFile[]; defaultBranch: string; sourceMode: 'live_api' | 'sample_repo' }> {
    const targetBranch = options?.branch || parsedUrl.branch || 'main';
    if (isSampleRepo(parsedUrl)) {
      return {
        files: getSampleFilesForRepo(parsedUrl.owner, parsedUrl.repo),
        defaultBranch: targetBranch,
        sourceMode: 'sample_repo',
      };
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options?.pat) {
      headers.Authorization = this.buildAuthHeader(options.pat);
    }

    try {
      const apiBase = `https://api.bitbucket.org/2.0/repositories/${parsedUrl.owner}/${parsedUrl.repo}`;
      const srcRes = await fetch(
        `${apiBase}/src/${encodeURIComponent(targetBranch)}/?max_depth=3&pagelen=50`,
        { headers, signal: AbortSignal.timeout(6000) }
      );
      if (srcRes.ok) {
        const srcData = await srcRes.json();
        const values = (srcData.values || [])
          .filter((item: { type: string; path: string }) => {
            return item.type === 'commit_file' && detectLanguageFromPath(item.path) !== null;
          })
          .slice(0, options?.maxFiles ?? MAX_SCAN_FILES);

        const files: RepoFile[] = [];
        for (const item of values) {
          const lang = detectLanguageFromPath(item.path);
          if (!lang) continue;
          const rawRes = await fetch(
            `${apiBase}/src/${encodeURIComponent(targetBranch)}/${item.path}`,
            { headers, signal: AbortSignal.timeout(4000) }
          );
          if (rawRes.ok) {
            const content = await rawRes.text();
            files.push({
              path: item.path,
              content,
              language: lang,
              size: content.length,
            });
          }
        }
        if (files.length > 0) {
          return { files, defaultBranch: targetBranch, sourceMode: 'live_api' };
        }
      }
    } catch {
      // Fallback
    }

    return {
      files: getSampleFilesForRepo(parsedUrl.owner, parsedUrl.repo),
      defaultBranch: targetBranch,
      sourceMode: 'sample_repo',
    };
  }

  async createPullRequest(
    parsedUrl: ParsedRepoUrl,
    payload: PullRequestPayload
  ): Promise<PullRequestResult> {
    const pat = payload.pat?.trim();
    if (!pat) {
      return buildPatchPreviewResult(parsedUrl, payload);
    }

    const apiBase = `https://api.bitbucket.org/2.0/repositories/${parsedUrl.owner}/${parsedUrl.repo}`;
    const authHeader = this.buildAuthHeader(pat);
    const jsonHeaders: Record<string, string> = {
      Authorization: authHeader,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };

    // 1. Resolve base branch hash
    const branchRes = await fetch(
      `${apiBase}/refs/branches/${encodeURIComponent(payload.baseBranch)}`,
      { headers: jsonHeaders, signal: AbortSignal.timeout(8000) }
    );
    if (!branchRes.ok) {
      throw new Error(
        `Bitbucket authentication or branch lookup failed for ${parsedUrl.owner}/${parsedUrl.repo} (HTTP ${branchRes.status}). Check your Bitbucket Token / App Password.`
      );
    }
    const branchData = await branchRes.json();
    const baseHash: string = branchData.target.hash;

    // 2. Create new branch
    await fetch(`${apiBase}/refs/branches`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        name: payload.headBranch,
        target: { hash: baseHash },
      }),
      signal: AbortSignal.timeout(8000),
    });

    // 3. Commit modified files via /src endpoint
    const formParams = new URLSearchParams();
    formParams.set('branch', payload.headBranch);
    formParams.set('message', payload.title);
    for (const file of payload.files) {
      formParams.set(file.path, file.content);
    }

    const commitRes = await fetch(`${apiBase}/src`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formParams.toString(),
      signal: AbortSignal.timeout(10000),
    });
    if (!commitRes.ok) {
      const errText = await commitRes.text();
      throw new Error(`Bitbucket commit failed (HTTP ${commitRes.status}): ${errText}`);
    }

    // 4. Create Pull Request
    const prRes = await fetch(`${apiBase}/pullrequests`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        title: payload.title,
        description: payload.body,
        source: { branch: { name: payload.headBranch } },
        destination: { branch: { name: payload.baseBranch } },
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!prRes.ok) {
      const errText = await prRes.text();
      throw new Error(`Bitbucket Pull Request creation failed (HTTP ${prRes.status}): ${errText}`);
    }

    const prData = await prRes.json();
    const preview = buildPatchPreviewResult(parsedUrl, payload);
    return {
      ...preview,
      prUrl: prData.links?.html?.href || `https://bitbucket.org/${parsedUrl.owner}/${parsedUrl.repo}/pull-requests/${prData.id}`,
      prNumber: prData.id,
      baseBranch: payload.baseBranch,
      simulated: false,
      message: `Created live Pull Request #${prData.id} on Bitbucket (${parsedUrl.owner}/${parsedUrl.repo}).`,
    };
  }
}

/**
 * Unified Gitea / Forgejo / Codeberg REST API v1 Adapter
 */
export class GiteaFamilyAdapter implements GitProviderAdapter {
  readonly provider: GitProviderType;

  constructor(provider: 'gitea' | 'forgejo' | 'codeberg') {
    this.provider = provider;
  }

  async fetchRepositoryFiles(
    parsedUrl: ParsedRepoUrl,
    options?: { pat?: string; branch?: string; maxFiles?: number }
  ): Promise<{ files: RepoFile[]; defaultBranch: string; sourceMode: 'live_api' | 'sample_repo' }> {
    let targetBranch = options?.branch || parsedUrl.branch || 'main';
    if (isSampleRepo(parsedUrl)) {
      return {
        files: getSampleFilesForRepo(parsedUrl.owner, parsedUrl.repo),
        defaultBranch: targetBranch,
        sourceMode: 'sample_repo',
      };
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (options?.pat) {
      headers.Authorization = `token ${options.pat}`;
    }

    try {
      const apiBase = `https://${parsedUrl.host}/api/v1`;
      let treeRes = await fetch(
        `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
        { headers, signal: AbortSignal.timeout(5000) }
      );
      if (!treeRes.ok && targetBranch !== 'master') {
        targetBranch = 'master';
        treeRes = await fetch(
          `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/git/trees/master?recursive=1`,
          { headers, signal: AbortSignal.timeout(5000) }
        );
      }

      if (treeRes.ok) {
        const treeData = await treeRes.json();
        const blobs = (treeData.tree || [])
          .filter((item: { type: string; path: string }) => {
            return item.type === 'blob' && detectLanguageFromPath(item.path) !== null;
          })
          .slice(0, options?.maxFiles ?? MAX_SCAN_FILES);

        const files: RepoFile[] = [];
        for (const blob of blobs) {
          const lang = detectLanguageFromPath(blob.path);
          if (!lang) continue;
          const rawRes = await fetch(
            `${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/raw/${blob.path}?ref=${encodeURIComponent(targetBranch)}`,
            { headers, signal: AbortSignal.timeout(4000) }
          );
          if (rawRes.ok) {
            const content = await rawRes.text();
            files.push({
              path: blob.path,
              content,
              language: lang,
              size: content.length,
            });
          }
        }
        if (files.length > 0) {
          return { files, defaultBranch: targetBranch, sourceMode: 'live_api' };
        }
      }
    } catch {
      // Fallback
    }

    return {
      files: getSampleFilesForRepo(parsedUrl.owner, parsedUrl.repo),
      defaultBranch: targetBranch,
      sourceMode: 'sample_repo',
    };
  }

  async createPullRequest(
    parsedUrl: ParsedRepoUrl,
    payload: PullRequestPayload
  ): Promise<PullRequestResult> {
    const pat = payload.pat?.trim();
    if (!pat) {
      return buildPatchPreviewResult(parsedUrl, payload);
    }

    const apiBase = `https://${parsedUrl.host}/api/v1`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `token ${pat}`,
      'Content-Type': 'application/json',
    };

    const repoRes = await fetch(`${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!repoRes.ok) {
      throw new Error(
        `Authentication or repository lookup failed on ${parsedUrl.host} (HTTP ${repoRes.status}). Check your Personal Access Token permissions.`
      );
    }
    const repoData = await repoRes.json();
    const resolvedBase = repoData.default_branch || payload.baseBranch || 'main';
    let pushOwner = parsedUrl.owner;
    let pushRepo = parsedUrl.repo;

    if (!repoData.permissions?.push) {
      const forkRes = await fetch(`${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/forks`, {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(8000),
      });
      if (forkRes.ok) {
        const forkData = await forkRes.json();
        pushOwner = forkData.owner?.login || pushOwner;
        pushRepo = forkData.name || pushRepo;
      }
    }

    // Create branch
    await fetch(`${apiBase}/repos/${pushOwner}/${pushRepo}/branches`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        new_branch_name: payload.headBranch,
        old_branch_name: resolvedBase,
      }),
      signal: AbortSignal.timeout(8000),
    });

    // Commit each file to the new branch
    for (const file of payload.files) {
      const fileUrl = `${apiBase}/repos/${pushOwner}/${pushRepo}/contents/${file.path}`;
      const existingRes = await fetch(
        `${fileUrl}?ref=${encodeURIComponent(payload.headBranch)}`,
        { headers, signal: AbortSignal.timeout(6000) }
      );
      let fileSha: string | undefined;
      if (existingRes.ok) {
        const existingData = await existingRes.json();
        fileSha = existingData.sha;
      }

      const updateRes = await fetch(fileUrl, {
        method: fileSha ? 'PUT' : 'POST',
        headers,
        body: JSON.stringify({
          branch: payload.headBranch,
          content: Buffer.from(file.content).toString('base64'),
          message: payload.title,
          ...(fileSha ? { sha: fileSha } : {}),
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!updateRes.ok) {
        const errText = await updateRes.text();
        throw new Error(`Failed to commit ${file.path} on ${parsedUrl.host} (HTTP ${updateRes.status}): ${errText}`);
      }
    }

    const headSpec =
      pushOwner.toLowerCase() !== parsedUrl.owner.toLowerCase()
        ? `${pushOwner}:${payload.headBranch}`
        : payload.headBranch;

    const prRes = await fetch(`${apiBase}/repos/${parsedUrl.owner}/${parsedUrl.repo}/pulls`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        head: headSpec,
        base: resolvedBase,
        title: payload.title,
        body: payload.body,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!prRes.ok) {
      const errText = await prRes.text();
      throw new Error(`Pull Request creation failed on ${parsedUrl.host} (HTTP ${prRes.status}): ${errText}`);
    }

    const prData = await prRes.json();
    const term = getPrTerminology(this.provider);
    const preview = buildPatchPreviewResult(parsedUrl, payload);
    return {
      ...preview,
      prUrl: prData.html_url || `https://${parsedUrl.host}/${parsedUrl.owner}/${parsedUrl.repo}/pulls/${prData.number}`,
      prNumber: prData.number,
      baseBranch: resolvedBase,
      simulated: false,
      message: `Created live ${term.singular} #${prData.number} on ${parsedUrl.host} (${parsedUrl.owner}/${parsedUrl.repo}).`,
    };
  }
}

export function getGitProviderAdapter(provider: GitProviderType): GitProviderAdapter {
  switch (provider) {
    case 'github':
      return new GitHubAdapter();
    case 'gitlab':
      return new GitLabAdapter();
    case 'bitbucket':
      return new BitbucketAdapter();
    case 'gitea':
    case 'forgejo':
    case 'codeberg':
      return new GiteaFamilyAdapter(provider);
  }
}

export async function ingestRepositoryFromUrl(
  rawUrl: string,
  options?: { pat?: string; branch?: string; providerHint?: GitProviderType }
) {
  const parsedUrl = parseRepoUrl(rawUrl, options?.providerHint);
  const adapter = getGitProviderAdapter(parsedUrl.provider);
  const { files, defaultBranch, sourceMode } = await adapter.fetchRepositoryFiles(parsedUrl, {
    pat: options?.pat,
    branch: options?.branch,
  });

  return {
    parsedUrl,
    adapter,
    files,
    defaultBranch,
    sourceMode,
  };
}
