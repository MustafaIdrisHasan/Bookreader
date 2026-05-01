export type AudioAsset = {
  id: string;
  book_id: string;
  audio_path: string;
  duration_seconds: number | null;
  format: string | null;
  filename: string;
  part_number: number | null;
  created_at: string;
};

export type BookListItem = {
  id: string;
  title: string;
  author: string | null;
  cover_image_path: string | null;
  pdf_path: string | null;
  epub_path: string | null;
  preferred_text_source: string | null;
  preferred_display_mode: string | null;
  created_at: string;
  updated_at: string;
  audio_asset_count: number;
  status: string;
};

export type Book = {
  id: string;
  title: string;
  author: string | null;
  cover_image_path: string | null;
  pdf_path: string | null;
  epub_path: string | null;
  /** Path served by the API (e.g. /storage/books/… ) for the active PDF or EPUB */
  reader_file_url?: string | null;
  preferred_text_source: string | null;
  preferred_display_mode: string | null;
  created_at: string;
  updated_at: string;
  audio_assets: AudioAsset[];
  chapters: {
    id: string;
    title: string;
    order_index: number;
    start_locator: string;
    end_locator: string;
  }[];
  reading_progress: {
    id: string | null;
    book_id: string;
    current_locator: string | null;
    completion_percent: number;
    last_opened_at: string | null;
  } | null;
  status: string;
};

export type ImportFilePreview = {
  filename: string;
  extension: string;
  inferred_title: string;
  kind: string;
};

export type MatchSuggestion = {
  confidence: string;
  score: number;
  reason: string;
  suggested_book_id: string | null;
  suggested_book_title: string | null;
};

export type ImportResult = {
  action: string;
  message: string;
  files: ImportFilePreview[];
  book: Book | null;
  suggested_match: MatchSuggestion | null;
};

export type ImportResponse = {
  results: ImportResult[];
};
