export type Chapter = {
  id: string;
  book_id?: string;
  title: string;
  order_index: number;
  start_locator: string;
  end_locator: string;
};

export type Paragraph = {
  text: string;
  start_locator: string;
  end_locator: string;
};

export type ChapterContent = {
  id: string;
  title: string;
  order_index: number;
  start_locator: string;
  end_locator: string;
  paragraphs: Paragraph[];
};

export type ReaderContent = {
  book_id: string;
  title: string;
  source_type: "pdf" | "epub";
  file_url: string;
  chapters: ChapterContent[];
  /** PDF: true while full chapter index is still building in the background */
  chapters_pending?: boolean;
};

export type TextSegment = {
  id: string;
  book_id: string;
  chapter_id: string;
  segment_type: "paragraph" | "sentence";
  content: string;
  order_index: number;
  start_locator: string;
  end_locator: string;
};

export type ChapterSegments = {
  chapter_id: string;
  chapter_title: string;
  segments: TextSegment[];
};

export type ReadingProgress = {
  id: string | null;
  book_id: string;
  current_locator: string | null;
  completion_percent: number;
  last_opened_at: string | null;
};

export type ReaderSegment = {
  id: string;
  book_id?: string;
  chapter_id: string | null;
  segment_type?: "paragraph" | "sentence";
  order_index: number;
  locator: string | null;
  start_locator: string | null;
  end_locator: string | null;
  text: string;
  paragraph_index: number | null;
  page: number | null;
};

export type ReaderSegmentResponse =
  | ReaderSegment[]
  | {
      chapter_id: string;
      chapter_title?: string;
      segments: ReaderSegment[];
    }[]
  | {
      segments?: ReaderSegment[];
      items?: ReaderSegment[];
      chapter_id?: string | null;
      chapter_title?: string;
    };

export type ReaderSegmentState = {
  loadState: "idle" | "loading" | "ready" | "error";
  loadError: string | null;
  segments: ReaderSegment[];
  segmentsByChapter: Record<string, ReaderSegment[]>;
  segmentIndexMap: Record<string, number>;
  segmentLocatorMap: Record<string, string[]>;
};

export type ReaderAnchor = {
  id: string;
  book_id?: string;
  audio_asset_id?: string;
  segment_id: string;
  start_time: number;
  end_time: number;
  confidence: number | null;
  source_type?: string;
};

/** Raw API anchor shape (start_time_seconds, etc.) — normalized to ReaderAnchor at runtime */
export type ReaderAnchorResponse =
  | ReaderAnchor[]
  | Array<Record<string, unknown>>
  | {
      anchors?: ReaderAnchor[] | Array<Record<string, unknown>>;
      items?: ReaderAnchor[] | Array<Record<string, unknown>>;
    };

export type ReaderAnchorState = {
  loadState: "idle" | "loading" | "ready" | "error";
  loadError: string | null;
  anchors: ReaderAnchor[];
  anchorsBySegment: Record<string, ReaderAnchor[]>;
  anchorsByTime: ReaderAnchor[];
};

export type ChapterSegmentMeta = {
  count: number;
  firstSegmentId: string | null;
  lastSegmentId: string | null;
};
