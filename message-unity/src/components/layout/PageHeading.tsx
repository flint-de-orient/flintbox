import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** The id of the slot AppLayout renders in the top bar. */
export const PAGE_HEADING_SLOT = "page-heading-slot";

interface Props {
  title: string;
  subtitle?: string;
  /**
   * What the top bar should sit on:
   *   "page" — the page gradient (default), for pages that show it
   *   "card" — a flat card surface, for pages whose content is a white panel,
   *            so the bar is the same colour as what is under it.
   */
  surface?: "page" | "card";
}

/**
 * Renders a page's title into the top bar instead of the page body, so the bar
 * carries the heading and the content can start right below it.
 *
 * If the slot is not on screen (a page rendered outside AppLayout), the heading
 * falls back to rendering in place, so nothing ever disappears.
 */
export function PageHeading({ title, subtitle, surface = "page" }: Props) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  // The slot belongs to the layout, which has already mounted by the time a page
  // renders — but look it up in an effect so the first paint can't miss it.
  useEffect(() => {
    setSlot(document.getElementById(PAGE_HEADING_SLOT));
  }, []);

  // The bar takes its colour from the page, so the two never look like different
  // surfaces stacked on each other.
  useEffect(() => {
    const bar = document.getElementById(PAGE_HEADING_SLOT)?.closest("header");
    if (!bar) return;
    bar.dataset.surface = surface;
    return () => { delete bar.dataset.surface; };
  }, [surface]);

  const heading = (
    <div className="min-w-0">
      <h1 className="truncate text-xl font-semibold leading-tight text-foreground">{title}</h1>
      {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  );

  return slot ? createPortal(heading, slot) : heading;
}

export default PageHeading;
