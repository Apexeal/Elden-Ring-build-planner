import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface BackgroundTrack {
  id: string;
  title: string;
  src: string;
  durationFallbackSec: number;
}

export const BACKGROUND_TRACKS: readonly BackgroundTrack[] = [
  {
    id: 'wanderlust',
    title: 'Wanderlust',
    src: `${import.meta.env.BASE_URL}assets/aistudio/Wanderlust_f562f58c.mp3`,
    durationFallbackSec: 197,
  },
  {
    id: 'of-ages-past',
    title: 'Of Ages Past',
    src: `${import.meta.env.BASE_URL}assets/aistudio/Of_Ages_Past_21522bba.mp3`,
    durationFallbackSec: 194,
  },
] as const;

type LoopMode = 'playlist' | 'single';

interface MusicPreferences {
  trackId: string;
  volume: number;
  muted: boolean;
  loopMode: LoopMode;
}

const PREFS_STORAGE_KEY = 'ashen_grace_music_prefs_v1';
const FADE_DURATION_MS = 320;

const DEFAULT_PREFS: MusicPreferences = {
  trackId: BACKGROUND_TRACKS[0].id,
  volume: 0.3,
  muted: false,
  loopMode: 'playlist',
};

function loadPreferences(): MusicPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<MusicPreferences>;
    const validTrack = BACKGROUND_TRACKS.some((t) => t.id === parsed.trackId)
      ? (parsed.trackId as string)
      : DEFAULT_PREFS.trackId;
    const validVolume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.min(1, Math.max(0, parsed.volume))
        : DEFAULT_PREFS.volume;
    const validMuted = typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_PREFS.muted;
    const validLoop: LoopMode =
      parsed.loopMode === 'single' || parsed.loopMode === 'playlist'
        ? parsed.loopMode
        : DEFAULT_PREFS.loopMode;
    return {
      trackId: validTrack,
      volume: validVolume,
      muted: validMuted,
      loopMode: validLoop,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePreferences(prefs: MusicPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const BackgroundMusicPlayer: React.FC = () => {
  const [prefs, setPrefs] = useState<MusicPreferences>(() => loadPreferences());
  const [isOpen, setIsOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const shouldAutoPlayRef = useRef(false);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const trackIndex = Math.max(
    0,
    BACKGROUND_TRACKS.findIndex((t) => t.id === prefs.trackId)
  );
  const activeTrack = BACKGROUND_TRACKS[trackIndex];
  const displayDuration = duration > 0 ? duration : activeTrack.durationFallbackSec;

  const cancelFade = useCallback(() => {
    if (fadeRafRef.current !== null) {
      window.cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const fadeVolume = useCallback(
    (from: number, to: number, onComplete?: () => void) => {
      const audio = audioRef.current;
      if (!audio) {
        onComplete?.();
        return;
      }
      cancelFade();
      const startTime = performance.now();
      audio.volume = Math.min(1, Math.max(0, from));

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / FADE_DURATION_MS);
        const eased = progress * (2 - progress);
        audio.volume = Math.min(1, Math.max(0, from + (to - from) * eased));
        if (progress < 1) {
          fadeRafRef.current = window.requestAnimationFrame(step);
        } else {
          fadeRafRef.current = null;
          onComplete?.();
        }
      };

      fadeRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelFade]
  );

  const startPlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setErrorMsg(null);
    cancelFade();
    const targetVolume = prefsRef.current.muted ? 0 : prefsRef.current.volume;
    audio.volume = 0;

    try {
      await audio.play();
      setIsPlaying(true);
      if (targetVolume > 0) {
        fadeVolume(0, targetVolume);
      } else {
        audio.volume = 0;
      }
    } catch {
      setIsPlaying(false);
      setErrorMsg('Playback could not start. Click play to try again.');
    }
  }, [cancelFade, fadeVolume]);

  const pausePlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const startVol = audio.volume;
    if (startVol <= 0.01 || audio.paused) {
      cancelFade();
      audio.pause();
      setIsPlaying(false);
      return;
    }
    fadeVolume(startVol, 0, () => {
      audio.pause();
      setIsPlaying(false);
    });
  }, [cancelFade, fadeVolume]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      pausePlayback();
    } else {
      void startPlayback();
    }
  }, [isPlaying, pausePlayback, startPlayback]);

  const selectTrack = useCallback(
    (newTrackId: string, autoPlay: boolean) => {
      if (newTrackId === prefsRef.current.trackId) {
        if (autoPlay && !isPlaying) {
          void startPlayback();
        }
        return;
      }
      cancelFade();
      shouldAutoPlayRef.current = autoPlay;
      setCurrentTime(0);
      setDuration(0);
      setErrorMsg(null);
      setPrefs((prev) => ({ ...prev, trackId: newTrackId }));
    },
    [cancelFade, isPlaying, startPlayback]
  );

  const handlePrevTrack = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const prevIdx = (trackIndex - 1 + BACKGROUND_TRACKS.length) % BACKGROUND_TRACKS.length;
    selectTrack(BACKGROUND_TRACKS[prevIdx].id, isPlaying);
  }, [isPlaying, selectTrack, trackIndex]);

  const handleNextTrack = useCallback(
    (forceAutoPlay?: boolean) => {
      const nextIdx = (trackIndex + 1) % BACKGROUND_TRACKS.length;
      selectTrack(BACKGROUND_TRACKS[nextIdx].id, forceAutoPlay ?? isPlaying);
    },
    [isPlaying, selectTrack, trackIndex]
  );

  const handleVolumeChange = useCallback(
    (nextVolume: number) => {
      const clamped = Math.min(1, Math.max(0, nextVolume));
      cancelFade();
      const shouldUnmute = clamped > 0 && prefsRef.current.muted;
      setPrefs((prev) => ({
        ...prev,
        volume: clamped,
        muted: shouldUnmute ? false : prev.muted,
      }));
      if (audioRef.current) {
        audioRef.current.volume = clamped;
      }
    },
    [cancelFade]
  );

  const handleToggleMute = useCallback(() => {
    cancelFade();
    setPrefs((prev) => {
      const nextMuted = !prev.muted;
      if (audioRef.current) {
        audioRef.current.volume = nextMuted ? 0 : prev.volume;
      }
      return { ...prev, muted: nextMuted };
    });
  }, [cancelFade]);

  const handleToggleLoopMode = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      loopMode: prev.loopMode === 'playlist' ? 'single' : 'playlist',
    }));
  }, []);

  const handleSeek = useCallback((nextTime: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  }, []);

  // Persist user preferences in localStorage (never auto-plays on reload).
  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  // Apply track switch to the audio element and resume playback if requested.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.src = activeTrack.src;
    audio.load();
    if (shouldAutoPlayRef.current) {
      shouldAutoPlayRef.current = false;
      void startPlayback();
    } else {
      audio.volume = prefsRef.current.muted ? 0 : prefsRef.current.volume;
    }
  }, [activeTrack.src, startPlayback]);

  // Keep audio ended behavior aligned with loop mode.
  const handleEnded = useCallback(() => {
    if (prefsRef.current.loopMode === 'single') {
      const audio = audioRef.current;
      if (!audio) return;
      audio.currentTime = 0;
      setCurrentTime(0);
      void startPlayback();
    } else {
      handleNextTrack(true);
    }
  }, [handleNextTrack, startPlayback]);

  // Close popover on outside click or Escape.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  // Clean up any active fade animation frame on unmount.
  useEffect(() => {
    return () => cancelFade();
  }, [cancelFade]);

  const effectiveVolume = prefs.muted ? 0 : prefs.volume;
  const volumePercent = Math.round(effectiveVolume * 100);
  const progressPercent = displayDuration > 0 ? Math.min(100, (currentTime / displayDuration) * 100) : 0;

  return (
    <div ref={containerRef} className="relative flex items-center">
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={handleEnded}
        onPause={() => {
          if (audioRef.current?.paused) {
            setIsPlaying(false);
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onError={() => {
          setIsPlaying(false);
          setErrorMsg('Unable to load this audio track.');
        }}
      />

      {/* Compact Header Control Group */}
      <div
        className={`inline-flex items-center border transition-colors ${
          isPlaying
            ? 'border-[#B49A62] bg-[#34383A]/85'
            : 'border-[#665D4B] bg-[#34383A]/70 hover:border-[#81745A]'
        }`}
      >
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={isPlaying ? `Pause ${activeTrack.title}` : `Play ${activeTrack.title}`}
          title={isPlaying ? `Pause ${activeTrack.title}` : `Play ${activeTrack.title}`}
          className="inline-flex items-center justify-center w-7 h-[26px] text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer"
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5 text-[#B49A62]" />
          ) : (
            <Play className="w-3.5 h-3.5 text-[#B49A62]" />
          )}
        </button>

        <span className="w-px h-4 bg-[#665D4B]/60" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          aria-label="Background music controls"
          title="Background music"
          className="inline-flex items-center gap-1.5 px-2 h-[26px] text-xs text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer"
        >
          {prefs.muted || prefs.volume === 0 ? (
            <VolumeX className="w-3.5 h-3.5 text-[#969A98]" />
          ) : (
            <Music className={`w-3.5 h-3.5 ${isPlaying ? 'text-[#B49A62]' : 'text-[#81745A]'}`} />
          )}
          <span className="hidden xl:inline max-w-[96px] truncate">{activeTrack.title}</span>
          <ChevronDown
            className={`w-3 h-3 text-[#969A98] transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Dropdown Popover */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Background Music"
          className="absolute right-0 top-full mt-2 w-[272px] er-panel bg-[#202326]/98 shadow-2xl shadow-black/70 z-50 p-3 space-y-3"
        >
          <div className="flex items-center justify-between border-b er-divider pb-2">
            <span className="font-display text-xs tracking-wider text-[#B49A62] uppercase">
              Ambiance
            </span>
            <span className="text-[11px] text-[#969A98]">
              {isPlaying ? 'Playing' : 'Paused'}
            </span>
          </div>

          {/* Track List */}
          <div className="space-y-1">
            {BACKGROUND_TRACKS.map((track) => {
              const selected = track.id === activeTrack.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => selectTrack(track.id, true)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 text-left text-xs border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#B49A62]/80 bg-[#34383A]/85 text-[#DDD9CC]'
                      : 'border-transparent hover:border-[#665D4B]/70 hover:bg-[#34383A]/40 text-[#969A98] hover:text-[#DDD9CC]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 shrink-0 ${
                        selected
                          ? isPlaying
                            ? 'bg-[#B49A62] shadow-[0_0_6px_rgba(180,154,98,0.8)]'
                            : 'bg-[#81745A]'
                          : 'bg-[#34383A]'
                      }`}
                    />
                    <span className="truncate">{track.title}</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-[#969A98] ml-2 shrink-0">
                    {formatTime(selected && duration > 0 ? duration : track.durationFallbackSec)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Progress Bar */}
          <div className="space-y-1 pt-0.5">
            <input
              type="range"
              min={0}
              max={displayDuration}
              step={0.5}
              value={Math.min(currentTime, displayDuration)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="Seek track position"
              className="er-audio-range w-full cursor-pointer"
              style={{
                background: `linear-gradient(to right, #B49A62 ${progressPercent}%, #34383A ${progressPercent}%)`,
              }}
            />
            <div className="flex items-center justify-between text-[11px] font-mono-num text-[#969A98]">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(displayDuration)}</span>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center justify-between border-t er-divider pt-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevTrack}
                aria-label="Previous track"
                title="Previous track"
                className="w-7 h-7 inline-flex items-center justify-center border border-[#665D4B]/70 bg-[#111315] hover:border-[#B49A62] text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause music' : 'Play music'}
                title={isPlaying ? 'Pause' : 'Play'}
                className="w-8 h-7 inline-flex items-center justify-center border border-[#B49A62] bg-[#34383A] hover:bg-[#34383A]/70 text-[#B49A62] transition-colors cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => handleNextTrack()}
                aria-label="Next track"
                title="Next track"
                className="w-7 h-7 inline-flex items-center justify-center border border-[#665D4B]/70 bg-[#111315] hover:border-[#B49A62] text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleLoopMode}
              aria-label={`Loop mode: ${prefs.loopMode === 'single' ? 'Single track' : 'Playlist'}`}
              title={prefs.loopMode === 'single' ? 'Loop: Current track' : 'Loop: Playlist'}
              className={`inline-flex items-center gap-1 px-2 h-7 border text-[11px] transition-colors cursor-pointer ${
                prefs.loopMode === 'single'
                  ? 'border-[#B49A62] bg-[#34383A]/75 text-[#B49A62]'
                  : 'border-[#665D4B]/70 bg-[#111315] hover:border-[#B49A62] text-[#969A98] hover:text-[#DDD9CC]'
              }`}
            >
              {prefs.loopMode === 'single' ? (
                <Repeat1 className="w-3.5 h-3.5" />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
              <span>{prefs.loopMode === 'single' ? 'Track' : 'All'}</span>
            </button>
          </div>

          {/* Volume Control */}
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={prefs.muted ? 'Unmute audio' : 'Mute audio'}
              title={prefs.muted ? 'Unmute' : 'Mute'}
              className="w-6 h-6 inline-flex items-center justify-center text-[#969A98] hover:text-[#B49A62] transition-colors cursor-pointer shrink-0"
            >
              {prefs.muted || prefs.volume === 0 ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#B49A62]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={effectiveVolume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label="Music volume"
              className="er-audio-range flex-1 cursor-pointer"
              style={{
                background: `linear-gradient(to right, #B49A62 ${volumePercent}%, #34383A ${volumePercent}%)`,
              }}
            />
            <span className="w-8 text-right font-mono-num text-[11px] text-[#969A98] shrink-0">
              {volumePercent}%
            </span>
          </div>

          {errorMsg && (
            <div role="alert" className="border border-[#8c4a45] bg-[#111315] px-2 py-1.5 text-[11px] text-[#DDD9CC]">
              {errorMsg}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
