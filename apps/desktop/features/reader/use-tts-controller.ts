"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const MAX_CHARS = 32_000;
const STORAGE_KEY = "booksync.tts.prefs.v1";
const CHARS_PER_SECOND_AT_RATE_1 = 14;

export type TtsVoiceOption = {
  id: string;
  label: string;
  lang: string;
  isDefault: boolean;
  isLocal: boolean;
};

export type TtsController = {
  supported: boolean;
  voices: TtsVoiceOption[];
  voiceId: string | null;
  rate: number;
  pitch: number;
  volume: number;
  speaking: boolean;
  paused: boolean;
  progress: number;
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
};

type StoredPrefs = {
  voiceId?: string | null;
  rate?: number;
  pitch?: number;
  volume?: number;
};

function readStoredPrefs(): StoredPrefs {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredPrefs;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeStoredPrefs(prefs: StoredPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore quota errors */
  }
}

function voiceKey(voice: SpeechSynthesisVoice): string {
  return `${voice.voiceURI}::${voice.lang}`;
}

function buildVoiceLabel(voice: SpeechSynthesisVoice): string {
  const local = voice.localService ? "" : " · online";
  return `${voice.name} (${voice.lang})${local}`;
}

export function useTtsController(): TtsController {
  const supported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window;

  const stored = useMemo(readStoredPrefs, []);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceId, setVoiceIdState] = useState<string | null>(stored.voiceId ?? null);
  const [rate, setRateState] = useState<number>(stored.rate ?? 1);
  const [pitch, setPitchState] = useState<number>(stored.pitch ?? 1);
  const [volume, setVolumeState] = useState<number>(stored.volume ?? 1);

  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  const fullTextRef = useRef<string>("");
  const startOffsetRef = useRef<number>(0);
  const charIndexRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);
  const pausedAtRef = useRef<number | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const rateRef = useRef(rate);

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;

    const refresh = () => {
      const list = synth.getVoices();
      if (list.length) setVoices(list);
    };

    refresh();
    synth.addEventListener("voiceschanged", refresh);
    return () => {
      synth.removeEventListener("voiceschanged", refresh);
    };
  }, [supported]);

  const voiceOptions = useMemo<TtsVoiceOption[]>(() => {
    if (!voices.length) return [];
    const sorted = [...voices].sort((a, b) => {
      const langA = a.lang || "";
      const langB = b.lang || "";
      const enA = langA.toLowerCase().startsWith("en") ? 0 : 1;
      const enB = langB.toLowerCase().startsWith("en") ? 0 : 1;
      if (enA !== enB) return enA - enB;
      if (langA !== langB) return langA.localeCompare(langB);
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return sorted.map((v) => ({
      id: voiceKey(v),
      label: buildVoiceLabel(v),
      lang: v.lang,
      isDefault: v.default,
      isLocal: v.localService,
    }));
  }, [voices]);

  useEffect(() => {
    if (!voiceOptions.length) return;
    const exists = voiceId && voiceOptions.some((v) => v.id === voiceId);
    if (exists) return;
    const preferredEn = voiceOptions.find((v) => v.lang.toLowerCase().startsWith("en"));
    setVoiceIdState((preferredEn ?? voiceOptions[0]).id);
  }, [voiceOptions, voiceId]);

  useEffect(() => {
    writeStoredPrefs({ voiceId, rate, pitch, volume });
  }, [voiceId, rate, pitch, volume]);

  const setVoiceId = useCallback((id: string | null) => setVoiceIdState(id), []);
  const setRate = useCallback((next: number) => {
    setRateState(Math.min(2, Math.max(0.5, Number(next.toFixed(2)))));
  }, []);
  const setPitch = useCallback((next: number) => {
    setPitchState(Math.min(2, Math.max(0.5, Number(next.toFixed(2)))));
  }, []);
  const setVolume = useCallback((next: number) => {
    setVolumeState(Math.min(1, Math.max(0, Number(next.toFixed(2)))));
  }, []);

  const resolveVoice = useCallback((): SpeechSynthesisVoice | null => {
    if (!voiceId || !voices.length) return null;
    return voices.find((v) => voiceKey(v) === voiceId) ?? null;
  }, [voiceId, voices]);

  const stopInternal = useCallback(
    (clearText: boolean) => {
      if (!supported) return;
      window.speechSynthesis.cancel();
      const u = utteranceRef.current;
      if (u) {
        u.onend = null;
        u.onerror = null;
        u.onboundary = null;
        u.onstart = null;
        u.onpause = null;
        u.onresume = null;
      }
      utteranceRef.current = null;
      pausedAtRef.current = null;
      setSpeaking(false);
      setPaused(false);
      if (clearText) {
        fullTextRef.current = "";
        startOffsetRef.current = 0;
        charIndexRef.current = 0;
        setProgress(0);
      }
    },
    [supported]
  );

  const stop = useCallback(() => stopInternal(true), [stopInternal]);

  useEffect(() => () => stopInternal(true), [stopInternal]);

  const speakFromOffset = useCallback(
    (offset: number) => {
      if (!supported) return;
      const fullText = fullTextRef.current;
      if (!fullText) return;
      const safeOffset = Math.min(Math.max(0, offset), fullText.length);
      const slice = fullText.slice(safeOffset);
      if (!slice.trim()) {
        stopInternal(false);
        setProgress(1);
        return;
      }

      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(slice);
      const voice = resolveVoice();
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
    [pitch, rate, resolveVoice, stopInternal, supported, volume]
  );

  const speak = useCallback(
    (raw: string) => {
      if (!supported) return;
      const trimmed = raw?.trim();
      if (!trimmed) return;
      const text = raw.length > MAX_CHARS ? `${raw.slice(0, MAX_CHARS)}…` : raw;
      stopInternal(true);
      fullTextRef.current = text;
      setProgress(0);
      speakFromOffset(0);
    },
    [speakFromOffset, stopInternal, supported]
  );

  const pause = useCallback(() => {
    if (!supported) return;
    if (!utteranceRef.current) return;
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
      pausedAtRef.current = performance.now();
      setPaused(true);
    }
  }, [supported]);

  const resume = useCallback(() => {
    if (!supported) return;
    if (!utteranceRef.current) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      if (pausedAtRef.current !== null) {
        startedAtRef.current += performance.now() - pausedAtRef.current;
        pausedAtRef.current = null;
      }
      setPaused(false);
    }
  }, [supported]);

  const toggle = useCallback(() => {
    if (!supported) return;
    if (!utteranceRef.current) return;
    if (window.speechSynthesis.paused) resume();
    else if (window.speechSynthesis.speaking) pause();
  }, [pause, resume, supported]);

  const estimateLivePosition = useCallback((): number => {
    const base = charIndexRef.current;
    if (!speaking || paused) return base;
    const elapsedMs = performance.now() - startedAtRef.current;
    const charsAdvanced = (elapsedMs / 1000) * CHARS_PER_SECOND_AT_RATE_1 * rateRef.current;
    return Math.min(fullTextRef.current.length, base + Math.max(0, charsAdvanced));
  }, [paused, speaking]);

  const skip = useCallback(
    (seconds: number) => {
      if (!supported) return;
      if (!fullTextRef.current) return;
      const liveChar = estimateLivePosition();
      const delta = seconds * CHARS_PER_SECOND_AT_RATE_1 * rateRef.current;
      const target = Math.min(
        fullTextRef.current.length,
        Math.max(0, Math.round(liveChar + delta))
      );
      const wasPaused = paused;
      speakFromOffset(target);
      if (wasPaused) {
        requestAnimationFrame(() => {
          if (window.speechSynthesis.speaking) {
            window.speechSynthesis.pause();
            setPaused(true);
            pausedAtRef.current = performance.now();
          }
        });
      }
    },
    [estimateLivePosition, paused, speakFromOffset, supported]
  );

  return useMemo(
    () => ({
      supported,
      voices: voiceOptions,
      voiceId,
      rate,
      pitch,
      volume,
      speaking,
      paused,
      progress,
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
    }),
    [
      pause,
      paused,
      pitch,
      progress,
      rate,
      resume,
      setPitch,
      setRate,
      setVoiceId,
      setVolume,
      skip,
      speak,
      speaking,
      stop,
      supported,
      toggle,
      voiceId,
      voiceOptions,
      volume,
    ]
  );
}
