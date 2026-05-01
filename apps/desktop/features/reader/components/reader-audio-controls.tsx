import { useEffect, useRef, useState } from "react";

import type { TtsVoiceOption } from "../use-tts-controller";

type ReaderAudioControlsProps = {
  canPlayAudio: boolean;
  canReadAlong: boolean;
  followAudioEnabled: boolean;
  isPlaying: boolean;
  label: string | null;
  onSeekBack: () => void;
  onSeekForward: () => void;
  onToggleFollow: () => void;
  onTogglePlayback: () => void;
  tts?: {
    available: boolean;
    speaking: boolean;
    paused: boolean;
    progress: number;
    voices: TtsVoiceOption[];
    voiceId: string | null;
    rate: number;
    pitch: number;
    volume: number;
    onSpeak: () => void;
    onToggle: () => void;
    onStop: () => void;
    onSkip: (seconds: number) => void;
    onVoiceChange: (id: string) => void;
    onRateChange: (rate: number) => void;
    onPitchChange: (pitch: number) => void;
    onVolumeChange: (volume: number) => void;
  };
};

const btnClass =
  "flex h-8 items-center justify-center rounded-lg border border-cream-200 bg-white px-2.5 text-[12px] font-medium text-charcoal-600 shadow-card-sm transition hover:border-cream-300 hover:text-charcoal-900 disabled:opacity-30 disabled:cursor-not-allowed";

function PlayIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
      <path d="M3 1.5l7 4.5-7 4.5V1.5z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
      <rect x="2" y="1.5" width="3" height="9" rx="0.8" />
      <rect x="7" y="1.5" width="3" height="9" rx="0.8" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
      <rect x="2" y="2" width="8" height="8" rx="1" />
    </svg>
  );
}

function SkipBackIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="mr-0.5" aria-hidden>
      <path d="M2 6a4 4 0 114 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M4 3L2 6l3 1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SkipFwdIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="ml-0.5" aria-hidden>
      <path d="M10 6a4 4 0 11-4 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M8 3l2 3-3 1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TtsPanel({ tts }: { tts: NonNullable<ReaderAudioControlsProps["tts"]> }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const idle = !tts.speaking && !tts.paused;
  const showPlay = idle || tts.paused;
  const progressPct = Math.round(tts.progress * 100);

  return (
    <div ref={wrapRef} className="relative flex items-center gap-1.5">
      {idle ? (
        <button
          type="button"
          onClick={tts.onSpeak}
          title="Read aloud with system voice (free)"
          className={btnClass}
        >
          <span className="mr-1.5"><PlayIcon /></span>
          Read aloud
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => tts.onSkip(-10)}
            title="Back 10 seconds"
            className={btnClass}
          >
            <SkipBackIcon />
            10
          </button>

          <button
            type="button"
            onClick={tts.onToggle}
            title={tts.paused ? "Resume" : "Pause"}
            className={`flex h-8 w-8 items-center justify-center rounded-lg shadow-card-sm transition ${
              tts.paused
                ? "bg-coral-500 text-white hover:bg-coral-600"
                : "bg-charcoal-900 text-white hover:bg-charcoal-800"
            }`}
          >
            {showPlay ? <PlayIcon /> : <PauseIcon />}
          </button>

          <button
            type="button"
            onClick={() => tts.onSkip(10)}
            title="Forward 10 seconds"
            className={btnClass}
          >
            10
            <SkipFwdIcon />
          </button>

          <button
            type="button"
            onClick={tts.onStop}
            title="Stop read-aloud"
            className={btnClass}
          >
            <StopIcon />
          </button>

          <div
            className="flex h-8 items-center rounded-lg border border-cream-200 bg-white px-2 text-[10px] tabular-nums text-charcoal-500 shadow-card-sm"
            title={`${progressPct}% through current passage`}
          >
            <div className="relative h-1 w-16 overflow-hidden rounded-full bg-cream-200">
              <div
                className="absolute inset-y-0 left-0 bg-coral-500 transition-[width] duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Voice & speech settings"
        aria-expanded={open}
        className={`${btnClass} ${open ? "border-coral-500 text-coral-600" : ""}`}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="mr-1" aria-hidden>
          <circle cx="6" cy="6" r="1.4" fill="currentColor" />
          <path
            d="M9.5 6a3.5 3.5 0 01-.6 2M2.5 6a3.5 3.5 0 01.6-2M6 2.5a3.5 3.5 0 012 .6M6 9.5a3.5 3.5 0 01-2-.6"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>
        Voice
      </button>

      {open ? (
        <div
          className="absolute right-0 top-10 z-30 w-72 rounded-xl border border-cream-200 bg-white p-3 shadow-card-lg"
          role="dialog"
        >
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-charcoal-500">
            Voice
          </label>
          <select
            value={tts.voiceId ?? ""}
            onChange={(e) => tts.onVoiceChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-cream-200 bg-white px-2 py-1.5 text-[12px] text-charcoal-800 focus:border-coral-500 focus:outline-none"
          >
            {tts.voices.length === 0 ? (
              <option value="">Loading voices…</option>
            ) : (
              tts.voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))
            )}
          </select>
          <p className="mt-1 text-[10px] text-charcoal-400">
            Tip: install Microsoft Natural voices (Windows Settings → Time &amp; language → Speech) for the highest quality.
          </p>

          <SliderRow
            label="Speed"
            value={tts.rate}
            min={0.5}
            max={2}
            step={0.1}
            display={`${tts.rate.toFixed(1)}×`}
            onChange={tts.onRateChange}
          />
          <SliderRow
            label="Pitch"
            value={tts.pitch}
            min={0.5}
            max={2}
            step={0.1}
            display={tts.pitch.toFixed(1)}
            onChange={tts.onPitchChange}
          />
          <SliderRow
            label="Volume"
            value={tts.volume}
            min={0}
            max={1}
            step={0.05}
            display={`${Math.round(tts.volume * 100)}%`}
            onChange={tts.onVolumeChange}
          />
        </div>
      ) : null}
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (n: number) => void;
}) {
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-charcoal-500">
        <span>{label}</span>
        <span className="tabular-nums text-charcoal-700">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-coral-500"
      />
    </div>
  );
}

export function ReaderAudioControls({
  canPlayAudio,
  canReadAlong,
  followAudioEnabled,
  isPlaying,
  label,
  onSeekBack,
  onSeekForward,
  onToggleFollow,
  onTogglePlayback,
  tts,
}: ReaderAudioControlsProps) {
  if (!canPlayAudio && !tts?.available) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {canPlayAudio ? (
        <>
          <div className="mx-1 h-4 w-px bg-cream-200" />

          <div
            className="max-w-[120px] truncate rounded-lg bg-cream-100 px-2 py-1.5 text-[10px] font-medium text-charcoal-500"
            title={label || "Audio"}
          >
            {label || "Audio"}
          </div>

          <button type="button" onClick={onSeekBack} title="Back 15s" className={btnClass}>
            <SkipBackIcon />
            15
          </button>

          <button
            type="button"
            onClick={onTogglePlayback}
            className={`flex h-8 w-8 items-center justify-center rounded-lg shadow-card-sm transition ${
              isPlaying
                ? "bg-charcoal-900 text-white hover:bg-charcoal-800"
                : "bg-coral-500 text-white hover:bg-coral-600"
            }`}
          >
            {isPlaying ? <PauseIcon /> : <PlayIcon />}
          </button>

          <button type="button" onClick={onSeekForward} title="Forward 15s" className={btnClass}>
            15
            <SkipFwdIcon />
          </button>

          <button
            type="button"
            onClick={onToggleFollow}
            disabled={!canReadAlong}
            title={
              !canReadAlong
                ? "No timing anchors — run Auto-Align first"
                : followAudioEnabled
                  ? "Auto-follow is on"
                  : "Auto-follow is off"
            }
            className={`flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium shadow-card-sm transition ${
              canReadAlong && followAudioEnabled
                ? "border border-coral-500 bg-coral-500 text-white hover:bg-coral-600"
                : "border border-cream-200 bg-white text-charcoal-500 hover:border-cream-300"
            } disabled:opacity-30 disabled:cursor-not-allowed`}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
              <path d="M6 2v8M3 4l3-2 3 2M3 8l3 2 3-2" />
            </svg>
            {canReadAlong ? (followAudioEnabled ? "Following" : "Follow") : "No sync"}
          </button>
        </>
      ) : null}

      {tts?.available ? (
        <>
          <div className="mx-1 h-4 w-px bg-cream-200" />
          <TtsPanel tts={tts} />
        </>
      ) : null}
    </div>
  );
}
