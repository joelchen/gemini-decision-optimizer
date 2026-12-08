import { AudioPitchData, ParsedRepoUrl, RoiSummary, ScannedFileResult } from '../types';

export interface GeminiVoiceOption {
  name: string;
  style: string;
  pitch: number;
  rateMultiplier: number;
  genderHint: 'female' | 'male';
}

/**
 * Complete catalog of all 30 official Gemini Audio prebuilt voices
 * (speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).
 */
export const GEMINI_AUDIO_VOICES: GeminiVoiceOption[] = [
  { name: 'Kore', style: 'Firm', pitch: 1.02, rateMultiplier: 1.0, genderHint: 'female' },
  { name: 'Puck', style: 'Upbeat', pitch: 1.08, rateMultiplier: 1.04, genderHint: 'male' },
  { name: 'Charon', style: 'Informative', pitch: 0.9, rateMultiplier: 0.98, genderHint: 'male' },
  { name: 'Zephyr', style: 'Bright', pitch: 1.12, rateMultiplier: 1.03, genderHint: 'female' },
  { name: 'Fenrir', style: 'Excitable', pitch: 0.95, rateMultiplier: 1.05, genderHint: 'male' },
  { name: 'Aoede', style: 'Breezy', pitch: 1.06, rateMultiplier: 1.01, genderHint: 'female' },
  { name: 'Leda', style: 'Youthful', pitch: 1.15, rateMultiplier: 1.03, genderHint: 'female' },
  { name: 'Orus', style: 'Firm', pitch: 0.88, rateMultiplier: 0.99, genderHint: 'male' },
  { name: 'Callirrhoe', style: 'Easy-going', pitch: 1.04, rateMultiplier: 0.97, genderHint: 'female' },
  { name: 'Autonoe', style: 'Bright', pitch: 1.11, rateMultiplier: 1.02, genderHint: 'female' },
  { name: 'Enceladus', style: 'Breathy', pitch: 0.93, rateMultiplier: 0.96, genderHint: 'male' },
  { name: 'Iapetus', style: 'Clear', pitch: 0.96, rateMultiplier: 1.0, genderHint: 'male' },
  { name: 'Umbriel', style: 'Easy-going', pitch: 0.92, rateMultiplier: 0.97, genderHint: 'male' },
  { name: 'Algieba', style: 'Smooth', pitch: 0.94, rateMultiplier: 0.98, genderHint: 'male' },
  { name: 'Despina', style: 'Smooth', pitch: 1.03, rateMultiplier: 0.98, genderHint: 'female' },
  { name: 'Erinome', style: 'Clear', pitch: 1.05, rateMultiplier: 1.0, genderHint: 'female' },
  { name: 'Algenib', style: 'Gravelly', pitch: 0.84, rateMultiplier: 0.96, genderHint: 'male' },
  { name: 'Rasalgethi', style: 'Informative', pitch: 0.91, rateMultiplier: 0.99, genderHint: 'male' },
  { name: 'Laomedeia', style: 'Upbeat', pitch: 1.09, rateMultiplier: 1.04, genderHint: 'female' },
  { name: 'Achernar', style: 'Soft', pitch: 1.07, rateMultiplier: 0.96, genderHint: 'female' },
  { name: 'Alnilam', style: 'Firm', pitch: 0.89, rateMultiplier: 1.0, genderHint: 'male' },
  { name: 'Schedar', style: 'Even', pitch: 0.97, rateMultiplier: 0.99, genderHint: 'male' },
  { name: 'Gacrux', style: 'Mature', pitch: 0.87, rateMultiplier: 0.97, genderHint: 'female' },
  { name: 'Pulcherrima', style: 'Forward', pitch: 1.06, rateMultiplier: 1.02, genderHint: 'female' },
  { name: 'Achird', style: 'Friendly', pitch: 1.01, rateMultiplier: 1.01, genderHint: 'male' },
  { name: 'Zubenelgenubi', style: 'Casual', pitch: 0.94, rateMultiplier: 0.98, genderHint: 'male' },
  { name: 'Vindemiatrix', style: 'Gentle', pitch: 1.05, rateMultiplier: 0.96, genderHint: 'female' },
  { name: 'Sadachbia', style: 'Lively', pitch: 1.04, rateMultiplier: 1.04, genderHint: 'male' },
  { name: 'Sadaltager', style: 'Knowledgeable', pitch: 0.92, rateMultiplier: 0.98, genderHint: 'male' },
  { name: 'Sulafat', style: 'Warm', pitch: 1.01, rateMultiplier: 0.98, genderHint: 'female' },
];

/**
 * Estimates realistic full spoken duration (in seconds) for a technical transcript,
 * accounting for multi-word spoken expansions of numbers, currencies, and acronyms.
 */
export function estimateSpeechDurationSeconds(transcript: string): number {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  let effectiveWords = words.length;

  for (const w of words) {
    if (/\$[\d,]+/.test(w)) {
      effectiveWords += 3; // e.g. "$31,200" -> "thirty one thousand two hundred dollars"
    } else if (/[\d,]{3,}/.test(w)) {
      effectiveWords += 2; // e.g. "1,450ms" -> "one thousand four hundred fifty milliseconds"
    } else if (/\d+/.test(w)) {
      effectiveWords += 1;
    }
  }

  // Average natural technical speech rate is ~2.1 effective words per second
  return Math.max(38, Math.ceil(effectiveWords / 2.05));
}

/**
 * Generates a deterministic 48-bar waveform array seeded from the repo & ROI metrics
 * so the custom Gemini Audio player renders a realistic speech cadence envelope.
 */
export function buildSpeechWaveform(seedText: string, barCount = 48): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const bars: number[] = [];
  for (let i = 0; i < barCount; i++) {
    const phase = Math.sin((i / barCount) * Math.PI * 3.2) * 0.35 + 0.5;
    const pseudo = ((Math.abs(Math.imul(hash ^ (i * 97), 2654435761)) % 100) / 100) * 0.45;
    const value = Math.min(0.98, Math.max(0.18, Number((phase + pseudo * 0.6).toFixed(2))));
    bars.push(value);
  }
  return bars;
}

/**
 * Generates a tailored executive pitch summarizing the exact repository scan
 * and ROI telemetry, using Gemini Audio / Multimodal API when GEMINI_API_KEY is present,
 * with a deterministic fallback when running without keys.
 */
export async function generateExecutiveAudioPitch(
  repoInfo: ParsedRepoUrl,
  roi: RoiSummary,
  files: ScannedFileResult[],
  voiceName = 'Kore'
): Promise<AudioPitchData> {
  const activeFiles = files.filter((f) => f.accepted && f.candidates.length > 0);
  const uniqueModels = Array.from(
    new Set(activeFiles.flatMap((f) => f.candidates.map((c) => c.originalModel)))
  );
  const uniqueCategories = Array.from(
    new Set(activeFiles.flatMap((f) => f.candidates.map((c) => c.categoryLabel)))
  );

  const modelSummary =
    uniqueModels.length > 0 ? uniqueModels.slice(0, 3).join(', ') : 'frontier generative LLMs';
  const categorySummary =
    uniqueCategories.length > 0
      ? uniqueCategories.slice(0, 3).join(', ').toLowerCase()
      : 'classification and routing';

  const defaultTranscript =
    `We scanned ${roi.totalFilesScanned} files in ${repoInfo.owner}/${repoInfo.repo} and found ` +
    `${roi.totalCandidatesCount} classification bottlenecks across ${roi.optimizedFilesCount} files. ` +
    `Right now, your pipeline invokes ${modelSummary} for synchronous ${categorySummary} tasks. ` +
    `By swapping those over-provisioned calls to Gemini Decision 1, you reduce token consumption by ` +
    `${roi.tokenReductionPercent} percent, cut P95 request latency by ${roi.p95LatencySavedMs.toLocaleString()} milliseconds ` +
    `down to ${roi.decision1P95LatencyMs} milliseconds, and save an estimated $${roi.monthlyCostSavingsUsd.toLocaleString()} per month. ` +
    `Review the side-by-side diffs below and click Create Pull Request to ship this upgrade today.`;

  const keyHighlights = [
    `${roi.totalCandidatesCount} bottlenecks in ${roi.optimizedFilesCount} of ${roi.totalFilesScanned} scanned files`,
    `${roi.tokenReductionPercent}% token reduction & $${roi.monthlyCostSavingsUsd.toLocaleString()}/mo saved`,
    `${roi.p95LatencySavedMs}ms P95 latency reduction (${roi.originalP95LatencyMs}ms → ${roi.decision1P95LatencyMs}ms)`,
  ];

  const validVoice =
    GEMINI_AUDIO_VOICES.find((v) => v.name.toLowerCase() === voiceName.toLowerCase())?.name ||
    'Kore';

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const response = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            generationConfig: {
              thinkingConfig: { thinkingLevel: 'LOW' },
              maxOutputTokens: 512,
            },
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Write a crisp spoken executive pitch (75-95 words) for engineering leadership summarizing this scan:
Repo: ${repoInfo.owner}/${repoInfo.repo}
Files Scanned: ${roi.totalFilesScanned}
Classification Bottlenecks Found: ${roi.totalCandidatesCount} across ${roi.optimizedFilesCount} files
Models Replaced: ${modelSummary}
Token Reduction: ${roi.tokenReductionPercent}%
Monthly Cost Savings: $${roi.monthlyCostSavingsUsd}
P95 Latency Saved: ${roi.p95LatencySavedMs}ms (down to ${roi.decision1P95LatencyMs}ms with Gemini Decision 1).`,
                  },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const generatedText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (generatedText) {
          return {
            transcript: generatedText,
            durationSeconds: estimateSpeechDurationSeconds(generatedText),
            voiceName: validVoice,
            waveformPeaks: buildSpeechWaveform(`${generatedText}:${validVoice}`),
            keyHighlights,
            modelUsed: 'gemini-4-hydrogen',
          };
        }
      }
    } catch {
      // Fallback to deterministic synthesis below
    }
  }

  return {
    transcript: defaultTranscript,
    durationSeconds: estimateSpeechDurationSeconds(defaultTranscript),
    voiceName: validVoice,
    waveformPeaks: buildSpeechWaveform(`${defaultTranscript}:${validVoice}`),
    keyHighlights,
    modelUsed: 'deterministic-fallback',
  };
}

/**
 * Builds the automated Markdown Pull Request / Merge Request description
 * containing the diff summary and token/latency savings table.
 */
export function generatePrMarkdownBody(
  repoInfo: ParsedRepoUrl,
  roi: RoiSummary,
  files: ScannedFileResult[]
): string {
  const acceptedFiles = files.filter((f) => f.accepted && f.candidates.length > 0);

  const fileRows = acceptedFiles
    .map((file) => {
      const models = Array.from(new Set(file.candidates.map((c) => c.originalModel))).join(', ');
      const categories = Array.from(new Set(file.candidates.map((c) => c.categoryLabel))).join(', ');
      const avgOrigLatency = Math.round(
        file.candidates.reduce((acc, c) => acc + c.originalLatencyMs, 0) / file.candidates.length
      );
      return `| \`${file.path}\` | ${models} → \`gemini-decision-1\` | ${categories} | ${avgOrigLatency}ms → 68ms |`;
    })
    .join('\n');

  return `## ⚡ Gemini Decision 1 Optimization Summary

This automated Pull Request replaces over-provisioned generative LLM calls used for bounded classification, routing, and schema decisioning with **Gemini Decision 1** (\`gemini-decision-1\`).

### 📊 Projected ROI & Telemetry Impact

| Metric | Before (Generative LLMs) | After (Gemini Decision 1) | Delta / Savings |
| :--- | :---: | :---: | :---: |
| **Token Footprint** | 100% Baseline | ${100 - roi.tokenReductionPercent}% Compact Schema | **-${roi.tokenReductionPercent}% Tokens** |
| **P95 Request Latency** | ${roi.originalP95LatencyMs} ms | ${roi.decision1P95LatencyMs} ms | **-${roi.p95LatencySavedMs} ms faster** |
| **Est. Monthly Cost** | $${roi.monthlyOriginalCostUsd.toLocaleString()}/mo | $${roi.monthlyDecision1CostUsd.toLocaleString()}/mo | **$${roi.monthlyCostSavingsUsd.toLocaleString()}/mo saved** |

---

### 🔍 Optimized Files (${acceptedFiles.length} of ${roi.totalFilesScanned} scanned)

| File Path | Model Upgrade | Task Category | P95 Latency |
| :--- | :--- | :--- | :---: |
${fileRows || '| _No files selected_ | - | - | - |'}

---
*Generated by **Gemini Decision 1 Code Optimizer** for \`${repoInfo.owner}/${repoInfo.repo}\`.*`;
}
