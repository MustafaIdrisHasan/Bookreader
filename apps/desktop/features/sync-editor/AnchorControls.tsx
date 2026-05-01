import { ReaderSegment } from "@/features/reader/types";

import { EditableAnchor, formatTime } from "./anchor-editor-utils";

type AnchorControlsProps = {
  audioDuration: number | null;
  canCreateAnchor: boolean;
  error: string | null;
  isSaving: boolean;
  onChangeEnd: (value: number) => void;
  onChangeStart: (value: number) => void;
  onCreateAnchor: () => void;
  onDeleteAnchor: () => void;
  onJumpToAnchor: () => void;
  onSaveAnchor: () => void;
  selectedAnchor: EditableAnchor | null;
  selectedSegment: ReaderSegment | null;
  validationError: string | null;
};

export function AnchorControls({
  audioDuration,
  canCreateAnchor,
  error,
  isSaving,
  onChangeEnd,
  onChangeStart,
  onCreateAnchor,
  onDeleteAnchor,
  onJumpToAnchor,
  onSaveAnchor,
  selectedAnchor,
  selectedSegment,
  validationError,
}: AnchorControlsProps) {
  const inputClass =
    "mt-1.5 w-full rounded-lg border border-cream-200 bg-cream-50 px-3 py-2 text-[13px] tabular-nums text-charcoal-900 outline-none transition focus:border-coral-400 focus:ring-2 focus:ring-coral-400/10";
  const labelClass = "text-[10px] font-semibold uppercase tracking-[0.12em] text-cream-500";
  const btnSecondary =
    "rounded-lg border border-cream-200 bg-white px-3 py-1.5 text-[12px] font-medium text-charcoal-600 shadow-card-sm transition hover:border-cream-300 hover:text-charcoal-900 disabled:opacity-30 disabled:cursor-not-allowed";
  const btnPrimary =
    "rounded-lg bg-coral-500 px-3 py-1.5 text-[12px] font-medium text-white shadow-card-sm transition hover:bg-coral-600 disabled:opacity-30 disabled:cursor-not-allowed";
  const btnDanger =
    "rounded-lg border border-coral-200 px-3 py-1.5 text-[12px] font-medium text-coral-600 transition hover:bg-coral-50 disabled:opacity-30 disabled:cursor-not-allowed";

  return (
    <section className="rounded-xl border border-cream-200 bg-white shadow-card-sm">
      <div className="border-b border-cream-200 px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">Anchor Controls</p>
        <p className="mt-0.5 text-[11px] text-charcoal-500">
          {selectedAnchor ? "Adjust timing for the selected anchor." : "Select a segment to begin."}
        </p>
      </div>

      <div className="space-y-4 p-4">
        {/* Segment preview */}
        <div className="rounded-lg border border-cream-200 bg-cream-50/50 p-3">
          <p className="text-[12px] font-medium text-charcoal-900">{selectedSegment?.id ? `Segment ${selectedSegment.id.slice(0, 8)}` : "No segment selected"}</p>
          <p className="mt-1 line-clamp-3 text-[12px] leading-5 text-charcoal-500">
            {selectedSegment?.text || "Choose a segment from the list."}
          </p>
        </div>

        {selectedAnchor ? (
          <>
            {/* Time inputs */}
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className={labelClass}>Start time</span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={audioDuration ?? undefined}
                  value={selectedAnchor.start_time}
                  onChange={(e) => onChangeStart(Number(e.target.value))}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>End time</span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={audioDuration ?? undefined}
                  value={selectedAnchor.end_time}
                  onChange={(e) => onChangeEnd(Number(e.target.value))}
                  className={inputClass}
                />
              </label>
            </div>

            {/* Time display */}
            <p className="text-center text-[11px] tabular-nums text-cream-400">
              {formatTime(selectedAnchor.start_time)} → {formatTime(selectedAnchor.end_time)}
            </p>

            {validationError ? (
              <div className="flex items-center gap-2 rounded-lg border border-coral-200 bg-coral-50 px-3 py-2 text-[12px] text-coral-700">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" /><path d="M6 3.5v2.5M6 8v.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>
                {validationError}
              </div>
            ) : null}

            {/* Actions */}
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={onCreateAnchor} disabled={!canCreateAnchor || isSaving} className={btnSecondary}>New</button>
              <button type="button" onClick={onJumpToAnchor} className={btnSecondary}>Jump</button>
              <button type="button" onClick={onSaveAnchor} disabled={Boolean(validationError) || isSaving} className={btnPrimary}>
                {isSaving ? "Saving…" : "Save"}
              </button>
              <button type="button" onClick={onDeleteAnchor} disabled={isSaving} className={btnDanger}>Delete</button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={onCreateAnchor}
            disabled={!canCreateAnchor}
            className={`w-full ${btnPrimary}`}
          >
            Create New Anchor
          </button>
        )}

        {error ? (
          <div className="flex items-center gap-2 rounded-lg border border-coral-200 bg-coral-50 px-3 py-2 text-[12px] text-coral-700">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" /><path d="M6 3.5v2.5M6 8v.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>
            {error}
          </div>
        ) : null}
      </div>
    </section>
  );
}
