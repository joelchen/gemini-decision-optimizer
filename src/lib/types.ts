export type GitProviderType =
  | 'github'
  | 'gitlab'
  | 'bitbucket'
  | 'gitea'
  | 'forgejo'
  | 'codeberg';

export type SupportedLanguage =
  | 'python'
  | 'typescript'
  | 'javascript'
  | 'go'
  | 'java'
  | 'csharp'
  | 'rust';

export type OptimizationCategory =
  | 'intent_classification'
  | 'sentiment_routing'
  | 'spam_moderation'
  | 'boolean_enum_extraction'
  | 'strict_json_schema'
  | 'guardrail_filtering'
  | 'semantic_routing';

export interface ParsedRepoUrl {
  provider: GitProviderType;
  host: string;
  owner: string;
  repo: string;
  branch?: string;
  originalUrl: string;
  isSelfHosted: boolean;
}

export interface RepoFile {
  path: string;
  content: string;
  language: SupportedLanguage;
  size: number;
}

export type HydrogenSuitability = 'likely_suitable' | 'needs_review' | 'not_suitable';

export interface HydrogenCandidateReview {
  model: 'gemini-4-hydrogen';
  suitability: HydrogenSuitability;
  confidence: number;
  taskSummary: string;
  rationale: string;
  risks: string[];
  suggestedTests: string[];
}

export interface HydrogenReviewStatus {
  model: 'gemini-4-hydrogen';
  status: 'completed' | 'partial' | 'not_configured' | 'unavailable';
  reviewedCandidates: number;
  totalCandidates: number;
  message?: string;
}

export interface DetectedCandidate {
  id: string;
  lineStart: number;
  lineEnd: number;
  originalModel: string;
  originalVendor: 'OpenAI' | 'Anthropic' | 'Google' | 'Meta / Groq';
  category: OptimizationCategory;
  categoryLabel: string;
  reason: string;
  originalSnippet: string;
  replacementSnippet: string;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  originalLatencyMs: number;
  decision1LatencyMs: number;
  originalCostPer1kCalls: number;
  decision1CostPer1kCalls: number;
  hydrogenReview?: HydrogenCandidateReview;
}

export interface DiffToken {
  text: string;
  changed: boolean;
}

export interface AlignedDiffRow {
  rowIndex: number;
  type: 'unchanged' | 'modified' | 'added' | 'removed';
  oldLineNumber: number | null;
  newLineNumber: number | null;
  oldText: string;
  newText: string;
  oldTokens?: DiffToken[];
  newTokens?: DiffToken[];
}

export interface ScannedFileResult {
  path: string;
  language: SupportedLanguage;
  originalContent: string;
  optimizedContent: string;
  candidates: DetectedCandidate[];
  diffRows: AlignedDiffRow[];
  accepted: boolean;
}

export interface RoiSummary {
  totalFilesScanned: number;
  optimizedFilesCount: number;
  totalCandidatesCount: number;
  tokenReductionPercent: number;
  monthlyCostSavingsUsd: number;
  monthlyOriginalCostUsd: number;
  monthlyDecision1CostUsd: number;
  p95LatencySavedMs: number;
  originalP95LatencyMs: number;
  decision1P95LatencyMs: number;
  monthlyRequestsAssumed: number;
}

export interface AudioPitchData {
  transcript: string;
  durationSeconds: number;
  audioBase64?: string;
  voiceName?: string;
  waveformPeaks: number[];
  keyHighlights: string[];
  modelUsed: string;
}

export interface ScanResponse {
  repoInfo: ParsedRepoUrl;
  defaultBranch: string;
  files: ScannedFileResult[];
  roi: RoiSummary;
  pitch: AudioPitchData;
  scannedAt: string;
  sourceMode: 'live_api' | 'sample_repo';
  hydrogenReview?: HydrogenReviewStatus;
}

export interface PullRequestPayload {
  repoUrl: string;
  provider?: GitProviderType;
  baseBranch: string;
  headBranch: string;
  title: string;
  body: string;
  pat?: string;
  files: { path: string; content: string; originalContent?: string }[];
}

export interface PullRequestResult {
  success: boolean;
  prUrl: string;
  prNumber?: number;
  branchName: string;
  baseBranch?: string;
  provider: GitProviderType;
  simulated: boolean;
  message: string;
  repoWebUrl?: string;
  patchContent?: string;
  cliCommands?: string;
}

export interface SampleRepoPreset {
  id: string;
  name: string;
  url: string;
  provider: GitProviderType;
  branch: string;
  description: string;
  badge: string;
  languages: SupportedLanguage[];
}
