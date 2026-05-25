"use client";

import { useEffect, useState } from "react";
import { getCompareSlugs } from "@/lib/product/compare-state";

// Pushes page content down by the CompareBar height (h-16 ≈ 64px) when the
// bar is visible, preventing it from covering product descriptions at the
// bottom of the viewport. Rendered inside <main> at the end of layout.tsx.
// Matches the same "cf-compare-change" event loop as CompareBar/AddToCompareButton.
export function CompareBarSpacer() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const sync = () => setVisible(getCompareSlugs().length > 0);
    sync();
    window.addEventListener("cf-compare-change", sync);
    return () => window.removeEventListener("cf-compare-change", sync);
  }, []);

  return visible ? (
    <div aria-hidden="true" data-testid="compare-bar-spacer" className="h-16" />
  ) : null;
}
