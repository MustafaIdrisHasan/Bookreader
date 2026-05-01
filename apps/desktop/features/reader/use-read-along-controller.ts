"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AudioAsset } from "@/features/library/types";
import { apiUrl } from "@/lib/api";

import {
  filterAnchorsForAudioAsset,
  findAnchorByTime,
  findFirstAnchorForSegment,
  findSegmentForTimestamp,
} from "./segment-utils";
import { ReaderAnchor } from "./types";

function cancelBrowserSpeech() {
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

type UseReadAlongControllerArgs = {
  audioAssets: AudioAsset[];
  anchorsBySegment: Record<string, ReaderAnchor[]>;
  anchorsByTime: ReaderAnchor[];
  segmentIndexMap: Record<string, number>;
};

function audioAssetUrl(audioPath: string) {
  const normalizedPath = audioPath.replaceAll("\\", "/");
  const storageIndex = normalizedPath.toLowerCase().lastIndexOf("/storage/");

  if (storageIndex >= 0) {
    return apiUrl(normalizedPath.slice(storageIndex));
  }

  if (normalizedPath.startsWith("/storage/")) {
    return apiUrl(normalizedPath);
  }

  return null;
}

export function useReadAlongController({
  audioAssets,
  anchorsBySegment,
  anchorsByTime,
  segmentIndexMap,
}: UseReadAlongControllerArgs) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [followAudioEnabled, setFollowAudioEnabled] = useState(true);
  const [activeAudioAssetId, setActiveAudioAssetId] = useState<string | null>(null);
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [activeAnchorId, setActiveAnchorId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioAssetIdRef = useRef<string | null>(null);
  const activeSegmentIdRef = useRef<string | null>(null);
  const activeAnchorIdRef = useRef<string | null>(null);
  const lastManualScrollAtRef = useRef(0);
  const lastSyncedAtRef = useRef(0);
  const lastResolveAtRef = useRef(0);
  const pendingSeekRef = useRef<{ assetId: string | null; time: number; shouldResume: boolean } | null>(null);
  const resolveActiveSegmentRef = useRef<(currentTime: number) => void>(() => {});

  const resolvedAudioAssets = useMemo(
    () =>
      audioAssets
        .map((asset) => ({
          ...asset,
          file_url: audioAssetUrl(asset.audio_path),
        }))
        .filter((asset): asset is AudioAsset & { file_url: string } => Boolean(asset.file_url)),
    [audioAssets]
  );

  const activeAudioAsset =
    resolvedAudioAssets.find((asset) => asset.id === activeAudioAssetId) || resolvedAudioAssets[0] || null;
  const activeAudioAnchors = useMemo(
    () => filterAnchorsForAudioAsset(anchorsByTime, activeAudioAsset?.id || null),
    [activeAudioAsset?.id, anchorsByTime]
  );

  useEffect(() => {
    activeAudioAssetIdRef.current = activeAudioAssetId;
  }, [activeAudioAssetId]);

  useEffect(() => {
    if (!resolvedAudioAssets.length) {
      setActiveAudioAssetId(null);
      return;
    }

    if (!activeAudioAssetId || !resolvedAudioAssets.some((asset) => asset.id === activeAudioAssetId)) {
      setActiveAudioAssetId(resolvedAudioAssets[0].id);
    }
  }, [activeAudioAssetId, resolvedAudioAssets]);

  const resolveActiveSegment = useCallback(
    (currentTime: number) => {
      if (!activeAudioAnchors.length) {
        if (activeAnchorIdRef.current || activeSegmentIdRef.current) {
          activeAnchorIdRef.current = null;
          activeSegmentIdRef.current = null;
          setActiveAnchorId(null);
          setActiveSegmentId(null);
        }
        return;
      }

      const nextAnchor = findAnchorByTime(activeAudioAnchors, currentTime);
      const nextSegmentId = findSegmentForTimestamp(currentTime, activeAudioAnchors, segmentIndexMap);

      if (!nextAnchor || !nextSegmentId) {
        return;
      }

      if (nextAnchor.id === activeAnchorIdRef.current && nextSegmentId === activeSegmentIdRef.current) {
        lastSyncedAtRef.current = Date.now();
        return;
      }

      activeAnchorIdRef.current = nextAnchor.id;
      activeSegmentIdRef.current = nextSegmentId;
      lastSyncedAtRef.current = Date.now();
      setActiveAnchorId(nextAnchor.id);
      setActiveSegmentId(nextSegmentId);
    },
    [activeAudioAnchors, segmentIndexMap]
  );

  useEffect(() => {
    resolveActiveSegmentRef.current = resolveActiveSegment;
  }, [resolveActiveSegment]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audioRef.current = audio;

    const syncFromAudio = () => {
      const now = performance.now();
      if (now - lastResolveAtRef.current < 90) {
        return;
      }

      lastResolveAtRef.current = now;
      resolveActiveSegmentRef.current(audio.currentTime);
    };

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleLoadedMetadata = () => {
      const pendingSeek = pendingSeekRef.current;
      if (pendingSeek && pendingSeek.assetId === activeAudioAssetIdRef.current) {
        audio.currentTime = pendingSeek.time;
        if (pendingSeek.shouldResume) {
          void audio.play();
        }
        pendingSeekRef.current = null;
      }
      syncFromAudio();
    };

    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("timeupdate", syncFromAudio);
    audio.addEventListener("seeked", syncFromAudio);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);

    return () => {
      audio.pause();
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("timeupdate", syncFromAudio);
      audio.removeEventListener("seeked", syncFromAudio);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (!activeAudioAsset?.file_url) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      setIsPlaying(false);
      return;
    }

    const shouldResume = !audio.paused;
    if (audio.src === activeAudioAsset.file_url) {
      return;
    }

    audio.pause();
    audio.src = activeAudioAsset.file_url;
    audio.load();

    if (shouldResume && !pendingSeekRef.current) {
      void audio.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, [activeAudioAsset]);

  useEffect(() => {
    resolveActiveSegment(audioRef.current?.currentTime || 0);
  }, [resolveActiveSegment]);

  const pausePlayback = useCallback(() => {
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
    }
  }, []);

  const togglePlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeAudioAsset?.file_url) {
      return;
    }

    if (audio.paused) {
      cancelBrowserSpeech();
      void audio.play().catch(() => {
        setIsPlaying(false);
      });
      return;
    }

    audio.pause();
  }, [activeAudioAsset]);

  const seekBy = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    cancelBrowserSpeech();
    audio.currentTime = Math.max(0, audio.currentTime + seconds);
    resolveActiveSegment(audio.currentTime);
  }, [resolveActiveSegment]);

  const seekToSegment = useCallback(
    (segmentId: string) => {
      const anchor = findFirstAnchorForSegment(segmentId, anchorsBySegment, activeAudioAsset?.id || null);
      const audio = audioRef.current;
      if (!anchor || !audio) {
        return;
      }

      const shouldResume = !audio.paused;
      const targetAssetId = anchor.audio_asset_id || activeAudioAsset?.id || null;

      if (targetAssetId && targetAssetId !== activeAudioAsset?.id) {
        pendingSeekRef.current = {
          assetId: targetAssetId,
          time: anchor.start_time,
          shouldResume,
        };
        setActiveAudioAssetId(targetAssetId);
        return;
      }

      cancelBrowserSpeech();
      audio.currentTime = anchor.start_time;
      resolveActiveSegment(anchor.start_time);
    },
    [activeAudioAsset?.id, anchorsBySegment, resolveActiveSegment]
  );

  const noteManualScroll = useCallback(() => {
    lastManualScrollAtRef.current = Date.now();
  }, []);

  const canAutoFollow = useCallback(() => {
    return followAudioEnabled && Date.now() - lastManualScrollAtRef.current > 2200;
  }, [followAudioEnabled]);

  return {
    activeAnchorId,
    activeSegmentId,
    activeAudioAssetLabel: activeAudioAsset?.filename || null,
    canReadAlong: activeAudioAnchors.length > 0,
    canPlayAudio: Boolean(activeAudioAsset?.file_url),
    canAutoFollow,
    followAudioEnabled,
    isPlaying,
    lastManualScrollAtRef,
    lastSyncedAtRef,
    noteManualScroll,
    pausePlayback,
    seekBy,
    seekToSegment,
    setFollowAudioEnabled,
    togglePlayback,
  };
}
