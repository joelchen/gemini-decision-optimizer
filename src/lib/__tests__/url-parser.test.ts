import { describe, expect, it } from 'vitest';
import {
  detectLanguageFromPath,
  getProviderDisplayName,
  getPrTerminology,
  parseRepoUrl,
} from '../git/url-parser';

describe('URL Parser & Multi-Host Git Provider Detection', () => {
  it('parses standard GitHub HTTPS and .git URLs', () => {
    const parsed = parseRepoUrl('https://github.com/acme-ai/omni-support-router.git');
    expect(parsed.provider).toBe('github');
    expect(parsed.owner).toBe('acme-ai');
    expect(parsed.repo).toBe('omni-support-router');
    expect(parsed.isSelfHosted).toBe(false);
  });

  it('parses GitLab cloud and nested group /-/tree/<branch> URLs', () => {
    const parsed = parseRepoUrl(
      'https://gitlab.com/finops-core/platform/guardrail-gateway/-/tree/develop'
    );
    expect(parsed.provider).toBe('gitlab');
    expect(parsed.owner).toBe('finops-core/platform');
    expect(parsed.repo).toBe('guardrail-gateway');
    expect(parsed.branch).toBe('develop');
    expect(parsed.isSelfHosted).toBe(false);
  });

  it('detects self-hosted GitLab instances from hostname patterns', () => {
    const parsed = parseRepoUrl('https://gitlab.internal.corp.net/ai-team/router-service');
    expect(parsed.provider).toBe('gitlab');
    expect(parsed.isSelfHosted).toBe(true);
    expect(parsed.owner).toBe('ai-team');
    expect(parsed.repo).toBe('router-service');
  });

  it('parses Bitbucket repository URLs with branch ref', () => {
    const parsed = parseRepoUrl(
      'https://bitbucket.org/retailcloud/checkout-intent-engine/src/release'
    );
    expect(parsed.provider).toBe('bitbucket');
    expect(parsed.owner).toBe('retailcloud');
    expect(parsed.repo).toBe('checkout-intent-engine');
    expect(parsed.branch).toBe('release');
  });

  it('parses Gitea, Forgejo, and Codeberg URLs accurately', () => {
    const gitea = parseRepoUrl('https://gitea.com/ops/classifier-core');
    expect(gitea.provider).toBe('gitea');
    expect(gitea.owner).toBe('ops');
    expect(gitea.repo).toBe('classifier-core');

    const forgejo = parseRepoUrl('https://next.forgejo.org/federation/moderation-bot');
    expect(forgejo.provider).toBe('forgejo');
    expect(forgejo.owner).toBe('federation');
    expect(forgejo.repo).toBe('moderation-bot');

    const codeberg = parseRepoUrl('https://codeberg.org/fediverse-tools/trust-safety-classifier');
    expect(codeberg.provider).toBe('codeberg');
    expect(codeberg.owner).toBe('fediverse-tools');
    expect(codeberg.repo).toBe('trust-safety-classifier');
  });

  it('supports SCP-style SSH URLs and custom self-hosted hints', () => {
    const sshParsed = parseRepoUrl('git@github.com:org-name/repo-name.git');
    expect(sshParsed.provider).toBe('github');
    expect(sshParsed.owner).toBe('org-name');
    expect(sshParsed.repo).toBe('repo-name');

    const customForgejo = parseRepoUrl('https://git.mycompany.dev/core/engine', 'forgejo');
    expect(customForgejo.provider).toBe('forgejo');
    expect(customForgejo.isSelfHosted).toBe(true);
  });

  it('throws descriptive errors for empty or malformed URLs', () => {
    expect(() => parseRepoUrl('   ')).toThrow(/cannot be empty/i);
    expect(() => parseRepoUrl('https://github.com/only-owner')).toThrow(
      /must include owner and repository name/i
    );
  });

  it('maps file extensions to the 6 supported languages and returns PR/MR terminology', () => {
    expect(detectLanguageFromPath('src/app.py')).toBe('python');
    expect(detectLanguageFromPath('src/index.tsx')).toBe('typescript');
    expect(detectLanguageFromPath('src/worker.js')).toBe('javascript');
    expect(detectLanguageFromPath('pkg/main.go')).toBe('go');
    expect(detectLanguageFromPath('App.java')).toBe('java');
    expect(detectLanguageFromPath('Program.cs')).toBe('csharp');
    expect(detectLanguageFromPath('src/lib.rs')).toBe('rust');
    expect(detectLanguageFromPath('README.md')).toBeNull();

    expect(getPrTerminology('gitlab').short).toBe('MR');
    expect(getPrTerminology('github').short).toBe('PR');
    expect(getProviderDisplayName('codeberg')).toBe('Codeberg');
  });
});
