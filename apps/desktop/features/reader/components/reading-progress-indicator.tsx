type ReadingProgressIndicatorProps = {
  percent: number;
};

export function ReadingProgressIndicator({ percent }: ReadingProgressIndicatorProps) {
  const clamped = Math.max(0, Math.min(percent, 100));

  return (
    <div className="flex items-center gap-2 rounded-lg border border-cream-200 bg-white px-2.5 py-1.5 shadow-card-sm">
      <div className="h-1 w-16 overflow-hidden rounded-full bg-cream-200">
        <div
          className="h-full rounded-full bg-coral-500 transition-all duration-500"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="text-[10px] font-semibold tabular-nums text-charcoal-500">{Math.round(clamped)}%</span>
    </div>
  );
}
