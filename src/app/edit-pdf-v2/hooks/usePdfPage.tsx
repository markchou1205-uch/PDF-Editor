
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, PageViewport, RenderTask } from 'pdfjs-dist/types/src/display/api';
import type { TextContentWithStyles } from "../types";
import { hardenTextLayer } from "../lib/harden-text-layer";

const textContentCache = new WeakMap<PDFPageProxy, Promise<TextContentWithStyles>>();

function median(a: number[]) {
  const b = a.slice().sort((x, y) => x - y);
  const m = Math.floor(b.length / 2);
  return b.length ? (b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2) : 0;
}

function applyBaselineFix(el: HTMLElement, opts: { textContent: TextContentWithStyles; manualEm: number }) {
  let fixPx: number | null = null;
  const { textContent, manualEm } = opts;
  const styles = textContent?.styles;
  if (styles && typeof styles === "object") {
    const shifts: number[] = [];
    for (const k in styles) {
      const s = styles[k];
      const ascent = typeof s?.ascent === "number" ? s.ascent : null;
      const fs = typeof s?.fontSize === "number" ? s.fontSize : null;
      if (ascent != null && fs != null) shifts.push((0.5 - ascent) * fs);
    }
    if (shifts.length) fixPx = median(shifts);
  }
  if (fixPx == null) {
    const first = el.querySelector<HTMLElement>("span,div");
    const fs = first ? parseFloat(getComputedStyle(first).fontSize || "16") : 16;
    fixPx = manualEm * fs;
  }
  const applied = -fixPx!;
  el.style.setProperty("--baseline-fix", `${applied}px`);
  el.setAttribute("data-baseline-fix", "true");
  return applied;
}

function debugTextLayer(root: HTMLElement) {
  if (!root) return;
  const divs = root.querySelectorAll('div[style*="transform"]');
  if (root.children.length > 0 && divs.length === 0) {
    console.error('[TL CHECK] No text divs with transform were found, which means renderTextLayer is still not receiving the correct source.');
  }
}


export type UsePdfPageOpts = {
  enabled?: boolean;
  maxDpr?: number;
  textColor?: string;
  baselineEm?: number;
  disableCombineTextItems?: boolean;
  debug?: boolean;
};

export function usePdfPage(
  page: PDFPageProxy | null,
  viewport: PageViewport | null,
  canvasEl: HTMLCanvasElement | null,
  textLayerEl: HTMLDivElement | null,
  options: UsePdfPageOpts = {}
) {
  const {
    enabled = true,
    maxDpr = 2,
    debug = false,
  } = options;

  const [status, setStatus] = useState<"idle"|"rendering"|"done"|"error">("idle");
  const [baselinePx, setBaselinePx] = useState(0);

  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);

  const verRef = useRef(0);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const deps = [enabled, page, canvasEl, textLayerEl, dpr, viewport?.width, viewport?.height, viewport?.rotation, viewport?.scale];

  // === Canvas 渲染 ===
  useEffect(() => {
    if (!enabled || !page || !viewport || !canvasEl) return;
    const ver = ++verRef.current;

    const ctx = canvasEl.getContext('2d')!;
    canvasEl.width = Math.floor(viewport.width * dpr);
    canvasEl.height = Math.floor(viewport.height * dpr);
    canvasEl.style.width = `${viewport.width}px`;
    canvasEl.style.height = `${viewport.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;

    const raf = requestAnimationFrame(() => {
        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        task.promise.finally(() => {
            if (verRef.current === ver) renderTaskRef.current = null;
        }).catch(() => {});
    });
    return () => { cancelAnimationFrame(raf); renderTaskRef.current?.cancel(); };
}, deps);

// === TextLayer 渲染 ===
useEffect(() => {
    if (!enabled || !page || !viewport || !textLayerEl) return;
    const ver = ++verRef.current;
    let cancelled = false;

    const host = textLayerEl.parentElement as HTMLElement | null;
    if (host) {
        host.style.width  = `${viewport.width}px`;
        host.style.height = `${viewport.height}px`;
        host.style.setProperty('--scale-factor', String(viewport.scale));
    }

    (async () => {
        try {
            if (cancelled) return;

            let textContentPromise = textContentCache.get(page);
            if (!textContentPromise) {
                textContentPromise = page.getTextContent({
                    includeMarkedContent: true,
                }) as Promise<TextContentWithStyles>;
                textContentCache.set(page, textContentPromise);
            }
            
            const textContent = await textContentPromise;

            if (cancelled || verRef.current !== ver || !textContent) return;

            textLayerEl.innerHTML = '';
            
            const task = (window as any).pdfjsLib.renderTextLayer({
                textContentSource: textContent,
                container: textLayerEl,
                viewport,
            });
            
            if(task.promise) {
              await task.promise;
            }

            if (cancelled || verRef.current !== ver) return;

            // No longer calling hardenTextLayer

            if (textContent) {
                const applied = applyBaselineFix(textLayerEl, { textContent, manualEm: options.baselineEm ?? 0.5 });
                setBaselinePx(applied);
            }

            if (debug) {
              debugTextLayer(textLayerEl);
            }

            setStatus("done");

        } catch (e: any) {
            if (e?.name !== 'RenderingCancelledException') {
                console.error("TextLayer rendering error:", e);
                setStatus("error");
            }
        }
    })();
    return () => { cancelled = true; };
}, deps);


  return { status, baselinePx, dpr };
}

/** 頁面視圖：給頁面寬高、ref 交給 hook 使用 */
export function PdfPageView(props: {
  page: PDFPageProxy | null;
  viewport: PageViewport | null;
  enabled?: boolean;
  className?: string;
  options?: UsePdfPageOpts;
  children?: React.ReactNode;
}) {
  const { page, viewport, enabled = true, className, options, children } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);

  const { status } = usePdfPage(page, viewport, canvasRef.current, textRef.current, {
    enabled,
    ...options,
  });

  const w = viewport?.width ?? 0;
  const h = viewport?.height ?? 0;

  return (
    <div
      className={className ?? "page"}
      style={{ width: w, height: h, position: 'relative' }}
      data-status={status}
    >
      <canvas ref={canvasRef} className="canvasLayer" />
      <div ref={textRef} className="textLayer" />
      <div className="annotationLayer">{children}</div>
    </div>
  );
}
