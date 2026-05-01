"use client";

import { useEffect, useRef } from "react";

import { formatTime } from "./anchor-editor-utils";

type AnchorTimelineItem = {
  id: string;
  segment_id: string;
  start_time: number;
};

type AnchorTimelineProps = {
  anchors: AnchorTimelineItem[];
  duration: number | null;
  selectedAnchorId: string | null;
  onDragAnchor: (anchorId: string, time: number) => void;
  onSelectAnchor: (anchorId: string) => void;
};

export function AnchorTimeline({ anchors, duration, selectedAnchorId, onDragAnchor, onSelectAnchor }: AnchorTimelineProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragAnchorIdRef = useRef<string | null>(null);
  const durationRef = useRef(duration);
  const onDragAnchorRef = useRef(onDragAnchor);
  const onSelectAnchorRef = useRef(onSelectAnchor);

  durationRef.current = duration;
  onDragAnchorRef.current = onDragAnchor;
  onSelectAnchorRef.current = onSelectAnchor;

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const currentDuration = durationRef.current;
      if (!dragAnchorIdRef.current || !trackRef.current || !currentDuration || currentDuration <= 0) return;
      const rect = trackRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min((event.clientX - rect.left) / rect.width, 1));
      onDragAnchorRef.current(dragAnchorIdRef.current, ratio * currentDuration);
    };

    const handlePointerUp = () => { dragAnchorIdRef.current = null; };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const tickCount = 10;
  const ticks = duration && duration > 0
    ? Array.from({ length: tickCount + 1 }, (_, i) => (i / tickCount) * duration)
    : [];

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">Timeline</p>
        <p className="text-[12px] tabular-nums text-charcoal-500">{formatTime(duration)}</p>
      </div>

      <div
        ref={trackRef}
        className="relative mt-3 h-12 rounded-lg border border-cream-200 bg-cream-50"
      >
        {/* Tick marks */}
        {ticks.map((time, i) => {
          const pct = duration && duration > 0 ? (time / duration) * 100 : 0;
          return (
            <div key={i} className="absolute top-0 h-full" style={{ left: `${pct}%` }}>
              <div className="h-2 w-px bg-cream-300" />
              {i > 0 && i < tickCount ? (
                <span className="absolute top-2 -translate-x-1/2 text-[8px] tabular-nums text-cream-400">
                  {formatTime(time)}
                </span>
              ) : null}
            </div>
          );
        })}

        {/* Track line */}
        <div className="absolute inset-x-3 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-cream-300" />

        {/* Anchor markers */}
        {anchors.map((anchor) => {
          const left = duration && duration > 0 ? `${(anchor.start_time / duration) * 100}%` : "0%";
          const isSelected = anchor.id === selectedAnchorId;

          return (
            <button
              key={anchor.id}
              type="button"
              onClick={() => onSelectAnchorRef.current(anchor.id)}
              onPointerDown={(event) => {
                dragAnchorIdRef.current = anchor.id;
                onSelectAnchorRef.current(anchor.id);
                event.preventDefault();
              }}
              className={`absolute top-1/2 h-5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm transition-all ${
                isSelected
                  ? "bg-coral-500 shadow-md shadow-coral-500/25 scale-125"
                  : "bg-charcoal-900 hover:bg-coral-400 hover:scale-110"
              }`}
              style={{ left }}
              title={formatTime(anchor.start_time)}
            />
          );
        })}
      </div>
      <p className="mt-1.5 text-[10px] text-cream-400">Drag markers to adjust · Click to select</p>
    </div>
  );
}
