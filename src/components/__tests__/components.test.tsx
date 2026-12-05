import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider, THEME_STORAGE_KEY } from '../ThemeProvider';
import { HeaderBar } from '../HeaderBar';
import { DiffWorkspace } from '../DiffWorkspace';
import { GeminiAudioPlayer } from '../GeminiAudioPlayer';
import { PullRequestModal } from '../PullRequestModal';
import { POLYGLOT_SAMPLE_FILES } from '@/lib/git/sample-repos';
import { scanRepositoryFiles } from '@/lib/scanner/code-scanner';
import { calculateRoiSummary } from '@/lib/scanner/roi-calculator';
import { parseRepoUrl } from '@/lib/git/url-parser';
import { buildSpeechWaveform } from '@/lib/gemini/pitch-service';

describe('UI Component Tests (Theme, DiffWorkspace, AudioPlayer, PR Modal)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark', 'light');
  });

  it('persists Dark/Light theme toggle in localStorage and updates documentElement class', () => {
    render(
      <ThemeProvider>
        <HeaderBar />
      </ThemeProvider>
    );

    const toggleBtn = screen.getByTestId('theme-toggle');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(toggleBtn);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);

    fireEvent.click(toggleBtn);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('switches file tabs, aligns old/new line numbers, toggles split/unified views, and toggles file acceptance', () => {
    const { candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);
    const onSelectFile = vi.fn();
    const onToggleFileAccepted = vi.fn();

    render(
      <DiffWorkspace
        files={candidateFiles}
        activeFilePath={candidateFiles[0].path}
        onSelectFile={onSelectFile}
        onToggleFileAccepted={onToggleFileAccepted}
      />
    );

    // Check file tab count and badge count
    const tsTab = screen.getByTestId('file-tab-src/middleware/guardrailRouter.ts');
    expect(tsTab).toBeInTheDocument();
    expect(
      screen.getByTestId('file-badge-count-src/middleware/guardrailRouter.ts')
    ).toHaveTextContent('2');

    // Click second tab
    fireEvent.click(tsTab);
    expect(onSelectFile).toHaveBeenCalledWith('src/middleware/guardrailRouter.ts');

    // Verify synchronized line numbers exist in Split View
    const firstOldLine = screen.getByTestId('old-line-num-0');
    const firstNewLine = screen.getByTestId('new-line-num-0');
    expect(firstOldLine).toHaveTextContent('1');
    expect(firstNewLine).toHaveTextContent('1');

    // Switch to Unified Inline View
    fireEvent.click(screen.getByTestId('diff-view-unified'));
    expect(screen.getByTestId('unified-diff-container')).toBeInTheDocument();

    // Toggle file acceptance
    fireEvent.click(screen.getByTestId('toggle-accept-file'));
    expect(onToggleFileAccepted).toHaveBeenCalledWith(candidateFiles[0].path);
  });

  it('transitions Gemini Audio Player states (Play/Pause, Speed 1x/1.25x/1.5x, Collapsible Transcript)', () => {
    const sampleTranscript =
      'We scanned 7 files in acme-ai/omni-support-router and found 7 classification bottlenecks.';
    const pitch = {
      transcript: sampleTranscript,
      durationSeconds: 30,
      waveformPeaks: buildSpeechWaveform(sampleTranscript),
      keyHighlights: ['7 bottlenecks'],
      modelUsed: 'gemini-decision-1-audio-synth',
    };

    render(<GeminiAudioPlayer pitch={pitch} />);

    const playBtn = screen.getByTestId('audio-play-toggle');
    expect(playBtn).toHaveTextContent(/Play Pitch/i);

    // Start playing
    fireEvent.click(playBtn);
    expect(playBtn).toHaveTextContent(/Pause/i);

    // Change speed to 1.25x and 1.5x
    const speed125 = screen.getByTestId('speed-1.25x');
    fireEvent.click(speed125);
    expect(speed125).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('audio-time-display')).toHaveTextContent('(1.25x)');

    const speed15 = screen.getByTestId('speed-1.5x');
    fireEvent.click(speed15);
    expect(speed15).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('audio-time-display')).toHaveTextContent('(1.5x)');

    // Verify all 30 Gemini Audio voices are selectable
    const voiceSelect = screen.getByTestId('gemini-voice-select') as HTMLSelectElement;
    expect(voiceSelect.options.length).toBe(30);
    fireEvent.change(voiceSelect, { target: { value: 'Zephyr' } });
    expect(voiceSelect.value).toBe('Zephyr');

    // Toggle collapsible transcript
    const transcriptToggle = screen.getByTestId('transcript-toggle');
    expect(screen.getByTestId('pitch-transcript')).toBeInTheDocument();
    fireEvent.click(transcriptToggle);
    expect(screen.queryByTestId('pitch-transcript')).not.toBeInTheDocument();
  });

  it('validates PR modal fields, shows PAT instructions, and renders in-app PR preview & .patch download', async () => {
    const { totalFilesScanned, candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);
    const roi = calculateRoiSummary(totalFilesScanned, candidateFiles);
    const repoInfo = parseRepoUrl('https://github.com/acme-ai/omni-support-router');
    const onPrCreated = vi.fn();

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        prUrl: '',
        repoWebUrl: 'https://github.com/acme-ai/omni-support-router',
        branchName: 'feat/gemini-decision-1-optimization',
        baseBranch: 'main',
        provider: 'github',
        simulated: true,
        message: 'Generated Pull Request Preview & Git .patch for acme-ai/omni-support-router.',
      }),
    }) as unknown as typeof fetch;

    render(
      <PullRequestModal
        isOpen={true}
        onClose={vi.fn()}
        repoInfo={repoInfo}
        baseBranch="main"
        roi={roi}
        files={candidateFiles}
        onPrCreated={onPrCreated}
      />
    );

    const branchInput = screen.getByTestId('pr-branch-input') as HTMLInputElement;
    expect(branchInput.value).toBe('feat/gemini-decision-1-optimization');

    // Verify PAT input and provider instructions toggle
    expect(screen.getByTestId('pr-modal-pat-input')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pat-instructions-toggle'));
    const patPanel = screen.getByTestId('pat-instructions-panel');
    expect(patPanel).toBeInTheDocument();
    expect(patPanel).toHaveTextContent(/Generate new token \(classic\)/i);
    expect(patPanel).toHaveTextContent(/Full control of private repositories/i);
    expect(screen.getByTestId('pat-provider-settings-link')).toHaveAttribute(
      'href',
      expect.stringContaining('github.com/settings/tokens/new?scopes=repo')
    );

    // Switch PAT instructions tab to GitLab
    fireEvent.click(screen.getByTestId('pat-guide-tab-gitlab'));
    expect(screen.getByTestId('pat-provider-settings-link')).toHaveAttribute(
      'href',
      expect.stringContaining('gitlab.com/-/user_settings/personal_access_tokens')
    );

    // Clear branch input to test validation error
    fireEvent.change(branchInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByTestId('confirm-create-pr-btn'));
    expect(screen.getByTestId('pr-modal-error')).toHaveTextContent(/required/i);

    // Restore valid branch name and submit
    fireEvent.change(branchInput, {
      target: { value: 'feat/gemini-decision-1-optimization' },
    });
    fireEvent.click(screen.getByTestId('confirm-create-pr-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('pr-success-view')).toBeInTheDocument();
    });
    expect(screen.getByTestId('in-app-pr-preview')).toBeInTheDocument();
    expect(screen.getByTestId('download-patch-btn')).toHaveAttribute(
      'download',
      'gemini-decision-1.patch'
    );
    expect(screen.getByTestId('created-pr-link')).toHaveAttribute(
      'href',
      'https://github.com/acme-ai/omni-support-router'
    );
    expect(onPrCreated).toHaveBeenCalledTimes(1);
  });
});
