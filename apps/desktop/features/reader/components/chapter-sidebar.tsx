import { Chapter, ChapterSegmentMeta } from "../types";

type ChapterSidebarProps = {
  chapters: Chapter[];
  activeIndex: number;
  segmentMetaByChapter?: Record<string, ChapterSegmentMeta>;
  onSelect: (chapter: Chapter, index: number) => void;
};

export function ChapterSidebar({ chapters, activeIndex, segmentMetaByChapter, onSelect }: ChapterSidebarProps) {
  return (
    <aside className="editorial-scroll hidden w-[240px] shrink-0 border-r border-cream-200 bg-cream-50 lg:flex lg:flex-col">
      <div className="border-b border-cream-200 px-4 py-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-cream-500">Contents</p>
        <p className="mt-1 text-[12px] text-charcoal-500">{chapters.length} chapters</p>
      </div>

      <div className="editorial-scroll flex-1 overflow-y-auto p-2">
        {chapters.map((chapter, index) => {
          const isActive = index === activeIndex;
          const segCount = segmentMetaByChapter?.[chapter.id]?.count ?? 0;

          return (
            <button
              key={chapter.id}
              type="button"
              onClick={() => onSelect(chapter, index)}
              data-chapter-id={chapter.id}
              data-first-segment-id={segmentMetaByChapter?.[chapter.id]?.firstSegmentId || undefined}
              data-last-segment-id={segmentMetaByChapter?.[chapter.id]?.lastSegmentId || undefined}
              data-segment-count={segCount}
              className={`group mb-0.5 flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-all ${
                isActive
                  ? "bg-white shadow-card-sm"
                  : "hover:bg-cream-100"
              }`}
            >
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-semibold ${
                isActive ? "bg-coral-500 text-white" : "bg-cream-200 text-cream-500"
              }`}>
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`line-clamp-2 text-[12px] font-medium leading-4 ${
                  isActive ? "text-charcoal-900" : "text-charcoal-600"
                }`}>
                  {chapter.title}
                </p>
                {segCount > 0 ? (
                  <p className="mt-1 text-[10px] text-cream-400">{segCount} segments</p>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
