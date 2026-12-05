import { GitProviderType, ParsedRepoUrl, SupportedLanguage } from '../types';

/**
 * Parses a repository URL from GitHub, GitLab (cloud & self-hosted),
 * Bitbucket, Gitea, Forgejo, or Codeberg into structured metadata.
 */
export function parseRepoUrl(rawInput: string, providerHint?: GitProviderType): ParsedRepoUrl {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Repository URL cannot be empty.');
  }

  let normalized = trimmed;

  // Handle SCP-like git@host:owner/repo.git syntax
  const sshMatch = normalized.match(/^git@([^:]+):(.+)$/);
  if (sshMatch) {
    normalized = `https://${sshMatch[1]}/${sshMatch[2]}`;
  } else if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  let urlObj: URL;
  try {
    urlObj = new URL(normalized);
  } catch {
    throw new Error(`Invalid repository URL format: ${rawInput}`);
  }

  const host = urlObj.hostname.toLowerCase();
  const pathSegments = urlObj.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (pathSegments.length < 2) {
    throw new Error(`Repository URL must include owner and repository name: ${rawInput}`);
  }

  const { provider, isSelfHosted } = detectGitProvider(host, providerHint);

  let owner = pathSegments[0];
  let repo = pathSegments[1];
  let branch: string | undefined;

  // GitLab can have nested groups before /-/tree/<branch> or /-/blob/<branch>
  const dashIndex = pathSegments.indexOf('-');
  if (provider === 'gitlab' && dashIndex >= 2) {
    owner = pathSegments.slice(0, dashIndex - 1).join('/');
    repo = pathSegments[dashIndex - 1];
    if (
      (pathSegments[dashIndex + 1] === 'tree' || pathSegments[dashIndex + 1] === 'blob') &&
      pathSegments[dashIndex + 2]
    ) {
      branch = pathSegments[dashIndex + 2];
    }
  } else {
    // Standard /owner/repo/(tree|src|branch)/<branch>
    const refMarker = pathSegments[2];
    if (
      (refMarker === 'tree' || refMarker === 'src' || refMarker === 'branch' || refMarker === 'blob') &&
      pathSegments[3]
    ) {
      branch = pathSegments[3];
    }
  }

  // Strip trailing .git from repo name
  repo = repo.replace(/\.git$/i, '');

  if (!owner || !repo) {
    throw new Error(`Could not extract owner and repository name from URL: ${rawInput}`);
  }

  return {
    provider,
    host,
    owner,
    repo,
    branch,
    originalUrl: trimmed,
    isSelfHosted,
  };
}

export function detectGitProvider(
  host: string,
  providerHint?: GitProviderType
): { provider: GitProviderType; isSelfHosted: boolean } {
  const lower = host.toLowerCase();

  if (lower === 'github.com' || lower.endsWith('.github.com')) {
    return { provider: 'github', isSelfHosted: false };
  }
  if (lower === 'gitlab.com') {
    return { provider: 'gitlab', isSelfHosted: false };
  }
  if (lower === 'bitbucket.org' || lower.endsWith('.bitbucket.org')) {
    return { provider: 'bitbucket', isSelfHosted: false };
  }
  if (lower === 'codeberg.org' || lower.endsWith('.codeberg.org')) {
    return { provider: 'codeberg', isSelfHosted: false };
  }
  if (lower === 'gitea.com' || lower === 'try.gitea.io') {
    return { provider: 'gitea', isSelfHosted: false };
  }
  if (lower === 'forgejo.org' || lower.endsWith('.forgejo.org') || lower === 'next.forgejo.org') {
    return { provider: 'forgejo', isSelfHosted: false };
  }

  // Self-hosted subdomain/hostname pattern heuristics
  if (lower.includes('gitlab')) {
    return { provider: 'gitlab', isSelfHosted: true };
  }
  if (lower.includes('bitbucket')) {
    return { provider: 'bitbucket', isSelfHosted: true };
  }
  if (lower.includes('gitea')) {
    return { provider: 'gitea', isSelfHosted: true };
  }
  if (lower.includes('forgejo')) {
    return { provider: 'forgejo', isSelfHosted: true };
  }
  if (lower.includes('codeberg')) {
    return { provider: 'codeberg', isSelfHosted: true };
  }
  if (lower.includes('github')) {
    return { provider: 'github', isSelfHosted: true };
  }

  if (providerHint) {
    return { provider: providerHint, isSelfHosted: true };
  }

  // Default fallback for custom self-hosted Gitea/Forgejo/GitLab instances
  return { provider: 'gitea', isSelfHosted: true };
}

export function detectLanguageFromPath(filePath: string): SupportedLanguage | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.py') || lower.endsWith('.ipynb')) return 'python';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.cs')) return 'csharp';
  if (lower.endsWith('.rs')) return 'rust';
  return null;
}

export function getProviderDisplayName(provider: GitProviderType): string {
  switch (provider) {
    case 'github':
      return 'GitHub';
    case 'gitlab':
      return 'GitLab';
    case 'bitbucket':
      return 'Bitbucket';
    case 'gitea':
      return 'Gitea';
    case 'forgejo':
      return 'Forgejo';
    case 'codeberg':
      return 'Codeberg';
  }
}

export function getPrTerminology(provider: GitProviderType): {
  singular: string;
  short: string;
} {
  if (provider === 'gitlab') {
    return { singular: 'Merge Request', short: 'MR' };
  }
  return { singular: 'Pull Request', short: 'PR' };
}

export interface ProviderPatGuide {
  providerName: string;
  tokenTypeLabel: string;
  placeholder: string;
  requiredScopes: string[];
  steps: string[];
  settingsUrl: string;
}

export function getProviderPatGuide(
  provider: GitProviderType,
  host: string = 'github.com'
): ProviderPatGuide {
  const cleanHost = host || 'github.com';
  switch (provider) {
    case 'github':
      return {
        providerName: 'GitHub',
        tokenTypeLabel: 'GitHub Personal Access Token (Classic)',
        placeholder: 'ghp_...',
        requiredScopes: ['public_repo (grants permission to fork public repos, push commits, and open PRs)'],
        steps: [
          'Open GitHub Settings → Developer settings → Personal access tokens → Tokens (classic), then select "Generate new token (classic)".',
          'Expand the "repo" category by clicking the arrow or checkbox next to it.',
          'Check only "public_repo" (uncheck the full "repo" parent box if it auto-selects private repo permissions). This single scope grants permission to fork public repos, push commits to your public fork, and open PRs on external public repos.',
        ],
        settingsUrl: `https://${cleanHost}/settings/tokens/new?scopes=public_repo&description=Gemini+Decision+1+Optimizer`,
      };
    case 'gitlab':
      return {
        providerName: 'GitLab',
        tokenTypeLabel: 'GitLab Personal or Project Access Token',
        placeholder: 'glpat-...',
        requiredScopes: ['api', 'write_repository'],
        steps: [
          'Open GitLab User Settings → Access Tokens (or Project Settings → Access Tokens).',
          'Click "Add new token" and enter a token name.',
          'Check the "api" and "write_repository" scopes, then click "Create personal access token".',
        ],
        settingsUrl: `https://${cleanHost}/-/user_settings/personal_access_tokens`,
      };
    case 'bitbucket':
      return {
        providerName: 'Bitbucket',
        tokenTypeLabel: 'Bitbucket Repository Access Token or App Password',
        placeholder: 'ATCTT3x... or username:app_password',
        requiredScopes: ['Repositories: Write', 'Pull requests: Write'],
        steps: [
          'Open Bitbucket Repository Settings → Access tokens (or Personal settings → App passwords).',
          'Create a token with Repositories (Read & Write) and Pull requests (Read & Write) permissions.',
          'For App Passwords, enter as "username:app_password" or paste a Repository Access Token directly.',
        ],
        settingsUrl: 'https://bitbucket.org/account/settings/app-passwords/',
      };
    case 'codeberg':
      return {
        providerName: 'Codeberg',
        tokenTypeLabel: 'Codeberg Personal Access Token',
        placeholder: '40-character Codeberg hex token...',
        requiredScopes: ['repository (read & write)'],
        steps: [
          'Open Codeberg Settings → Applications → Manage Access Tokens.',
          'Enter a Token Name (e.g., "Gemini Decision 1 Optimizer").',
          'Under Select permissions, set "repository" to "Read and Write", then click "Generate Token".',
        ],
        settingsUrl: 'https://codeberg.org/user/settings/applications',
      };
    case 'forgejo':
      return {
        providerName: 'Forgejo',
        tokenTypeLabel: 'Forgejo Application Access Token',
        placeholder: 'Forgejo access token...',
        requiredScopes: ['repository (read & write)'],
        steps: [
          `Open ${cleanHost} User Settings → Applications → Generate New Token.`,
          'Select "Read and Write" for the "repository" scope.',
          'Click "Generate Token" and paste it below.',
        ],
        settingsUrl: `https://${cleanHost}/user/settings/applications`,
      };
    case 'gitea':
    default:
      return {
        providerName: 'Gitea',
        tokenTypeLabel: 'Gitea Application Access Token',
        placeholder: 'Gitea access token...',
        requiredScopes: ['repository (read & write)'],
        steps: [
          `Open ${cleanHost} Settings → Applications → Generate New Token.`,
          'Select "Read and Write" for the "repository" permission.',
          'Click "Generate Token" and paste it below.',
        ],
        settingsUrl: `https://${cleanHost}/user/settings/applications`,
      };
  }
}
