import { useEffect, useRef, useState } from "react";

import type {
  EngineId,
  EngineStatus,
  PiperRecommendedVoice,
  TtsVoiceOption,
} from "../use-tts-controller";

type TtsPanelData = {
  available: boolean;
  ready: boolean;
  loadingEngines: boolean;
  speaking: boolean;
  paused: boolean;
  loading: boolean;
  progress: number;
  error: string | null;
  engines: EngineStatus[];
  engineId: EngineId;
  voices: TtsVoiceOption[];
  voiceId: string | null;
  rate: number;
  pitch: number;
  volume: number;
  piperRecommendedVoices: PiperRecommendedVoice[];
  piperDownloadingId: string | null;
  onSpeak: () => void;
  onToggle: () => void;
  onStop: () => void;
  onSkip: (seconds: number) => void;
  onEngineChange: (id: EngineId) => void;
  onVoiceChange: (id: string) => void;
  onRateChange: (n: number) => void;
  onPitchChange: (n: number) => void;
  onVolumeChange: (n: number) => void;
  onDownloadPiperVoice: (id: string) => void | Promise<void>;
};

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
  tts?: TtsPanelData;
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
function Spinner() {
  return (
    <span
      aria-hidden
      className="h-3 w-3 animate-spin rounded-full border-2 border-cream-300 border-t-coral-500"
    />
  );
}
function GlobeIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
      <circle cx="6" cy="6" r="4.2" stroke="currentColor" strokeWidth="1.1" />
      <path d="M2 6h8M6 2c1.6 1.5 1.6 6.5 0 8M6 2c-1.6 1.5-1.6 6.5 0 8" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  );
}
function OfflineIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
      <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.6" stroke="currentColor" strokeWidth="1.1" />
      <path d="M5 6h2M6 5v2" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

function EnginePill({
  engine,
  active,
  onClick,
}: {
  engine: EngineStatus;
  active: boolean;
  onClick: () => void;
}) {
  const disabled = !engine.available;
  const title = engine.available
    ? engine.requiresInternet
      ? "Online · cloud-streamed neural voices"
      : "Offline · runs entirely on this device"
    : engine.installHint
      ? `Not installed. ${engine.installHint}`
      : "Not available";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
        active
          ? "border-coral-500 bg-coral-50 text-coral-700"
          : "border-cream-200 bg-white text-charcoal-600 hover:border-cream-300 hover:text-charcoal-900"
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {engine.requiresInternet ? <GlobeIcon /> : <OfflineIcon />}
      <span className="truncate">{engine.label.replace(/\s*\(.*?\)\s*/g, " ").trim()}</span>
    </button>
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
  disabled,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (n: number) => void;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-charcoal-500">
        <span>{label}</span>
        <span className="tabular-nums text-charcoal-700">{display}</span>
      </div>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        className="mt-1 w-full accent-coral-500 disabled:opacity-40"
      />
      {hint ? <p className="mt-0.5 text-[10px] text-charcoal-400">{hint}</p> : null}
    </div>
  );
}

function VoiceList({
  voices,
  voiceId,
  onChange,
}: {
  voices: TtsVoiceOption[];
  voiceId: string | null;
  onChange: (id: string) => void;
}) {
  const grouped = voices.reduce<Record<string, TtsVoiceOption[]>>((acc, v) => {
    const key = v.lang || "Other";
    (acc[key] ??= []).push(v);
    return acc;
  }, {});
  const langs = Object.keys(grouped).sort((a, b) => {
    const enA = a.toLowerCase().startsWith("en") ? 0 : 1;
    const enB = b.toLowerCase().startsWith("en") ? 0 : 1;
    if (enA !== enB) return enA - enB;
    return a.localeCompare(b);
  });
  return (
    <select
      aria-label="Voice"
      value={voiceId ?? ""}
      onChange={(e) => onChange(e.target.value)}
      className="mt-1 w-full rounded-lg border border-cream-200 bg-white px-2 py-1.5 text-[12px] text-charcoal-800 focus:border-coral-500 focus:outline-none"
    >
      {voices.length === 0 ? <option value="">No voices available</option> : null}
      {langs.map((lang) => (
        <optgroup key={lang} label={lang}>
          {grouped[lang].map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function PiperLibrary({ tts }: { tts: TtsPanelData }) {
  if (tts.engineId !== "piper") return null;
  if (!tts.engines.find((e) => e.id === "piper")?.available) {
    return (
      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
        Piper is not installed. Run
        {" "}
        <code className="rounded bg-amber-100 px-1 py-0.5 text-[10px]">pip install -r apps/backend/requirements-tts.txt</code>
        {" "}
        in the backend, then restart the API.
      </div>
    );
  }
  if (!tts.piperRecommendedVoices.length) return null;
  return (
    <div className="mt-3">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-charcoal-500">
        Recommended voices
      </div>
      <ul className="mt-1.5 space-y-1.5">
        {tts.piperRecommendedVoices.map((v) => {
          const downloading = tts.piperDownloadingId === v.id;
          return (
            <li
              key={v.id}
              className="flex items-start gap-2 rounded-lg border border-cream-200 bg-white px-2.5 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-charcoal-800">
                  <span className="truncate">{v.name}</span>
                  <span className="rounded bg-cream-100 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-charcoal-500">
                    {v.lang}
                  </span>
                </div>
                {v.description ? (
                  <p className="mt-0.5 text-[10px] text-charcoal-500">{v.description}</p>
                ) : null}
              </div>
              {v.installed ? (
                <span className="self-center rounded-full bg-coral-50 px-2 py-0.5 text-[10px] font-medium text-coral-600">
                  Installed
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => tts.onDownloadPiperVoice(v.id)}
                  disabled={downloading || Boolean(tts.piperDownloadingId)}
                  className="self-center rounded-lg border border-cream-200 bg-white px-2 py-1 text-[11px] font-medium text-charcoal-700 shadow-card-sm transition hover:border-cream-300 disabled:opacity-50"
                >
                  {downloading ? (
                    <span className="flex items-center gap-1">
                      <Spinner />
                      <span>Downloading…</span>
                    </span>
                  ) : (
                    "Download"
                  )}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[10px] text-charcoal-400">
        Voices download to <code className="text-[10px]">storage/tts/piper/</code> (~30–80 MB each).
      </p>
    </div>
  );
}

function TtsPanel({ tts }: { tts: TtsPanelData }) {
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
  const showPlay = tts.paused || idle;
  const progressPct = Math.round(tts.progress * 100);
  const activeEngine = tts.engines.find((e) => e.id === tts.engineId);
  const ratePitchDisabled = tts.engineId === "edge";

  return (
    <div ref={wrapRef} className="relative flex items-center gap-1.5">
      {idle ? (
        <button
          type="button"
          onClick={tts.onSpeak}
          title={tts.loading ? "Synthesizing…" : "Read aloud"}
          disabled={tts.loading || !tts.ready}
          className={btnClass}
        >
          {tts.loading ? <Spinner /> : <span className="mr-1.5"><PlayIcon /></span>}
          <span className={tts.loading ? "ml-1.5" : ""}>{tts.loading ? "Loading…" : "Read aloud"}</span>
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => tts.onSkip(-10)}
            title="Back 10 seconds"
            className={btnClass}
            aria-label="Back 10 seconds"
          >
            <SkipBackIcon />
            10
          </button>
          <button
            type="button"
            onClick={tts.onToggle}
            title={tts.paused ? "Resume" : "Pause"}
            aria-label={tts.paused ? "Resume" : "Pause"}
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
            aria-label="Forward 10 seconds"
          >
            10
            <SkipFwdIcon />
          </button>
          <button
            type="button"
            onClick={tts.onStop}
            title="Stop read-aloud"
            aria-label="Stop"
            className={btnClass}
          >
            <StopIcon />
          </button>
          <div
            className="flex h-8 items-center rounded-lg border border-cream-200 bg-white px-2 text-[10px] tabular-nums text-charcoal-500 shadow-card-sm"
            title={`${progressPct}% through current passage`}
            aria-live="polite"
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
          className="absolute right-0 top-10 z-30 w-[340px] rounded-xl border border-cream-200 bg-white p-3 shadow-card-lg"
          role="dialog"
          aria-label="Voice and speech settings"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wide text-charcoal-500">
            Engine
          </div>
          <div className="mt-1 flex items-stretch gap-1.5">
            {tts.engines.map((engine) => (
              <EnginePill
                key={engine.id}
                engine={engine}
                active={tts.engineId === engine.id}
                onClick={() => tts.onEngineChange(engine.id)}
              />
            ))}
          </div>
          {activeEngine?.note ? (
            <p className="mt-1.5 text-[10px] text-charcoal-400">{activeEngine.note}</p>
          ) : null}

          <div className="mt-3 text-[10px] font-semibold uppercase tracking-wide text-charcoal-500">
            Voice
          </div>
          {tts.loadingEngines && tts.engineId !== "system" ? (
            <div className="mt-1 flex items-center gap-2 rounded-lg border border-cream-200 bg-cream-50 px-2 py-1.5 text-[11px] text-charcoal-500">
              <Spinner />
              <span>Loading voices from backend…</span>
            </div>
          ) : (
            <VoiceList voices={tts.voices} voiceId={tts.voiceId} onChange={tts.onVoiceChange} />
          )}
          {tts.engineId === "system" ? (
            <p className="mt-1 text-[10px] text-charcoal-400">
              Tip: install Microsoft Natural voices (Settings → Time &amp; language → Speech) for the best system quality.
            </p>
          ) : null}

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
            disabled={ratePitchDisabled && false}
            hint={tts.engineId === "piper" ? "Piper applies pitch via its model parameters." : undefined}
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

          <PiperLibrary tts={tts} />

          {tts.error ? (
            <div className="mt-3 rounded-lg border border-coral-200 bg-coral-50 px-2.5 py-1.5 text-[11px] text-coral-700">
              {tts.error}
            </div>
          ) : null}
        </div>
      ) : null}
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
