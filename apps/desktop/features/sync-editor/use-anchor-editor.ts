"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AudioAsset, Book } from "@/features/library/types";
import { api, apiOptional } from "@/lib/api";
import { normalizeReaderAnchors, normalizeReaderSegments } from "@/features/reader/segment-utils";
import { ReaderAnchorResponse, ReaderSegment, ReaderSegmentResponse } from "@/features/reader/types";

import {
  buildEditorAnchorMap,
  EditableAnchor,
  primaryAnchorForSegment,
  resolvedAudioAssets,
  sortEditorSegments,
  validateAnchorDraft,
  withClampedAnchorTimes,
} from "./anchor-editor-utils";

type SaveAnchorPayload = {
  start_time_seconds: number;
  end_time_seconds: number | null;
};

export function useAnchorEditor(bookId: string | null) {
  const [book, setBook] = useState<Book | null>(null);
  const [segments, setSegments] = useState<ReaderSegment[]>([]);
  const [anchors, setAnchors] = useState<EditableAnchor[]>([]);
  const [selectedAnchorId, setSelectedAnchorId] = useState<string | null>(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [selectedAudioAssetId, setSelectedAudioAssetId] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewFrameRef = useRef<number | null>(null);

  const loadEditor = useCallback(async () => {
    if (!bookId) {
      setBook(null);
      setSegments([]);
      setAnchors([]);
      setSelectedAnchorId(null);
      setSelectedSegmentId(null);
      setSelectedAudioAssetId(null);
      setError(null);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const [nextBook, nextSegmentsPayload, nextAnchorsPayload] = await Promise.all([
        api<Book>(`/library/books/${bookId}`),
        apiOptional<ReaderSegmentResponse>(`/books/${bookId}/segments`),
        apiOptional<ReaderAnchorResponse>(`/books/${bookId}/anchors`),
      ]);

      const nextSegments = sortEditorSegments(normalizeReaderSegments(nextSegmentsPayload));
      const nextAnchors = normalizeReaderAnchors(nextAnchorsPayload) as EditableAnchor[];
      const nextAudioAssets = resolvedAudioAssets(nextBook.audio_assets || []);

      setBook(nextBook);
      setSegments(nextSegments);
      setAnchors(nextAnchors);
      setSelectedAudioAssetId(nextAudioAssets[0]?.id || nextBook.audio_assets[0]?.id || null);

      const firstAnchor = nextAnchors[0] || null;
      setSelectedAnchorId(firstAnchor?.id || null);
      setSelectedSegmentId(firstAnchor?.segment_id || nextSegments[0]?.id || null);
      setAudioDuration(nextAudioAssets[0]?.duration_seconds ?? nextBook.audio_assets[0]?.duration_seconds ?? null);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Failed to load sync editor.");
    } finally {
      setIsLoading(false);
    }
  }, [bookId]);

  useEffect(() => {
    void loadEditor();
  }, [loadEditor]);

  useEffect(() => {
    return () => {
      if (previewFrameRef.current) {
        cancelAnimationFrame(previewFrameRef.current);
      }
    };
  }, []);

  const playableAudioAssets = useMemo(() => resolvedAudioAssets(book?.audio_assets || []), [book?.audio_assets]);
  const selectedAudioAsset =
    playableAudioAssets.find((asset) => asset.id === selectedAudioAssetId) ||
    playableAudioAssets[0] ||
    null;

  const selectedAssetDuration = selectedAudioAsset?.duration_seconds ?? null;
  useEffect(() => {
    setAudioDuration(selectedAssetDuration);
  }, [selectedAssetDuration]);

  const visibleAnchors = useMemo(
    () => anchors.filter((anchor) => !selectedAudioAssetId || anchor.audio_asset_id === selectedAudioAssetId),
    [anchors, selectedAudioAssetId]
  );
  const anchorsBySegment = useMemo(
    () => buildEditorAnchorMap(anchors, selectedAudioAssetId),
    [anchors, selectedAudioAssetId]
  );
  const selectedAnchor = visibleAnchors.find((anchor) => anchor.id === selectedAnchorId) || null;
  const selectedSegment =
    segments.find((segment) => segment.id === (selectedAnchor?.segment_id || selectedSegmentId)) || null;
  const validSegmentIds = useMemo(() => new Set(segments.map((segment) => segment.id)), [segments]);
  const validationError = useMemo(
    () => validateAnchorDraft(selectedAnchor, visibleAnchors, validSegmentIds, audioDuration),
    [audioDuration, selectedAnchor, validSegmentIds, visibleAnchors]
  );

  useEffect(() => {
    if (!selectedAudioAssetId) {
      setSelectedAnchorId(null);
      return;
    }

    if (selectedAnchorId && visibleAnchors.some((anchor) => anchor.id === selectedAnchorId)) {
      return;
    }

    const nextAnchor = selectedSegmentId ? primaryAnchorForSegment(anchorsBySegment, selectedSegmentId, selectedAudioAssetId) : null;
    setSelectedAnchorId(nextAnchor?.id || null);
  }, [anchorsBySegment, selectedAnchorId, selectedAudioAssetId, selectedSegmentId, visibleAnchors]);

  const seekAudioTo = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    audio.currentTime = Math.max(0, time);
  }, []);

  const previewAudioAt = useCallback(
    (time: number) => {
      if (previewFrameRef.current) {
        cancelAnimationFrame(previewFrameRef.current);
      }

      previewFrameRef.current = requestAnimationFrame(() => {
        seekAudioTo(time);
        previewFrameRef.current = null;
      });
    },
    [seekAudioTo]
  );

  const selectAnchor = useCallback(
    (anchorId: string) => {
      const anchor = visibleAnchors.find((item) => item.id === anchorId);
      setError(null);
      setSelectedAnchorId(anchor?.id || null);
      setSelectedSegmentId(anchor?.segment_id || null);
      if (anchor) {
        seekAudioTo(anchor.start_time);
      }
    },
    [seekAudioTo, visibleAnchors]
  );

  const selectSegment = useCallback(
    (segmentId: string) => {
      const anchor = primaryAnchorForSegment(anchorsBySegment, segmentId, selectedAudioAssetId);
      setError(null);
      setSelectedSegmentId(segmentId);
      setSelectedAnchorId(anchor?.id || null);
    },
    [anchorsBySegment, selectedAudioAssetId]
  );

  const updateAnchorTime = useCallback(
    (anchorId: string, patch: Partial<Pick<EditableAnchor, "start_time" | "end_time">>, options?: { preview?: boolean }) => {
      let nextAnchorTime = 0;
      setError(null);
      setAnchors((currentAnchors) =>
        currentAnchors.map((anchor) => {
          if (anchor.id !== anchorId) {
            return anchor;
          }

          const nextAnchor = withClampedAnchorTimes(anchor, patch, audioDuration);
          nextAnchorTime = nextAnchor.start_time;
          return nextAnchor;
        })
      );

      if (options?.preview) {
        previewAudioAt(nextAnchorTime);
      }
    },
    [audioDuration, previewAudioAt]
  );

  const createAnchor = useCallback(
    (segmentId?: string) => {
      const targetSegmentId = segmentId || selectedSegmentId;
      if (!targetSegmentId || !selectedAudioAssetId) {
        setError("Select a segment and audio file before creating an anchor.");
        return;
      }

      const currentTime = audioRef.current?.currentTime || 0;
      const newAnchor: EditableAnchor = {
        id: `draft-${crypto.randomUUID()}`,
        audio_asset_id: selectedAudioAssetId,
        book_id: bookId || undefined,
        confidence: 1,
        end_time: currentTime,
        isNew: true,
        segment_id: targetSegmentId,
        source_type: "manual",
        start_time: currentTime,
      };

      setAnchors((currentAnchors) => [...currentAnchors, newAnchor]);
      setSelectedSegmentId(targetSegmentId);
      setSelectedAnchorId(newAnchor.id);
      setError(null);
    },
    [bookId, selectedAudioAssetId, selectedSegmentId]
  );

  const saveAnchor = useCallback(
    async (anchorId?: string) => {
      const targetAnchor = (anchorId ? anchors.find((anchor) => anchor.id === anchorId) : selectedAnchor) || null;
      if (!targetAnchor) {
        return;
      }

      const nextValidationError = validateAnchorDraft(targetAnchor, visibleAnchors, validSegmentIds, audioDuration);
      if (nextValidationError) {
        setError(nextValidationError);
        return;
      }

      const payload: SaveAnchorPayload = {
        start_time_seconds: targetAnchor.start_time,
        end_time_seconds: targetAnchor.end_time,
      };

      try {
        setIsSaving(true);
        setError(null);

        if (targetAnchor.isNew) {
          const created = await api<{
            id: string;
            book_id: string;
            audio_asset_id: string;
            segment_id: string;
            start_time_seconds: number;
            end_time_seconds: number | null;
            confidence_score: number | null;
            source_type: string;
          }>("/anchors", {
            method: "POST",
            body: JSON.stringify({
              ...payload,
              segment_id: targetAnchor.segment_id,
              audio_asset_id: targetAnchor.audio_asset_id,
              confidence_score: targetAnchor.confidence,
              source_type: targetAnchor.source_type || "manual",
            }),
          });
          const normalizedAnchor = normalizeReaderAnchors([created])[0] as EditableAnchor;

          setAnchors((currentAnchors) =>
            currentAnchors.map((anchor) => (anchor.id === targetAnchor.id ? normalizedAnchor : anchor))
          );
          setSelectedAnchorId(normalizedAnchor.id);
          return;
        }

        const updated = await api<{
          id: string;
          book_id: string;
          audio_asset_id: string;
          segment_id: string;
          start_time_seconds: number;
          end_time_seconds: number | null;
          confidence_score: number | null;
          source_type: string;
        }>(`/anchors/${targetAnchor.id}`, {
          method: "PATCH",
          body: JSON.stringify({ ...payload, source_type: "manual" }),
        });
        const normalizedAnchor = normalizeReaderAnchors([updated])[0] as EditableAnchor;
        setAnchors((currentAnchors) =>
          currentAnchors.map((anchor) => (anchor.id === targetAnchor.id ? normalizedAnchor : anchor))
        );
      } catch (nextError) {
        setError(nextError instanceof Error ? nextError.message : "Failed to save anchor.");
      } finally {
        setIsSaving(false);
      }
    },
    [anchors, audioDuration, selectedAnchor, validSegmentIds, visibleAnchors]
  );

  const deleteAnchor = useCallback(
    async (anchorId?: string) => {
      const targetAnchor = (anchorId ? anchors.find((anchor) => anchor.id === anchorId) : selectedAnchor) || null;
      if (!targetAnchor) {
        return;
      }

      if (targetAnchor.isNew) {
        setAnchors((currentAnchors) => currentAnchors.filter((anchor) => anchor.id !== targetAnchor.id));
        setSelectedAnchorId(null);
        return;
      }

      try {
        setIsSaving(true);
        setError(null);
        await api(`/anchors/${targetAnchor.id}`, {
          method: "DELETE",
        });
        setAnchors((currentAnchors) => currentAnchors.filter((anchor) => anchor.id !== targetAnchor.id));
        setSelectedAnchorId(null);
      } catch (nextError) {
        setError(nextError instanceof Error ? nextError.message : "Failed to delete anchor.");
      } finally {
        setIsSaving(false);
      }
    },
    [anchors, selectedAnchor]
  );

  const jumpToAnchor = useCallback(
    (anchorId?: string) => {
      const targetAnchor = (anchorId ? anchors.find((anchor) => anchor.id === anchorId) : selectedAnchor) || null;
      if (!targetAnchor) {
        return;
      }

      seekAudioTo(targetAnchor.start_time);
    },
    [anchors, seekAudioTo, selectedAnchor]
  );

  const reloadAnchors = useCallback(async () => {
    if (!bookId) {
      return;
    }

    try {
      const payload = await apiOptional<ReaderAnchorResponse>(`/books/${bookId}/anchors`);
      const nextAnchors = normalizeReaderAnchors(payload) as EditableAnchor[];
      setAnchors(nextAnchors);
    } catch {
      // silently ignore — caller can show its own error
    }
  }, [bookId]);

  return {
    anchors: visibleAnchors,
    anchorsBySegment,
    audioDuration,
    audioRef,
    book,
    canCreateAnchor: Boolean(selectedSegmentId && selectedAudioAssetId),
    currentAudioUrl: selectedAudioAsset?.file_url || null,
    createAnchor,
    deleteAnchor,
    error,
    isLoading,
    isSaving,
    jumpToAnchor,
    playableAudioAssets,
    previewAudioAt,
    reloadAnchors,
    saveAnchor,
    segments,
    selectAnchor,
    selectSegment,
    selectedAnchor,
    selectedAnchorId,
    selectedAudioAssetId,
    selectedSegment,
    selectedSegmentId,
    setAudioDuration,
    setSelectedAudioAssetId,
    updateAnchorTime,
    validationError,
  };
}
