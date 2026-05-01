import { ReactNode } from "react";

type ReaderLayoutProps = {
  header: ReactNode;
  sidebar: ReactNode;
  pane: ReactNode;
};

export function ReaderLayout({ header, sidebar, pane }: ReaderLayoutProps) {
  return (
    <section className="flex h-screen w-full min-h-0 flex-col bg-cream-100 text-charcoal-900">
      {header}
      <div className="flex min-h-0 w-full flex-1 overflow-hidden">
        {sidebar}
        <div className="min-w-0 flex-1 overflow-hidden">{pane}</div>
      </div>
    </section>
  );
}
