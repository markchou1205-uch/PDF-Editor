
"use client";

import type { TextContentWithStyles } from '../types';

function median(nums: number[]): number {
  const a = nums.slice().sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : 0;
}

/**
 * Applies a baseline correction to the entire TextLayer.
 * - If textContent with styles (ascent/descent) is provided, it estimates the correction automatically.
 * - Otherwise, it uses a manual em value.
 * @returns The applied pixel value (negative for upward shift).
 */
export function applyBaselineFix(
  textLayerEl: HTMLElement,
  opts: { textContent?: TextContentWithStyles; manualEm?: number } = {}
): number {
  let fixPx: number | null = null;

  // 1) Try auto-correction using styles.ascent
  const styles = opts.textContent?.styles;
  if (styles && typeof styles === "object") {
    const shifts: number[] = [];
    for (const k in styles) {
      const s = styles[k];
      const ascent = typeof s?.ascent === "number" ? s.ascent : null;
      const fontSize = typeof s?.fontSize === "number" ? s.fontSize : null;
      if (ascent != null && fontSize != null) {
        // Based on a 0.5 line-height center
        const shiftPx = (0.5 - ascent) * fontSize;
        shifts.push(shiftPx);
      }
    }
    if (shifts.length) fixPx = median(shifts);
  }

  // 2) Manual correction using em unit
  if (fixPx == null && typeof opts.manualEm === "number") {
    const first = textLayerEl.querySelector<HTMLElement>("span,div");
    const fs = first
      ? parseFloat(window.getComputedStyle(first).fontSize || "16")
      : 16;
    fixPx = opts.manualEm * fs; // Upward shift
  }

  // 3) Do nothing if no correction value is found
  if (fixPx == null) fixPx = 0;

  // Apply the fix (upward shift needs a negative value)
  const applied = -fixPx;
  textLayerEl.style.setProperty("--baseline-fix", `${applied}px`);
  textLayerEl.setAttribute("data-baseline-fix", "true");
  return applied;
}
