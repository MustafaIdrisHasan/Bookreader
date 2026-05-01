import { ReaderSegment } from "@/features/reader/types";

import { EditableAnchor, formatTime } from "./anchor-editor-utils";

type SegmentListProps = {
  anchorsBySegment: Record<string, EditableAnchor[]>;
  segments: ReaderSegment[];
  selectedSegmentId: string | null;
  onSelectSegment: (segmentId: string) => void;
};

function previewText(text: string) {
  return text.length > 100 ? `${text.slice(0, 97)}…` : text;
}

export function SegmentList({ anchorsBySegment, segments, selectedSegmentId, onSelectSegment }: SegmentListProps) {
  return (
    <section className="rounded-xl border border-cream-200 bg-white shadow-card-sm">
      <div className="flex items-center justify-between border-b border-cream-200 px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">Segments</p>
          <p className="mt-0.5 text-[11px] text-charcoal-500">Select to inspect or create an anchor.</p>
        </div>
        <span className="rounded-md bg-cream-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-charcoal-500">
          {segments.length}
        </span>
      </div>

      <div className="editorial-scroll max-h-[520px] overflow-y-auto">
        {/* Table header */}
        <div className="sticky top-0 z-[1] grid grid-cols-[100px_minmax(0,1fr)_70px_70px] gap-2 border-b border-cream-200 bg-cream-50 px-4 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cream-400">ID</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cream-400">Preview</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cream-400">Start</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cream-400">End</p>
        </div>

        {segments.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[13px] text-charcoal-500">No segments found.</p>
            <p className="mt-0.5 text-[11px] text-cream-400">Open this book in the reader first.</p>
          </div>
        ) : null}

        {segments.map((segment) => {
          const anchor = anchorsBySegment[segment.id]?.[0] || null;
          const isSelected = selectedSegmentId === segment.id;

          return (
            <button
              key={segment.id}
              type="button"
              onClick={() => onSelectSegment(segment.id)}
              className={`grid w-full grid-cols-[100px_minmax(0,1fr)_70px_70px] gap-2 border-b border-cream-100 px-4 py-2.5 text-left transition-all last:border-b-0 ${
                isSelected
                  ? "bg-coral-50/60 border-l-2 border-l-coral-500"
                  : "hover:bg-cream-50"
              }`}
            >
              <div className={`truncate text-[11px] font-mono ${isSelected ? "text-coral-600 font-medium" : "text-cream-500"}`}>
                {segment.id.slice(0, 8)}
              </div>
              <div className="min-w-0 truncate text-[12px] text-charcoal-600">
                {previewText(segment.text)}
              </div>
              <div className={`text-[11px] tabular-nums ${anchor ? "text-charcoal-600" : "text-cream-300"}`}>
                {anchor ? formatTime(anchor.start_time) : "—"}
              </div>
              <div className={`text-[11px] tabular-nums ${anchor ? "text-charcoal-600" : "text-cream-300"}`}>
                {anchor ? formatTime(anchor.end_time) : "—"}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
