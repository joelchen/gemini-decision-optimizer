import { afterEach, describe, expect, it, vi } from 'vitest';
import { POLYGLOT_SAMPLE_FILES } from '../git/sample-repos';
import { scanRepositoryFiles } from '../scanner/code-scanner';
import { reviewCandidatesWithHydrogen } from '../gemini/hydrogen-analyzer';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Gemini 4 Hydrogen semantic reviewer', () => {
  it('keeps static scanning available when no API key is configured', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const { candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);

    const result = await reviewCandidatesWithHydrogen(candidateFiles);

    expect(result.status.status).toBe('not_configured');
    expect(result.status.reviewedCandidates).toBe(0);
    expect(result.files).toHaveLength(candidateFiles.length);
    expect(result.files[0].candidates[0].hydrogenReview).toBeUndefined();
  });

  it('attaches a validated model review to the matching candidate', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    const { candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);
    const candidate = candidateFiles[0].candidates[0];
    const responseBody = {
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  reviews: [
                    {
                      id: candidate.id,
                      suitability: 'needs_review',
                      confidence: 0.82,
                      taskSummary: 'Bounded routing candidate',
                      rationale: 'The snippet suggests routing but the target SDK is not verified.',
                      risks: ['Target endpoint and schema compatibility are unverified.'],
                      suggestedTests: ['Run contract tests against representative inputs.'],
                    },
                  ],
                }),
              },
            ],
          },
        },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => responseBody,
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await reviewCandidatesWithHydrogen(candidateFiles);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0][0])).toContain('gemini-4-hydrogen:generateContent');
    expect(result.status.status).toBe('partial');
    expect(result.status.reviewedCandidates).toBe(1);
    expect(result.files[0].candidates[0].hydrogenReview).toMatchObject({
      model: 'gemini-4-hydrogen',
      suitability: 'needs_review',
      confidence: 0.82,
      taskSummary: 'Bounded routing candidate',
    });
    // A semantic assessment is not allowed to silently rewrite or change acceptance.
    expect(result.files[0].optimizedContent).toBe(candidateFiles[0].optimizedContent);
    expect(result.files[0].accepted).toBe(candidateFiles[0].accepted);
  });

  it('retains static results if the model API returns an error', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    const { candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429 }));

    const result = await reviewCandidatesWithHydrogen(candidateFiles);

    expect(result.status.status).toBe('unavailable');
    expect(result.status.message).toContain('HTTP 429');
    expect(result.files).toHaveLength(candidateFiles.length);
    expect(result.files.some((file) => file.candidates.some((c) => c.hydrogenReview))).toBe(false);
  });
});
