import { test, expect } from '@playwright/test';

test.describe('Gemini Decision 1 Code Optimizer & PR Generator E2E', () => {
  test('full user journey: repo ingestion -> multi-file diffs -> Gemini Audio pitch -> PR creation', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Verify Header & Dark/Light Theme Toggle persistence
    const themeToggle = page.getByTestId('theme-toggle');
    await expect(themeToggle).toBeVisible();
    await themeToggle.click();
    await expect(page.locator('html')).toHaveClass(/light/);
    await themeToggle.click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // 2. Open Authentication & Branch Settings drawer and submit a GitLab repository scan
    const authDrawerBtn = page.getByTestId('auth-drawer-toggle');
    await authDrawerBtn.click();
    await expect(page.getByTestId('auth-drawer-panel')).toBeVisible();
    await page.getByTestId('branch-input').fill('main');

    const repoInput = page.getByTestId('repo-url-input');
    await repoInput.fill('https://gitlab.com/finops-core/guardrail-gateway');
    await expect(page.getByTestId('detected-provider-badge')).toContainText('GitLab');

    await page.getByTestId('scan-repo-btn').click();

    // 3. Verify ROI & Telemetry Banner updates for scanned repository
    const roiBanner = page.getByTestId('roi-dashboard-banner');
    await expect(roiBanner).toContainText('finops-core/guardrail-gateway');
    await expect(page.getByTestId('metric-token-reduction')).toContainText('%');
    await expect(page.getByTestId('metric-cost-savings')).toContainText('$');
    await expect(page.getByTestId('metric-latency-saved')).toContainText('ms');

    // 4. Switch back to full 6-language sample repo via quick-fill pill
    await page.getByTestId('sample-pill-omni-router-ai').click();
    await expect(roiBanner).toContainText('acme-ai/omni-support-router');

    // 5. Interact with VS Code-Style Diff Workspace across multiple language tabs
    const rustTab = page.getByTestId('file-tab-crates/guardrail-engine/src/classifier.rs');
    await rustTab.click();
    await expect(page.getByTestId('active-file-path')).toHaveText(
      'crates/guardrail-engine/src/classifier.rs'
    );

    // Toggle between Split View and Unified View
    await page.getByTestId('diff-view-unified').click();
    await expect(page.getByTestId('unified-diff-container')).toBeVisible();
    await page.getByTestId('diff-view-split').click();
    await expect(page.getByTestId('split-diff-container')).toBeVisible();

    // 6. Play Gemini Audio Marketing Pitch & adjust playback speed
    const playToggle = page.getByTestId('audio-play-toggle');
    await playToggle.click();
    await expect(playToggle).toContainText('Pause');

    const speed125 = page.getByTestId('speed-1.25x');
    await speed125.click();
    await expect(page.getByTestId('audio-time-display')).toContainText('(1.25x)');

    // Pause audio and check transcript visibility
    await playToggle.click();
    await expect(page.getByTestId('pitch-transcript')).toContainText('acme-ai/omni-support-router');

    // 7. Open One-Click Pull Request Confirmation Modal and execute PR creation
    await page.getByTestId('open-pr-modal-btn').click();
    const prModal = page.getByTestId('pr-confirmation-modal');
    await expect(prModal).toBeVisible();

    await expect(page.getByTestId('pr-branch-input')).toHaveValue(
      'feat/gemini-decision-1-optimization'
    );
    await expect(page.getByTestId('pr-body-textarea')).toContainText(
      'Gemini Decision 1 Optimization Summary'
    );

    await page.getByTestId('confirm-create-pr-btn').click();

    // Verify PR creation success view, in-app PR preview, .patch download, and valid repo link
    await expect(page.getByTestId('pr-success-view')).toBeVisible();
    await expect(page.getByTestId('in-app-pr-preview')).toBeVisible();
    await expect(page.getByTestId('download-patch-btn')).toHaveAttribute(
      'download',
      'gemini-decision-1.patch'
    );
    const prLink = page.getByTestId('created-pr-link');
    await expect(prLink).toHaveAttribute(
      'href',
      'https://github.com/acme-ai/omni-support-router'
    );
  });

  test('mobile-first 375px viewport responsiveness and 44x44px touch targets', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    const controlsToVerify = [
      page.getByTestId('theme-toggle'),
      page.getByTestId('scan-repo-btn'),
      page.getByTestId('audio-play-toggle'),
      page.getByTestId('speed-1x'),
      page.getByTestId('open-pr-modal-btn'),
    ];

    for (const locator of controlsToVerify) {
      await expect(locator).toBeVisible();
      const box = await locator.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
  });
});
