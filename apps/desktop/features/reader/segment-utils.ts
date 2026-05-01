import {
  Chapter,
  ChapterSegmentMeta,
  ReaderAnchor,
  ReaderAnchorResponse,
  ReaderAnchorState,
  ReaderSegment,
  ReaderSegmentResponse,
  ReaderSegmentState,
} from "./types";

const EMPTY_SEGMENT_STATE: ReaderSegmentState = {
  loadState: "idle",
  loadError: null,
  segments: [],
  segmentsByChapter: {},
  segmentIndexMap: {},
  segmentLocatorMap: {},
};

const EMPTY_ANCHOR_STATE: ReaderAnchorState = {
  loadState: "idle",
  loadError: null,
  anchors: [],
  anchorsBySegment: {},
  anchorsByTime: [],
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null;
}

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asNullableNumber(value: unknown) {
  if (value === null || value === undefined) {
    return null;
  }

  const asNumeric = typeof value === "string" ? Number(value) : value;
  return typeof asNumeric === "number" && Number.isFinite(asNumeric) ? asNumeric : null;
}

function pageFromLocator(locator: string | null) {
  if (!locator?.startsWith("page:")) {
    return null;
  }

  const [pageToken] = locator.split("#");
  const page = Number(pageToken.replace("page:", ""));
  return Number.isFinite(page) ? page : null;
}

function paragraphIndexFromLocator(locator: string | null) {
  if (!locator) {
    return null;
  }

  const match = locator.match(/#p:(\d+)/);
  if (!match) {
    return null;
  }

  const paragraphIndex = Number(match[1]);
  return Number.isFinite(paragraphIndex) ? paragraphIndex : null;
}

function buildSegmentId(raw: Record<string, unknown>, fallbackChapterId: string | null, fallbackIndex: number) {
  return (
    asString(raw.id) ||
    asString(raw.segment_id) ||
    `${fallbackChapterId || "book"}-segment-${fallbackIndex + 1}`
  );
}

function normalizeSegment(raw: unknown, fallbackChapterId: string | null, fallbackIndex: number): ReaderSegment | null {
  const record = asRecord(raw);
  if (!record) {
    return null;
  }

  const locator = asString(record.locator) || asString(record.start_locator) || asString(record.href);
  const startLocator = asString(record.start_locator) || locator;
  const endLocator = asString(record.end_locator);
  const text =
    asString(record.text) ||
    asString(record.content) ||
    asString(record.paragraph_text) ||
    asString(record.normalized_text) ||
    "";

  return {
    id: buildSegmentId(record, fallbackChapterId, fallbackIndex),
    book_id: asString(record.book_id) || undefined,
    chapter_id: asString(record.chapter_id) || fallbackChapterId,
    segment_type: (asString(record.segment_type) as ReaderSegment["segment_type"]) || undefined,
    order_index: asNumber(record.order_index) ?? asNumber(record.index) ?? fallbackIndex,
    locator,
    start_locator: startLocator,
    end_locator: endLocator,
    text,
    paragraph_index: asNumber(record.paragraph_index) ?? paragraphIndexFromLocator(startLocator),
    page: asNumber(record.page) ?? asNumber(record.page_number) ?? pageFromLocator(startLocator),
  };
}

export function normalizeReaderSegments(
  payload: ReaderSegmentResponse | null,
  fallbackChapterId: string | null = null
) {
  if (!payload) {
    return [];
  }

  const groupedPayload = Array.isArray(payload) && payload.every((item) => {
    const record = asRecord(item);
    return Boolean(record && Array.isArray(record.segments));
  });

  if (groupedPayload) {
    return payload
      .flatMap((group) => {
        const record = asRecord(group);
        const chapterId = asString(record?.chapter_id) || fallbackChapterId;
        const items = Array.isArray(record?.segments) ? record.segments : [];
        return items
          .map((segment, index) => normalizeSegment(segment, chapterId, index))
          .filter((segment): segment is ReaderSegment => Boolean(segment));
      })
      .sort((left, right) => left.order_index - right.order_index);
  }

  const items = Array.isArray(payload)
    ? payload
    : Array.isArray(payload.segments)
      ? payload.segments
      : Array.isArray(payload.items)
        ? payload.items
        : [];

  const chapterId = Array.isArray(payload) ? fallbackChapterId : payload.chapter_id || fallbackChapterId;

  return items
    .map((segment, index) => normalizeSegment(segment, chapterId, index))
    .filter((segment): segment is ReaderSegment => Boolean(segment))
    .sort((left, right) => left.order_index - right.order_index);
}

function buildAnchorId(raw: Record<string, unknown>, fallbackIndex: number) {
  return asString(raw.id) || asString(raw.anchor_id) || `anchor-${fallbackIndex + 1}`;
}

function normalizeAnchor(raw: unknown, fallbackIndex: number): ReaderAnchor | null {
  const record = asRecord(raw);
  if (!record) {
    return null;
  }

  const segmentId = asString(record.segment_id) || asString(record.segmentId);
  const startTime =
    asNullableNumber(record.start_time_seconds) ??
    asNullableNumber(record.start_time) ??
    asNullableNumber(record.start_seconds) ??
    asNullableNumber(record.start) ??
    asNullableNumber(record.time);
  const endTime =
    asNullableNumber(record.end_time_seconds) ??
    asNullableNumber(record.end_time) ??
    asNullableNumber(record.end_seconds) ??
    asNullableNumber(record.end) ??
    startTime;

  if (!segmentId || startTime === null || endTime === null) {
    return null;
  }

  return {
    id: buildAnchorId(record, fallbackIndex),
    book_id: asString(record.book_id) || undefined,
    audio_asset_id: asString(record.audio_asset_id) || undefined,
    segment_id: segmentId,
    start_time: Math.min(startTime, endTime),
    end_time: Math.max(startTime, endTime),
    confidence: asNullableNumber(record.confidence_score) ?? asNullableNumber(record.confidence),
    source_type: asString(record.source_type) || undefined,
  };
}

export function normalizeReaderAnchors(payload: ReaderAnchorResponse | null): ReaderAnchor[] {
  if (!payload) {
    return [];
  }

  const items = Array.isArray(payload)
    ? payload
    : Array.isArray(payload.anchors)
      ? payload.anchors
      : Array.isArray(payload.items)
        ? payload.items
        : [];

  return items
    .map((anchor, index) => normalizeAnchor(anchor, index))
    .filter((anchor): anchor is ReaderAnchor => Boolean(anchor))
    .sort((left, right) => left.start_time - right.start_time || left.end_time - right.end_time);
}

export function buildSegmentIndexMap(segments: ReaderSegment[]) {
  return segments.reduce<Record<string, number>>((map, segment, index) => {
    map[segment.id] = index;
    return map;
  }, {});
}

export function buildSegmentLocatorMap(segments: ReaderSegment[]) {
  return segments.reduce<Record<string, string[]>>((map, segment) => {
    const locators = [segment.locator, segment.start_locator, segment.end_locator].filter(
      (value): value is string => Boolean(value)
    );

    locators.forEach((locator) => {
      if (!map[locator]) {
        map[locator] = [];
      }

      if (!map[locator].includes(segment.id)) {
        map[locator].push(segment.id);
      }
    });

    return map;
  }, {});
}

export function buildSegmentsByChapter(segments: ReaderSegment[]) {
  return segments.reduce<Record<string, ReaderSegment[]>>((map, segment) => {
    if (!segment.chapter_id) {
      return map;
    }

    if (!map[segment.chapter_id]) {
      map[segment.chapter_id] = [];
    }

    map[segment.chapter_id].push(segment);
    return map;
  }, {});
}

export function buildAnchorsBySegment(anchors: ReaderAnchor[]) {
  return anchors.reduce<Record<string, ReaderAnchor[]>>((map, anchor) => {
    if (!map[anchor.segment_id]) {
      map[anchor.segment_id] = [];
    }

    map[anchor.segment_id].push(anchor);
    return map;
  }, {});
}

export function buildChapterSegmentMeta(chapters: Chapter[], segmentsByChapter: Record<string, ReaderSegment[]>) {
  return chapters.reduce<Record<string, ChapterSegmentMeta>>((map, chapter) => {
    const chapterSegments = (segmentsByChapter[chapter.id] || []).filter((segment) => segment.segment_type !== "sentence");
    map[chapter.id] = {
      count: chapterSegments.length,
      firstSegmentId: chapterSegments[0]?.id || null,
      lastSegmentId: chapterSegments[chapterSegments.length - 1]?.id || null,
    };
    return map;
  }, {});
}

export function createReaderSegmentState(
  segments: ReaderSegment[],
  options?: Pick<ReaderSegmentState, "loadState" | "loadError">
): ReaderSegmentState {
  const dedupedSegments = Array.from(new Map(segments.map((segment) => [segment.id, segment])).values()).sort(
    (left, right) => left.order_index - right.order_index
  );

  return {
    loadState: options?.loadState || "ready",
    loadError: options?.loadError || null,
    segments: dedupedSegments,
    segmentsByChapter: buildSegmentsByChapter(dedupedSegments),
    segmentIndexMap: buildSegmentIndexMap(dedupedSegments),
    segmentLocatorMap: buildSegmentLocatorMap(dedupedSegments),
  };
}

export function createReaderAnchorState(
  anchors: ReaderAnchor[],
  options?: Pick<ReaderAnchorState, "loadState" | "loadError">
): ReaderAnchorState {
  const dedupedAnchors = Array.from(new Map(anchors.map((anchor) => [anchor.id, anchor])).values()).sort(
    (left, right) => left.start_time - right.start_time || left.end_time - right.end_time
  );

  return {
    loadState: options?.loadState || "ready",
    loadError: options?.loadError || null,
    anchors: dedupedAnchors,
    anchorsBySegment: buildAnchorsBySegment(dedupedAnchors),
    anchorsByTime: dedupedAnchors,
  };
}

export function emptyReaderSegmentState(
  loadState: ReaderSegmentState["loadState"] = "idle",
  loadError: string | null = null
) {
  return {
    ...EMPTY_SEGMENT_STATE,
    loadState,
    loadError,
  };
}

export function emptyReaderAnchorState(
  loadState: ReaderAnchorState["loadState"] = "idle",
  loadError: string | null = null
) {
  return {
    ...EMPTY_ANCHOR_STATE,
    loadState,
    loadError,
  };
}

export function findAnchorByTime(anchorsByTime: ReaderAnchor[], timestamp: number) {
  if (!anchorsByTime.length || !Number.isFinite(timestamp)) {
    return null;
  }

  let low = 0;
  let high = anchorsByTime.length - 1;
  let candidate: ReaderAnchor | null = null;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const anchor = anchorsByTime[middle];

    if (timestamp < anchor.start_time) {
      high = middle - 1;
      continue;
    }

    candidate = anchor;
    low = middle + 1;
  }

  if (!candidate) {
    return anchorsByTime[0];
  }

  if (timestamp <= candidate.end_time) {
    return candidate;
  }

  const nextAnchor = anchorsByTime.find((anchor) => anchor.start_time >= timestamp);
  return nextAnchor || candidate;
}

export function findSegmentForTimestamp(
  timestamp: number,
  anchorsByTime: ReaderAnchor[],
  segmentIndexMap: Record<string, number>
) {
  const anchor = findAnchorByTime(anchorsByTime, timestamp);
  if (!anchor) {
    return null;
  }

  if (segmentIndexMap[anchor.segment_id] === undefined) {
    return null;
  }

  return anchor.segment_id;
}

export function filterAnchorsForAudioAsset(anchorsByTime: ReaderAnchor[], audioAssetId: string | null) {
  if (!audioAssetId) {
    return anchorsByTime;
  }

  const matchingAnchors = anchorsByTime.filter((anchor) => !anchor.audio_asset_id || anchor.audio_asset_id === audioAssetId);
  return matchingAnchors.length > 0 ? matchingAnchors : anchorsByTime;
}

export function findFirstAnchorForSegment(
  segmentId: string,
  anchorsBySegment: Record<string, ReaderAnchor[]>,
  audioAssetId: string | null
) {
  const anchors = anchorsBySegment[segmentId] || [];
  if (!audioAssetId) {
    return anchors[0] || null;
  }

  return anchors.find((anchor) => !anchor.audio_asset_id || anchor.audio_asset_id === audioAssetId) || anchors[0] || null;
}

export function findNextSegmentAnchor(
  currentSegmentId: string | null,
  anchorsBySegment: Record<string, ReaderAnchor[]>,
  segmentIndexMap: Record<string, number>,
  anchorsByTime: ReaderAnchor[]
) {
  if (!currentSegmentId) {
    return anchorsByTime[0] || null;
  }

  const currentAnchors = anchorsBySegment[currentSegmentId];
  if (currentAnchors?.[0]) {
    return currentAnchors[0];
  }

  const currentIndex = segmentIndexMap[currentSegmentId];
  if (currentIndex === undefined) {
    return null;
  }

  for (const anchor of anchorsByTime) {
    const anchorSegmentIndex = segmentIndexMap[anchor.segment_id];
    if (anchorSegmentIndex !== undefined && anchorSegmentIndex > currentIndex) {
      return anchor;
    }
  }

  return null;
}
