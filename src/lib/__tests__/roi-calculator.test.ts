import { describe, expect, it } from 'vitest';
import { scanRepositoryFiles } from '../scanner/code-scanner';
import { calculateRoiSummary } from '../scanner/roi-calculator';
import { POLYGLOT_SAMPLE_FILES } from '../git/sample-repos';

describe('ROI & Telemetry Savings Calculator', () => {
  it('calculates positive token reduction %, monthly cost savings, and P95 latency reduction', () => {
    const { totalFilesScanned, candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);
    const roi = calculateRoiSummary(totalFilesScanned, candidateFiles, 250_000);

    expect(roi.totalFilesScanned).toBe(7);
    expect(roi.optimizedFilesCount).toBe(6);
    expect(roi.totalCandidatesCount).toBe(7);

    // Token reduction should be around 65-75%
    expect(roi.tokenReductionPercent).toBeGreaterThanOrEqual(60);
    expect(roi.tokenReductionPercent).toBeLessThanOrEqual(85);

    // Latency reduction should be > 1,000ms down to 68ms
    expect(roi.decision1P95LatencyMs).toBe(68);
    expect(roi.originalP95LatencyMs).toBeGreaterThan(1300);
    expect(roi.p95LatencySavedMs).toBe(roi.originalP95LatencyMs - roi.decision1P95LatencyMs);

    // Cost savings should accurately equal original minus Decision 1 cost
    expect(roi.monthlyCostSavingsUsd).toBeGreaterThan(5000);
    expect(roi.monthlyCostSavingsUsd).toBeCloseTo(
      roi.monthlyOriginalCostUsd - roi.monthlyDecision1CostUsd,
      1
    );
  });

  it('recomputes ROI dynamically when files are rejected and returns zeros when all are rejected', () => {
    const { totalFilesScanned, candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);
    const allRejected = candidateFiles.map((f) => ({ ...f, accepted: false }));
    const zeroRoi = calculateRoiSummary(totalFilesScanned, allRejected);

    expect(zeroRoi.optimizedFilesCount).toBe(0);
    expect(zeroRoi.totalCandidatesCount).toBe(0);
    expect(zeroRoi.monthlyCostSavingsUsd).toBe(0);
    expect(zeroRoi.p95LatencySavedMs).toBe(0);
  });
});
