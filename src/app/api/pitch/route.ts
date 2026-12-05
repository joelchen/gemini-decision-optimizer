import { NextRequest, NextResponse } from 'next/server';
import { generateExecutiveAudioPitch } from '@/lib/gemini/pitch-service';
import { ParsedRepoUrl, RoiSummary, ScannedFileResult } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      repoInfo,
      roi,
      files,
      voiceName,
    }: {
      repoInfo: ParsedRepoUrl;
      roi: RoiSummary;
      files: ScannedFileResult[];
      voiceName?: string;
    } = body;

    if (!repoInfo || !roi) {
      return NextResponse.json(
        { error: 'Missing repository info or ROI summary for audio pitch generation.' },
        { status: 400 }
      );
    }

    const pitch = await generateExecutiveAudioPitch(repoInfo, roi, files || [], voiceName);
    return NextResponse.json({ pitch }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate audio pitch.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
