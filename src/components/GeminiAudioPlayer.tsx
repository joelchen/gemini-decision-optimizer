'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  FileText,
  ChevronDown,
  ChevronUp,
  Radio,
  Mic,
} from 'lucide-react';
import { AudioPitchData } from '@/lib/types';
import {
  GEMINI_AUDIO_VOICES,
  GeminiVoiceOption,
  estimateSpeechDurationSeconds,
} from '@/lib/gemini/pitch-service';

interface GeminiAudioPlayerProps {
  pitch: AudioPitchData;
}

const SPEED_OPTIONS: (1 | 1.25 | 1.5)[] = [1, 1.25, 1.5];

export function GeminiAudioPlayer({ pitch }: GeminiAudioPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.25 | 1.5>(1);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>(
    pitch.voiceName || GEMINI_AUDIO_VOICES[0].name
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(true);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number>(0);

  const estimatedFullDuration = useMemo(
    () => Math.max(pitch.durationSeconds || 0, estimateSpeechDurationSeconds(pitch.transcript)),
    [pitch.durationSeconds, pitch.transcript]
  );
  const [dynamicDuration, setDynamicDuration] = useState<number>(estimatedFullDuration);

  const sentences = useMemo(() => {
    const matched = pitch.transcript.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g);
    return matched ? matched.map((s) => s.trim()).filter(Boolean) : [pitch.transcript];
  }, [pitch.transcript]);

  const selectedVoiceOption: GeminiVoiceOption = useMemo(
    () =>
      GEMINI_AUDIO_VOICES.find((v) => v.name === selectedVoiceName) || GEMINI_AUDIO_VOICES[0],
    [selectedVoiceName]
  );

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const speechActiveRef = useRef<boolean>(false);
  const playbackSessionRef = useRef<number>(0);
  const currentSentenceRef = useRef<number>(0);
  const speedRef = useRef<1 | 1.25 | 1.5>(playbackSpeed);
  const voiceRef = useRef<GeminiVoiceOption>(selectedVoiceOption);
  const isMutedRef = useRef<boolean>(isMuted);

  speedRef.current = playbackSpeed;
  voiceRef.current = selectedVoiceOption;
  isMutedRef.current = isMuted;

  const duration = Math.max(dynamicDuration, estimatedFullDuration);
  const progressRatio = Math.min(1, Math.max(0, currentTime / duration));

  // Reset playback when pitch transcript changes
  useEffect(() => {
    setDynamicDuration(
      Math.max(pitch.durationSeconds || 0, estimateSpeechDurationSeconds(pitch.transcript))
    );
    stopPlayback(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pitch.transcript]);

  useEffect(() => {
    // Preload browser synthesis voices if available
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore
      }
    }
    return () => {
      stopPlayback(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickBrowserVoice = (voiceOpt: GeminiVoiceOption): SpeechSynthesisVoice | null => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    try {
      const allVoices = window.speechSynthesis.getVoices() || [];
      if (allVoices.length === 0) return null;

      const englishVoices = allVoices.filter((v) => /^en(-|_|$)/i.test(v.lang));
      const pool = englishVoices.length > 0 ? englishVoices : allVoices;

      const femaleKeywords = /female|samantha|victoria|karen|zira|google uk english female|aria|jenny|sonia|natasha/i;
      const maleKeywords = /male|daniel|alex|david|mark|google uk english male|guy|christopher|eric|ryan/i;

      const genderPool = pool.filter((v) =>
        voiceOpt.genderHint === 'female'
          ? femaleKeywords.test(v.name)
          : maleKeywords.test(v.name)
      );

      const targetPool = genderPool.length > 0 ? genderPool : pool;
      const voiceIndex = GEMINI_AUDIO_VOICES.findIndex((v) => v.name === voiceOpt.name);
      return targetPool[Math.max(0, voiceIndex) % targetPool.length] || pool[0];
    } catch {
      return null;
    }
  };

  const playConfirmationChime = () => {
    if (isMutedRef.current) return;
    if (typeof window !== 'undefined' && 'AudioContext' in window) {
      try {
        const AudioCtx = window.AudioContext;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 520;
        gain.gain.value = 0.02;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);
      } catch {
        // Ignore in headless environments
      }
    }
  };

  /**
   * Speaks sentences sequentially from `startIdx` through the end of `sentences`.
   * Chunking by sentence prevents browser SpeechSynthesis 15-second timeouts
   * and ensures the entire Executive Pitch Transcript is spoken to completion.
   */
  const speakSentenceQueue = (
    startIdx: number,
    speed: number,
    voiceOpt: GeminiVoiceOption
  ) => {
    if (isMutedRef.current) {
      speechActiveRef.current = false;
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      speechActiveRef.current = false;
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const sessionId = ++playbackSessionRef.current;

      const speakNext = (idx: number) => {
        if (sessionId !== playbackSessionRef.current) return;
        if (idx >= sentences.length) {
          speechActiveRef.current = false;
          setCurrentTime(duration);
          setIsPlaying(false);
          return;
        }

        currentSentenceRef.current = idx;
        setActiveSentenceIdx(idx);
        speechActiveRef.current = true;

        const utterance = new SpeechSynthesisUtterance(sentences[idx]);
        const mappedVoice = pickBrowserVoice(voiceRef.current);
        if (mappedVoice) {
          utterance.voice = mappedVoice;
        }
        utterance.rate = Math.min(2, Math.max(0.5, Number((speedRef.current * voiceRef.current.rateMultiplier).toFixed(2))));
        utterance.pitch = voiceRef.current.pitch;

        utterance.onend = () => {
          if (sessionId !== playbackSessionRef.current) return;
          speakNext(idx + 1);
        };

        utterance.onerror = () => {
          if (sessionId !== playbackSessionRef.current) return;
          speechActiveRef.current = false;
        };

        window.speechSynthesis.speak(utterance);
      };

      speakNext(startIdx);
    } catch {
      speechActiveRef.current = false;
    }
  };

  const stopPlayback = (resetClock = false) => {
    playbackSessionRef.current += 1;
    speechActiveRef.current = false;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setIsPlaying(false);
    if (resetClock) {
      setCurrentTime(0);
      currentSentenceRef.current = 0;
      setActiveSentenceIdx(0);
      setDynamicDuration(estimatedFullDuration);
    }
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopPlayback(false);
      return;
    }

    let startSentenceIdx = currentSentenceRef.current;
    if (currentTime >= duration || startSentenceIdx >= sentences.length) {
      setCurrentTime(0);
      startSentenceIdx = 0;
      currentSentenceRef.current = 0;
      setActiveSentenceIdx(0);
      setDynamicDuration(estimatedFullDuration);
    }

    setIsPlaying(true);
    playConfirmationChime();
    speakSentenceQueue(startSentenceIdx, playbackSpeed, selectedVoiceOption);
  };

  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const tickMs = 200;
    timerRef.current = setInterval(() => {
      setCurrentTime((prev) => {
        const next = Number((prev + (tickMs / 1000) * playbackSpeed).toFixed(2));
        const browserStillSpeaking =
          speechActiveRef.current &&
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          (window.speechSynthesis.speaking || window.speechSynthesis.pending);

        if (next >= duration) {
          // If the speech engine is still speaking the transcript, extend the clock
          // so playback never cuts off the transcript before the final sentence finishes!
          if (browserStillSpeaking) {
            setDynamicDuration((prevDur) => Math.max(prevDur, Math.ceil(next + 2)));
            return next;
          }
          stopPlayback(false);
          return duration;
        }
        return next;
      });
    }, tickMs);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, playbackSpeed, duration]);

  const handleSpeedChange = (newSpeed: 1 | 1.25 | 1.5) => {
    setPlaybackSpeed(newSpeed);
    speedRef.current = newSpeed;
    if (isPlaying) {
      speakSentenceQueue(currentSentenceRef.current, newSpeed, selectedVoiceOption);
    }
  };

  const handleVoiceChange = (newVoiceName: string) => {
    setSelectedVoiceName(newVoiceName);
    const nextVoiceOpt =
      GEMINI_AUDIO_VOICES.find((v) => v.name === newVoiceName) || GEMINI_AUDIO_VOICES[0];
    voiceRef.current = nextVoiceOpt;
    if (isPlaying) {
      speakSentenceQueue(currentSentenceRef.current, playbackSpeed, nextVoiceOpt);
    }
  };

  const handleMuteToggle = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    if (nextMuted) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
      speechActiveRef.current = false;
    } else if (isPlaying) {
      speakSentenceQueue(currentSentenceRef.current, playbackSpeed, selectedVoiceOption);
    }
  };

  const handleSeekBarClick = (barIndex: number) => {
    const ratio = barIndex / pitch.waveformPeaks.length;
    const newTime = Number((ratio * duration).toFixed(1));
    const targetSentenceIdx = Math.min(
      sentences.length - 1,
      Math.floor(ratio * sentences.length)
    );
    setCurrentTime(newTime);
    currentSentenceRef.current = targetSentenceIdx;
    setActiveSentenceIdx(targetSentenceIdx);
    if (isPlaying) {
      speakSentenceQueue(targetSentenceIdx, playbackSpeed, selectedVoiceOption);
    }
  };

  const formatTime = (sec: number) => {
    const whole = Math.floor(sec);
    const mins = Math.floor(whole / 60);
    const rem = whole % 60;
    return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
  };

  return (
    <section
      aria-label="Gemini Audio Executive Pitch Player"
      data-testid="gemini-audio-player"
      className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/60 dark:from-slate-900 dark:via-slate-900/95 dark:to-indigo-950/40 p-4 sm:p-6 shadow-sm"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-500/30 shrink-0">
            <Radio className={`w-5 h-5 ${isPlaying ? 'animate-pulse' : ''}`} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
                Gemini Audio Executive Pitch
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                Voice: {selectedVoiceOption.name} ({selectedVoiceOption.style})
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Full spoken ROI briefing generated via {pitch.modelUsed} • 30 Gemini Audio voices
            </p>
          </div>
        </div>

        {/* Voice Selector + Speed Controls + Mute */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex items-center">
            <Mic className="w-3.5 h-3.5 text-indigo-500 absolute left-3 pointer-events-none" />
            <select
              value={selectedVoiceName}
              onChange={(e) => handleVoiceChange(e.target.value)}
              data-testid="gemini-voice-select"
              aria-label="Select Gemini Audio Voice"
              className="min-h-[44px] pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {GEMINI_AUDIO_VOICES.map((voice) => (
                <option key={voice.name} value={voice.name}>
                  {voice.name} — {voice.style}
                </option>
              ))}
            </select>
          </div>

          {SPEED_OPTIONS.map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => handleSpeedChange(spd)}
              data-testid={`speed-${spd}x`}
              aria-pressed={playbackSpeed === spd}
              className={`min-h-[44px] min-w-[44px] px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                playbackSpeed === spd
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
              }`}
            >
              {spd}x
            </button>
          ))}

          <button
            type="button"
            onClick={handleMuteToggle}
            data-testid="audio-mute-toggle"
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-rose-500" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Main Transport + Waveform Visualization */}
      <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-white/90 dark:bg-slate-950/80 p-3 sm:p-4 rounded-xl border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={togglePlay}
            data-testid="audio-play-toggle"
            aria-label={isPlaying ? 'Pause executive pitch' : 'Play executive pitch'}
            className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Play Pitch</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => stopPlayback(true)}
            data-testid="audio-reset-btn"
            aria-label="Restart executive pitch"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Waveform Bars */}
        <div
          data-testid="audio-waveform"
          className="flex-1 flex items-center gap-1 h-12 px-2 overflow-hidden"
          role="slider"
          aria-label="Audio pitch waveform progress"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.round(currentTime)}
        >
          {pitch.waveformPeaks.map((peak, index) => {
            const barRatio = index / pitch.waveformPeaks.length;
            const isPlayed = barRatio <= progressRatio;
            const heightPercent = Math.round(peak * 100);
            return (
              <button
                key={index}
                type="button"
                onClick={() => handleSeekBarClick(index)}
                aria-label={`Seek to ${Math.round(barRatio * duration)} seconds`}
                className="flex-1 h-full flex items-center justify-center group cursor-pointer focus:outline-none"
              >
                <span
                  style={{ height: `${heightPercent}%` }}
                  className={`w-full max-w-[6px] rounded-full transition-all duration-150 ${
                    isPlayed
                      ? 'bg-indigo-600 dark:bg-indigo-400'
                      : 'bg-slate-300 dark:bg-slate-700 group-hover:bg-indigo-300 dark:group-hover:bg-indigo-700'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div
          data-testid="audio-time-display"
          className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 shrink-0 text-right"
        >
          {formatTime(currentTime)} / {formatTime(duration)} ({playbackSpeed}x)
        </div>
      </div>

      {/* Collapsible Transcript */}
      <div className="mt-3">
        <button
          type="button"
          onClick={() => setTranscriptOpen((prev) => !prev)}
          data-testid="transcript-toggle"
          aria-expanded={transcriptOpen}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>
            {transcriptOpen ? 'Hide Executive Pitch Transcript' : 'Show Executive Pitch Transcript'}
          </span>
          {transcriptOpen ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>

        {transcriptOpen && (
          <div
            data-testid="pitch-transcript"
            className="mt-2 p-3.5 rounded-xl bg-white/80 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-200"
          >
            &ldquo;
            {sentences.map((sentence, idx) => (
              <span
                key={idx}
                className={
                  isPlaying && idx === activeSentenceIdx
                    ? 'bg-indigo-100 dark:bg-indigo-950/90 text-indigo-950 dark:text-indigo-100 font-medium px-1 py-0.5 rounded-xs transition-colors'
                    : ''
                }
              >
                {sentence}
                {idx < sentences.length - 1 ? ' ' : ''}
              </span>
            ))}
            &rdquo;
          </div>
        )}
      </div>
    </section>
  );
}
