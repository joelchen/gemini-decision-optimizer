import { RoiSummary, ScannedFileResult } from '../types';

const DEFAULT_MONTHLY_REQUESTS_PER_CANDIDATE = 250_000;

/**
 * Calculates token reduction %, monthly USD savings, and P95 latency improvement
 * across all accepted optimization candidates in the repository.
 */
export function calculateRoiSummary(
  totalFilesScanned: number,
  scannedFiles: ScannedFileResult[],
  monthlyRequestsPerCandidate: number = DEFAULT_MONTHLY_REQUESTS_PER_CANDIDATE
): RoiSummary {
  const activeFiles = scannedFiles.filter((f) => f.accepted && f.candidates.length > 0);
  const allCandidates = activeFiles.flatMap((f) => f.candidates);

  if (allCandidates.length === 0) {
    return {
      totalFilesScanned,
      optimizedFilesCount: 0,
      totalCandidatesCount: 0,
      tokenReductionPercent: 0,
      monthlyCostSavingsUsd: 0,
      monthlyOriginalCostUsd: 0,
      monthlyDecision1CostUsd: 0,
      p95LatencySavedMs: 0,
      originalP95LatencyMs: 0,
      decision1P95LatencyMs: 0,
      monthlyRequestsAssumed: monthlyRequestsPerCandidate,
    };
  }

  let totalOriginalTokens = 0;
  let totalDecision1Tokens = 0;
  let totalMonthlyOriginalCost = 0;
  let totalMonthlyDecision1Cost = 0;
  let sumOriginalLatency = 0;
  let sumDecision1Latency = 0;

  for (const candidate of allCandidates) {
    const candidateTotalTokens = candidate.estimatedInputTokens + candidate.estimatedOutputTokens;
    // Gemini Decision 1 eliminates verbose chain-of-thought & system boilerplate with compact structured decisioning
    const decision1CompactTokens = Math.max(
      24,
      Math.round(candidate.estimatedInputTokens * 0.34 + 8)
    );

    totalOriginalTokens += candidateTotalTokens;
    totalDecision1Tokens += decision1CompactTokens;

    const thousandsOfCalls = monthlyRequestsPerCandidate / 1000;
    totalMonthlyOriginalCost += candidate.originalCostPer1kCalls * thousandsOfCalls;
    totalMonthlyDecision1Cost += candidate.decision1CostPer1kCalls * thousandsOfCalls;

    sumOriginalLatency += candidate.originalLatencyMs;
    sumDecision1Latency += candidate.decision1LatencyMs;
  }

  const tokenReductionPercent = Math.round(
    ((totalOriginalTokens - totalDecision1Tokens) / Math.max(1, totalOriginalTokens)) * 100
  );

  const avgOriginalP95 = Math.round(sumOriginalLatency / allCandidates.length);
  const avgDecision1P95 = Math.round(sumDecision1Latency / allCandidates.length);
  const p95LatencySavedMs = Math.max(0, avgOriginalP95 - avgDecision1P95);

  const monthlyOriginalCostUsd = Math.round(totalMonthlyOriginalCost * 100) / 100;
  const monthlyDecision1CostUsd = Math.round(totalMonthlyDecision1Cost * 100) / 100;
  const monthlyCostSavingsUsd =
    Math.round((monthlyOriginalCostUsd - monthlyDecision1CostUsd) * 100) / 100;

  return {
    totalFilesScanned,
    optimizedFilesCount: activeFiles.length,
    totalCandidatesCount: allCandidates.length,
    tokenReductionPercent,
    monthlyCostSavingsUsd,
    monthlyOriginalCostUsd,
    monthlyDecision1CostUsd,
    p95LatencySavedMs,
    originalP95LatencyMs: avgOriginalP95,
    decision1P95LatencyMs: avgDecision1P95,
    monthlyRequestsAssumed: monthlyRequestsPerCandidate,
  };
}
