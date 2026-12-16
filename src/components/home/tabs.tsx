"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { nextTabIndex } from "./tab-keys";

export type TabItem = {
  /** Stable key, also used in the tab and panel ids. */
  id: string;
  tab: ReactNode;
  panel: ReactNode;
};

/**
 * Accessible tabs (WAI-ARIA tabs pattern, automatic activation): one tab
 * stop for the list, arrow keys / Home / End to move, and the selected
 * tab marked with aria-selected and a visible style.
 *
 * Every panel is server-rendered, so all content is in the HTML; panels
 * other than the selected one carry the `hidden` attribute.
 */
export function Tabs({
  label,
  items,
  className,
  listClassName,
}: {
  /** Accessible name for the tab list. */
  label: string;
  items: TabItem[];
  className?: string;
  listClassName?: string;
}) {
  const base = useId();
  const [selected, setSelected] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const tabId = (id: string) => `${base}-tab-${id}`;
  const panelId = (id: string) => `${base}-panel-${id}`;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const next = nextTabIndex(event.key, selected, items.length);
    if (next === null) return;
    event.preventDefault();
    setSelected(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className={cx(
          "inline-flex max-w-full flex-wrap gap-1 rounded-lg border border-border bg-surface-2 p-1",
          listClassName,
        )}
      >
        {items.map((item, index) => {
          const isSelected = index === selected;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={tabId(item.id)}
              aria-selected={isSelected}
              aria-controls={panelId(item.id)}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setSelected(index)}
              className={cx(
                "inline-flex min-h-10 items-center gap-2 rounded-md border px-3 text-sm font-medium",
                "transition-[color,background-color,border-color] duration-150",
                isSelected
                  ? "border-border-strong bg-background text-foreground shadow-sm"
                  : "border-transparent text-muted hover:bg-background/60 hover:text-foreground",
              )}
            >
              {item.tab}
            </button>
          );
        })}
      </div>

      {items.map((item, index) => (
        <div
          key={item.id}
          role="tabpanel"
          id={panelId(item.id)}
          aria-labelledby={tabId(item.id)}
          tabIndex={0}
          hidden={index !== selected}
          data-tab-panel={item.id}
          className="mt-5 rounded-lg outline-offset-4"
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}
