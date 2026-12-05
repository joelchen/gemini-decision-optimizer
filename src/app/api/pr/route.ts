import { NextRequest, NextResponse } from 'next/server';
import { getGitProviderAdapter } from '@/lib/git/adapter';
import { parseRepoUrl } from '@/lib/git/url-parser';
import { PullRequestPayload } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const payload: PullRequestPayload = await request.json();

    if (!payload.repoUrl || !payload.headBranch || !payload.title) {
      return NextResponse.json(
        { error: 'Repository URL, branch name, and PR title are required.' },
        { status: 400 }
      );
    }

    if (!payload.files || payload.files.length === 0) {
      return NextResponse.json(
        { error: 'At least one optimized file must be accepted to create a Pull Request.' },
        { status: 400 }
      );
    }

    const parsedUrl = parseRepoUrl(payload.repoUrl, payload.provider);
    const adapter = getGitProviderAdapter(parsedUrl.provider);
    const prResult = await adapter.createPullRequest(parsedUrl, payload);

    return NextResponse.json(prResult, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create Pull Request.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
