"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { apiUrl, getApiOrigin } from "@/lib/api";

const MAX_CHARS = 32_000;
const STORAGE_KEY = "booksync.tts.prefs.v2";
const CHARS_PER_SECOND_AT_RATE_1 = 14;

export type EngineId = "system" | "edge" | "piper";

export type TtsVoiceOption = {
  id: string;
  label: string;
  lang: string;
  engine: EngineId;
  isDefault?: boolean;
  isLocal?: boolean;
  gender?: string | null;
  description?: string | null;
};

export type EngineStatus = {
  id: EngineId;
  label: string;
  available: boolean;
  requiresInternet: boolean;
  note?: string | null;
  installHint?: string | null;
};

export type PiperRecommendedVoice = {
  id: string;
  name: string;
  lang: string;
  gender?: string;
  description?: string;
  installed: boolean;
};

export type TtsController = {
  supported: boolean;
  ready: boolean;
  loadingEngines: boolean;
  engines: EngineStatus[];
  engineId: EngineId;
  voices: TtsVoiceOption[];
  voiceId: string | null;
  rate: number;
  pitch: number;
  volume: number;
  speaking: boolean;
  paused: boolean;
  loading: boolean;
  progress: number;
  error: string | null;
  piperRecommendedVoices: PiperRecommendedVoice[];
  piperDownloadingId: string | null;
  setEngineId: (id: EngineId) => void;
  setVoiceId: (id: string | null) => void;
  setRate: (rate: number) => void;
  setPitch: (pitch: number) => void;
  setVolume: (volume: number) => void;
  speak: (text: string) => void;
  pause: () => void;
  resume: () => void;
  toggle: () => void;
  stop: () => void;
  skip: (seconds: number) => void;
  downloadPiperVoice: (voiceId: string) => Promise<void>;
  refreshEngines: () => Promise<void>;
};

type StoredPrefs = {
  engineId?: EngineId;
  voiceIdByEngine?: Partial<Record<EngineId, string | null>>;
  rate?: number;
  pitch?: number;
  volume?: number;
};

type EnginePayload = {
  id: string;
  label: string;
  available: boolean;
  requires_internet: boolean;
  audio_mime: string;
  voices: Array<{
    id: string;
    name: string;
    lang: string;
    gender?: string | null;
    description?: string | null;
  }>;
  default_voice?: string | null;
  install_hint?: string | null;
  note?: string | null;
  recommended_voices?: PiperRecommendedVoice[];
};

function readPrefs(): StoredPrefs {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredPrefs;
  } catch {
    return {};
  }
}

function writePrefs(p: StoredPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

function systemVoiceKey(voice: SpeechSynthesisVoice): string {
  return `${voice.voiceURI}::${voice.lang}`;
}

function buildSystemLabel(v: SpeechSynthesisVoice): string {
  const local = v.localService ? "" : " · online";
  return `${v.name} (${v.lang})${local}`;
}

export function useTtsController(): TtsController {
  const browserSupported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window;

  const stored = useMemo(readPrefs, []);

  const [engineId, setEngineIdState] = useState<EngineId>(stored.engineId ?? "system");
  const [voiceIdByEngine, setVoiceIdByEngine] = useState<Partial<Record<EngineId, string | null>>>(
    stored.voiceIdByEngine ?? {}
  );
  const [rate, setRateState] = useState<number>(stored.rate ?? 1);
  const [pitch, setPitchState] = useState<number>(stored.pitch ?? 1);
  const [volume, setVolumeState] = useState<number>(stored.volume ?? 1);

  const [systemVoices, setSystemVoices] = useState<SpeechSynthesisVoice[]>([]);

  const [enginePayloads, setEnginePayloads] = useState<EnginePayload[]>([]);
  const [loadingEngines, setLoadingEngines] = useState(true);
  const [piperRecommendedVoices, setPiperRecommendedVoices] = useState<PiperRecommendedVoice[]>([]);
  const [piperDownloadingId, setPiperDownloadingId] = useState<string | null>(null);

  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // System Web Speech state
  const fullTextRef = useRef<string>("");
  const startOffsetRef = useRef(0);
  const charIndexRef = useRef(0);
  const startedAtRef = useRef(0);
  const pausedAtRef = useRef<number | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const rateRef = useRef(rate);

  // Backend (Edge/Piper) audio playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const synthAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  // Persist preferences
  useEffect(() => {
    writePrefs({ engineId, voiceIdByEngine, rate, pitch, volume });
  }, [engineId, voiceIdByEngine, rate, pitch, volume]);

  // Refresh system voice list
  useEffect(() => {
    if (!browserSupported) return;
    const synth = window.speechSynthesis;
    const refresh = () => {
      const list = synth.getVoices();
      if (list.length) setSystemVoices(list);
    };
    refresh();
    synth.addEventListener("voiceschanged", refresh);
    return () => synth.removeEventListener("voiceschanged", refresh);
  }, [browserSupported]);

  // Fetch backend engines
  const refreshEngines = useCallback(async () => {
    setLoadingEngines(true);
    try {
      const res = await fetch(`${getApiOrigin()}/tts/engines`);
      if (!res.ok) throw new Error(`engines fetch ${res.status}`);
      const body = (await res.json()) as { engines: EnginePayload[] };
      setEnginePayloads(body.engines || []);
      const piper = body.engines.find((e) => e.id === "piper");
      setPiperRecommendedVoices(piper?.recommended_voices || []);
    } catch {
      setEnginePayloads([]);
      setPiperRecommendedVoices([]);
    } finally {
      setLoadingEngines(false);
    }
  }, []);

  useEffect(() => {
    void refreshEngines();
  }, [refreshEngines]);

  // ------- Voices -------
  const systemVoiceOptions = useMemo<TtsVoiceOption[]>(() => {
    if (!systemVoices.length) return [];
    const sorted = [...systemVoices].sort((a, b) => {
      const enA = a.lang?.toLowerCase().startsWith("en") ? 0 : 1;
      const enB = b.lang?.toLowerCase().startsWith("en") ? 0 : 1;
      if (enA !== enB) return enA - enB;
      if (a.lang !== b.lang) return a.lang.localeCompare(b.lang);
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return sorted.map((v) => ({
      id: systemVoiceKey(v),
      label: buildSystemLabel(v),
      lang: v.lang,
      engine: "system" as const,
      isDefault: v.default,
      isLocal: v.localService,
    }));
  }, [systemVoices]);

  const backendVoiceOptionsByEngine = useMemo(() => {
    const map: Record<"edge" | "piper", TtsVoiceOption[]> = { edge: [], piper: [] };
    for (const eng of enginePayloads) {
      if (eng.id !== "edge" && eng.id !== "piper") continue;
      const id = eng.id as "edge" | "piper";
      map[id] = (eng.voices || []).map((v) => ({
        id: v.id,
        label: `${v.name} (${v.lang})${v.gender ? ` · ${v.gender}` : ""}`,
        lang: v.lang,
        engine: id,
        gender: v.gender ?? null,
        description: v.description ?? null,
      }));
    }
    return map;
  }, [enginePayloads]);

  const voices = useMemo<TtsVoiceOption[]>(() => {
    if (engineId === "system") return systemVoiceOptions;
    if (engineId === "edge") return backendVoiceOptionsByEngine.edge;
    if (engineId === "piper") return backendVoiceOptionsByEngine.piper;
    return [];
  }, [backendVoiceOptionsByEngine, engineId, systemVoiceOptions]);

  const engines = useMemo<EngineStatus[]>(() => {
    const systemEngine: EngineStatus = {
      id: "system",
      label: "System voices",
      available: browserSupported && systemVoiceOptions.length > 0,
      requiresInternet: false,
      note: "Uses voices installed on this device. Works offline.",
    };
    const fromPayload = (id: EngineId): EngineStatus => {
      const p = enginePayloads.find((e) => e.id === id);
      if (!p) {
        return {
          id,
          label: id === "edge" ? "Microsoft Edge (online)" : "Piper (offline)",
          available: false,
          requiresInternet: id === "edge",
          installHint:
            id === "edge"
              ? "pip install -r apps/backend/requirements-tts.txt (edge-tts)"
              : "pip install -r apps/backend/requirements-tts.txt (piper-tts)",
        };
      }
      return {
        id,
        label: p.label,
        available: p.available,
        requiresInternet: p.requires_internet,
        note: p.note,
        installHint: p.install_hint,
      };
    };
    return [systemEngine, fromPayload("edge"), fromPayload("piper")];
  }, [browserSupported, enginePayloads, systemVoiceOptions.length]);

  // Make sure each engine has a sane voice selected
  useEffect(() => {
    setVoiceIdByEngine((prev) => {
      const next = { ...prev };
      const ensure = (id: EngineId, list: TtsVoiceOption[]) => {
        if (!list.length) return;
        if (next[id] && list.some((v) => v.id === next[id])) return;
        const preferEn = list.find((v) => v.lang.toLowerCase().startsWith("en"));
        next[id] = (preferEn ?? list[0]).id;
      };
      ensure("system", systemVoiceOptions);
      ensure("edge", backendVoiceOptionsByEngine.edge);
      ensure("piper", backendVoiceOptionsByEngine.piper);
      return next;
    });
  }, [backendVoiceOptionsByEngine.edge, backendVoiceOptionsByEngine.piper, systemVoiceOptions]);

  const voiceId = voiceIdByEngine[engineId] ?? null;

  // ------- Setters -------
  const setVoiceId = useCallback(
    (id: string | null) => {
      setVoiceIdByEngine((prev) => ({ ...prev, [engineId]: id }));
    },
    [engineId]
  );
  const setRate = useCallback((n: number) => {
    setRateState(Math.min(2, Math.max(0.5, Number(n.toFixed(2)))));
  }, []);
  const setPitch = useCallback((n: number) => {
    setPitchState(Math.min(2, Math.max(0.5, Number(n.toFixed(2)))));
  }, []);
  const setVolume = useCallback((n: number) => {
    setVolumeState(Math.min(1, Math.max(0, Number(n.toFixed(2)))));
  }, []);

  // ------- Stop everything -------
  const stopBackendAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    if (synthAbortRef.current) {
      synthAbortRef.current.abort();
      synthAbortRef.current = null;
    }
  }, []);

  const stopBrowserSpeech = useCallback(() => {
    if (!browserSupported) return;
    window.speechSynthesis.cancel();
    const u = utteranceRef.current;
    if (u) {
      u.onstart = null;
      u.onend = null;
      u.onerror = null;
      u.onboundary = null;
      u.onpause = null;
      u.onresume = null;
    }
    utteranceRef.current = null;
    pausedAtRef.current = null;
  }, [browserSupported]);

  const stop = useCallback(() => {
    stopBrowserSpeech();
    stopBackendAudio();
    setSpeaking(false);
    setPaused(false);
    setLoading(false);
    setProgress(0);
    fullTextRef.current = "";
    startOffsetRef.current = 0;
    charIndexRef.current = 0;
  }, [stopBackendAudio, stopBrowserSpeech]);

  useEffect(() => () => stop(), [stop]);

  // ------- Engine swap stops playback -------
  const setEngineId = useCallback(
    (id: EngineId) => {
      if (id === engineId) return;
      stop();
      setEngineIdState(id);
    },
    [engineId, stop]
  );

  // ------- System (Web Speech) playback -------
  const resolveSystemVoice = useCallback((): SpeechSynthesisVoice | null => {
    if (!voiceId) return null;
    return systemVoices.find((v) => systemVoiceKey(v) === voiceId) ?? null;
  }, [systemVoices, voiceId]);

  const speakSystemFromOffset = useCallback(
    (offset: number) => {
      if (!browserSupported) return;
      const fullText = fullTextRef.current;
      if (!fullText) return;
      const safeOffset = Math.min(Math.max(0, offset), fullText.length);
      const slice = fullText.slice(safeOffset);
      if (!slice.trim()) {
        setProgress(1);
        setSpeaking(false);
        setPaused(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(slice);
      const voice = resolveSystemVoice();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = volume;

      startOffsetRef.current = safeOffset;
      charIndexRef.current = safeOffset;
      startedAtRef.current = performance.now();
      pausedAtRef.current = null;

      utterance.onstart = () => {
        startedAtRef.current = performance.now();
        setSpeaking(true);
        setPaused(false);
      };
      utterance.onboundary = (event) => {
        if (typeof event.charIndex !== "number") return;
        const absolute = safeOffset + event.charIndex;
        charIndexRef.current = absolute;
        const total = fullTextRef.current.length || 1;
        setProgress(Math.min(1, absolute / total));
      };
      utterance.onpause = () => {
        pausedAtRef.current = performance.now();
        setPaused(true);
      };
      utterance.onresume = () => {
        if (pausedAtRef.current !== null) {
          startedAtRef.current += performance.now() - pausedAtRef.current;
          pausedAtRef.current = null;
        }
        setPaused(false);
      };
      utterance.onend = () => {
        if (utteranceRef.current === utterance) {
          utteranceRef.current = null;
          setSpeaking(false);
          setPaused(false);
          setProgress(1);
        }
      };
      utterance.onerror = () => {
        if (utteranceRef.current === utterance) {
          utteranceRef.current = null;
          setSpeaking(false);
          setPaused(false);
        }
      };
      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
      setSpeaking(true);
      setPaused(false);
    },
    [browserSupported, pitch, rate, resolveSystemVoice, volume]
  );

  // ------- Backend playback (Edge/Piper) -------
  const ensureAudioElement = useCallback(() => {
    if (audioRef.current) return audioRef.current;
    const audio = new Audio();
    audio.preload = "auto";
    audio.addEventListener("play", () => {
      setSpeaking(true);
      setPaused(false);
    });
    audio.addEventListener("pause", () => {
      if (!audio.ended) setPaused(true);
    });
    audio.addEventListener("ended", () => {
      setSpeaking(false);
      setPaused(false);
      setProgress(1);
    });
    audio.addEventListener("timeupdate", () => {
      if (audio.duration > 0 && Number.isFinite(audio.duration)) {
        setProgress(Math.min(1, audio.currentTime / audio.duration));
      }
    });
    audio.addEventListener("error", () => {
      setError("Audio playback error.");
      setSpeaking(false);
      setPaused(false);
      setLoading(false);
    });
    audioRef.current = audio;
    return audio;
  }, []);

  const speakBackend = useCallback(
    async (text: string) => {
      if (!voiceId) {
        setError("No voice selected for this engine.");
        return;
      }
      stopBrowserSpeech();
      stopBackendAudio();
      setError(null);
      setLoading(true);
      setProgress(0);
      setPaused(false);
      setSpeaking(false);

      const audio = ensureAudioElement();
      const controller = new AbortController();
      synthAbortRef.current = controller;

      try {
        const res = await fetch(apiUrl("/tts/synthesize"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            engine: engineId,
            voice: voiceId,
            text,
            rate,
            pitch,
            volume,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          const detail = await res
            .json()
            .then((b) => b?.detail || `synth failed (${res.status})`)
            .catch(() => `synth failed (${res.status})`);
          throw new Error(detail);
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        if (audioObjectUrlRef.current) URL.revokeObjectURL(audioObjectUrlRef.current);
        audioObjectUrlRef.current = objectUrl;
        audio.src = objectUrl;
        audio.volume = volume;
        await audio.play();
        setLoading(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setLoading(false);
          return;
        }
        const message = err instanceof Error ? err.message : "Synthesis failed";
        setError(message);
        setLoading(false);
      }
    },
    [engineId, ensureAudioElement, pitch, rate, stopBackendAudio, stopBrowserSpeech, voiceId, volume]
  );

  // ------- Public controls -------
  const speak = useCallback(
    (raw: string) => {
      const trimmed = raw?.trim();
      if (!trimmed) return;
      const text = raw.length > MAX_CHARS ? `${raw.slice(0, MAX_CHARS)}…` : raw;
      stop();
      fullTextRef.current = text;
      setProgress(0);
      setError(null);
      if (engineId === "system") {
        speakSystemFromOffset(0);
      } else {
        void speakBackend(text);
      }
    },
    [engineId, speakBackend, speakSystemFromOffset, stop]
  );

  const pause = useCallback(() => {
    if (engineId === "system") {
      if (!utteranceRef.current) return;
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        pausedAtRef.current = performance.now();
        setPaused(true);
      }
      return;
    }
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
      setPaused(true);
    }
  }, [engineId]);

  const resume = useCallback(() => {
    if (engineId === "system") {
      if (!utteranceRef.current) return;
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        if (pausedAtRef.current !== null) {
          startedAtRef.current += performance.now() - pausedAtRef.current;
          pausedAtRef.current = null;
        }
        setPaused(false);
      }
      return;
    }
    const audio = audioRef.current;
    if (audio && audio.paused) {
      void audio.play();
      setPaused(false);
    }
  }, [engineId]);

  const toggle = useCallback(() => {
    if (engineId === "system") {
      if (!utteranceRef.current) return;
      if (window.speechSynthesis.paused) resume();
      else if (window.speechSynthesis.speaking) pause();
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play();
    else audio.pause();
  }, [engineId, pause, resume]);

  const skip = useCallback(
    (seconds: number) => {
      if (engineId === "system") {
        if (!fullTextRef.current) return;
        // Estimate live char position then re-speak from new offset.
        const live = (() => {
          const base = charIndexRef.current;
          if (!speaking || paused) return base;
          const elapsedMs = performance.now() - startedAtRef.current;
          const charsAdvanced = (elapsedMs / 1000) * CHARS_PER_SECOND_AT_RATE_1 * rateRef.current;
          return Math.min(fullTextRef.current.length, base + Math.max(0, charsAdvanced));
        })();
        const delta = seconds * CHARS_PER_SECOND_AT_RATE_1 * rateRef.current;
        const target = Math.min(
          fullTextRef.current.length,
          Math.max(0, Math.round(live + delta))
        );
        const wasPaused = paused;
        speakSystemFromOffset(target);
        if (wasPaused) {
          requestAnimationFrame(() => {
            if (window.speechSynthesis.speaking) {
              window.speechSynthesis.pause();
              pausedAtRef.current = performance.now();
              setPaused(true);
            }
          });
        }
        return;
      }
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(audio.duration)) return;
      audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + seconds));
    },
    [engineId, paused, speakSystemFromOffset, speaking]
  );

  // ------- Piper voice download -------
  const downloadPiperVoice = useCallback(
    async (id: string) => {
      setPiperDownloadingId(id);
      setError(null);
      try {
        const res = await fetch(apiUrl("/tts/piper/download"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ voice_id: id }),
        });
        if (!res.ok) {
          const detail = await res
            .json()
            .then((b) => b?.detail || `download failed (${res.status})`)
            .catch(() => `download failed (${res.status})`);
          throw new Error(detail);
        }
        await refreshEngines();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Voice download failed");
      } finally {
        setPiperDownloadingId(null);
      }
    },
    [refreshEngines]
  );

  // Live volume on backend audio
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  // Live rate on backend audio (note: pitch/volume on Edge is baked in at synth time)
  useEffect(() => {
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
      audioRef.current.playbackRate = engineId === "edge" ? 1 : Math.min(2, Math.max(0.5, rate));
    }
  }, [engineId, rate]);

  return useMemo(
    () => ({
      supported: browserSupported || enginePayloads.length > 0,
      ready: voices.length > 0,
      loadingEngines,
      engines,
      engineId,
      voices,
      voiceId,
      rate,
      pitch,
      volume,
      speaking,
      paused,
      loading,
      progress,
      error,
      piperRecommendedVoices,
      piperDownloadingId,
      setEngineId,
      setVoiceId,
      setRate,
      setPitch,
      setVolume,
      speak,
      pause,
      resume,
      toggle,
      stop,
      skip,
      downloadPiperVoice,
      refreshEngines,
    }),
    [
      browserSupported,
      downloadPiperVoice,
      engineId,
      enginePayloads.length,
      engines,
      error,
      loading,
      loadingEngines,
      pause,
      paused,
      piperDownloadingId,
      piperRecommendedVoices,
      pitch,
      progress,
      rate,
      refreshEngines,
      resume,
      setEngineId,
      setPitch,
      setRate,
      setVoiceId,
      setVolume,
      skip,
      speak,
      speaking,
      stop,
      toggle,
      voiceId,
      voices,
      volume,
    ]
  );
}
