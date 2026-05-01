import { AudioAsset } from "@/features/library/types";
import { apiUrl } from "@/lib/api";

import { buildAnchorsBySegment } from "@/features/reader/segment-utils";
import { ReaderAnchor, ReaderSegment } from "@/features/reader/types";

export type EditableAnchor = ReaderAnchor & {
  isNew?: boolean;
};

export function audioAssetUrl(audioPath: string) {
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

export function clampTime(value: number, duration: number | null) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  const max = duration && Number.isFinite(duration) ? duration : Number.POSITIVE_INFINITY;
  return Math.max(0, Math.min(value, max));
}

export function formatTime(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "--:--";
  }

  const totalSeconds = Math.max(0, Math.floor(value));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function sortEditorSegments(segments: ReaderSegment[]) {
  return [...segments]
    .filter((segment) => segment.segment_type !== "sentence")
    .sort((left, right) => {
      const leftPage = left.page ?? Number.POSITIVE_INFINITY;
      const rightPage = right.page ?? Number.POSITIVE_INFINITY;

      if (leftPage !== rightPage) {
        return leftPage - rightPage;
      }

      if ((left.paragraph_index ?? 0) !== (right.paragraph_index ?? 0)) {
        return (left.paragraph_index ?? 0) - (right.paragraph_index ?? 0);
      }

      return left.order_index - right.order_index;
    });
}

export function primaryAnchorForSegment(
  anchorsBySegment: Record<string, EditableAnchor[]>,
  segmentId: string,
  audioAssetId: string | null
) {
  const anchors = anchorsBySegment[segmentId] || [];
  if (!audioAssetId) {
    return anchors[0] || null;
  }

  return anchors.find((anchor) => anchor.audio_asset_id === audioAssetId) || null;
}

export function buildEditorAnchorMap(anchors: EditableAnchor[], audioAssetId: string | null) {
  const filteredAnchors = audioAssetId ? anchors.filter((anchor) => anchor.audio_asset_id === audioAssetId) : anchors;
  return buildAnchorsBySegment(filteredAnchors) as Record<string, EditableAnchor[]>;
}

export function validateAnchorDraft(
  anchor: EditableAnchor | null,
  anchors: EditableAnchor[],
  validSegmentIds: Set<string>,
  duration: number | null
) {
  if (!anchor) {
    return null;
  }

  if (!validSegmentIds.has(anchor.segment_id)) {
    return "Selected segment is no longer available.";
  }

  if (!Number.isFinite(anchor.start_time) || anchor.start_time < 0) {
    return "Start time must be a valid non-negative number.";
  }

  if (!Number.isFinite(anchor.end_time) || anchor.end_time < 0) {
    return "End time must be a valid non-negative number.";
  }

  if (duration !== null && anchor.start_time > duration) {
    return "Start time must be within the audio duration.";
  }

  if (anchor.end_time < anchor.start_time) {
    return "Start time must be less than or equal to end time.";
  }

  if (duration !== null && anchor.end_time > duration) {
    return "End time must be within the audio duration.";
  }

  const sameSegmentAnchors = anchors.filter(
    (candidate) =>
      candidate.id !== anchor.id &&
      candidate.segment_id === anchor.segment_id &&
      candidate.audio_asset_id === anchor.audio_asset_id
  );

  for (const candidate of sameSegmentAnchors) {
    const overlaps = anchor.end_time > candidate.start_time && anchor.start_time < candidate.end_time;
    if (overlaps) {
      return "Anchors cannot overlap within the same segment.";
    }
  }

  return null;
}

export function withClampedAnchorTimes(
  anchor: EditableAnchor,
  patch: Partial<Pick<EditableAnchor, "start_time" | "end_time">>,
  duration: number | null
) {
  const nextStart = patch.start_time !== undefined ? clampTime(patch.start_time, duration) : anchor.start_time;
  const nextEnd = patch.end_time !== undefined ? clampTime(patch.end_time, duration) : anchor.end_time;

  return {
    ...anchor,
    start_time: nextStart,
    end_time: nextEnd,
  };
}

export function resolvedAudioAssets(audioAssets: AudioAsset[]) {
  return audioAssets
    .map((asset) => ({
      ...asset,
      file_url: audioAssetUrl(asset.audio_path),
    }))
    .filter((asset): asset is AudioAsset & { file_url: string } => Boolean(asset.file_url));
}
