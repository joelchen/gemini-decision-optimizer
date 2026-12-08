import { NextRequest, NextResponse } from 'next/server';
import { ingestRepositoryFromUrl } from '@/lib/git/adapter';
import { scanRepositoryFiles } from '@/lib/scanner/code-scanner';
import { calculateRoiSummary } from '@/lib/scanner/roi-calculator';
import { generateExecutiveAudioPitch } from '@/lib/gemini/pitch-service';
import { reviewCandidatesWithHydrogen } from '@/lib/gemini/hydrogen-analyzer';
import { GitProviderType, ScanResponse } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      repoUrl,
      pat,
      branch,
      providerHint,
    }: {
      repoUrl?: string;
      pat?: string;
      branch?: string;
      providerHint?: GitProviderType;
    } = body;

    if (!repoUrl || typeof repoUrl !== 'string' || !repoUrl.trim()) {
      return NextResponse.json(
        { error: 'Please provide a valid Git repository URL.' },
        { status: 400 }
      );
    }

    const { parsedUrl, files, defaultBranch, sourceMode } = await ingestRepositoryFromUrl(
      repoUrl,
      { pat, branch, providerHint }
    );

    const { totalFilesScanned, candidateFiles } = scanRepositoryFiles(files);
    const roi = calculateRoiSummary(totalFilesScanned, candidateFiles);
    const [semanticReview, pitch] = await Promise.all([
      reviewCandidatesWithHydrogen(candidateFiles),
      generateExecutiveAudioPitch(parsedUrl, roi, candidateFiles),
    ]);

    const responsePayload: ScanResponse = {
      repoInfo: parsedUrl,
      defaultBranch,
      files: semanticReview.files,
      roi,
      pitch,
      scannedAt: new Date().toISOString(),
      sourceMode,
      hydrogenReview: semanticReview.status,
    };

    return NextResponse.json(responsePayload, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to scan repository.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
