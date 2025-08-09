
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, PageViewport, RenderTask, TextContent } from 'pdfjs-dist/types/src/display/api';
import { TextContentWithStyles } from "../types";
import { hardenTextLayer, debugTextLayer } from '../lib/debug-utils';


const textContentCache = new WeakMap<PDFPageProxy, Promise<TextContentWithStyles>>();

function median(a: number[]) {
  const b = a.slice().sort((x, y) => x - y);
  const m = Math.floor(b.length / 2);
  return b.length ? (b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2) : 0;
}

function applyBaselineFix(el: HTMLElement, textContent: TextContentWithStyles, manualEm = 0.5) {
  let fixPx: number | null = null;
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

export type UsePdfPageOpts = {
  /** 可視範圍內才渲染（虛擬滾動） */
  enabled?: boolean;
  /** DPR 上限（避免超高像素拖慢） */
  maxDpr?: number;
  /** TextLayer 顏色（除錯用） */
  textColor?: string;
  /** 自動失敗時的 baseline 手動位移（em） */
  baselineEm?: number;
  /** 是否拆分 text items（空白較忠實，DOM 較多） */
  disableCombineTextItems?: boolean;
};

export function usePdfPage(
  page: PDFPageProxy | null,
  viewport: PageViewport | null,
  canvasEl: HTMLCanvasElement | null,
  textLayerEl: HTMLDivElement | null,
  opts: UsePdfPageOpts = {}
) {
  const {
    enabled = true,
    maxDpr = 2,
    textColor = "red",
    baselineEm = 0.5,
    disableCombineTextItems = false,
  } = opts;

  const [status, setStatus] = useState<"idle"|"rendering"|"done"|"error">("idle");
  const [baselinePx, setBaselinePx] = useState(0);

  const dpr = useMemo(() => Math.min(window.devicePixelRatio || 1, maxDpr), [maxDpr]);

  const renderTaskRef = useRef<RenderTask | null>(null);
  const canvasDeps = [enabled, page, canvasEl, dpr, viewport?.width, viewport?.height, viewport?.rotation];
  const textLayerDeps = [...canvasDeps, textLayerEl, textColor, baselineEm, disableCombineTextItems];


  // Canvas render
  useEffect(() => {
    if (!enabled || !page || !viewport || !canvasEl) return;
    
    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;

    const ctx = canvasEl.getContext("2d")!;
    canvasEl.width  = Math.floor(viewport.width * dpr);
    canvasEl.height = Math.floor(viewport.height * dpr);
    canvasEl.style.width  = `${viewport.width}px`;
    canvasEl.style.height = `${viewport.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rafId = requestAnimationFrame(() => {
      // @ts-ignore
      const task: RenderTask = page.render({ canvasContext: ctx, viewport });
      renderTaskRef.current = task;
      task.promise.then(() => {
            if(renderTaskRef.current === task) renderTaskRef.current = null;
        }).catch((err) => {
            if (err?.name !== 'RenderingCancelledException') {
                 console.error("Canvas rendering error:", err);
            }
            if(renderTaskRef.current === task) renderTaskRef.current = null;
        });
    });

    return () => {
      cancelAnimationFrame(rafId);
      renderTaskRef.current?.cancel();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, canvasDeps);

  // TextLayer render
  useEffect(() => {
    if (!enabled || !page || !viewport || !textLayerEl) return;
    let cancelled = false;

    async function run() {
      try {
        setStatus("rendering");
        const cached =
          textContentCache.get(page!) ??
          page!.getTextContent({ includeMarkedContent: true, disableCombineTextItems });
        textContentCache.set(page!, cached);
        const textContent = await cached;
        if (cancelled) return;

        textLayerEl.innerHTML = "";
        textLayerEl.style.setProperty("--scale-factor", String(viewport.scale));
        // @ts-ignore
        const task = (window as any).pdfjsLib.renderTextLayer({
          textContentSource: textContent,
          container: textLayerEl,
          viewport,
          textDivs: [],
        });
        await task.promise;
        if (cancelled) return;
        
        hardenTextLayer(textLayerEl);
        debugTextLayer(textLayerEl);
        const applied = applyBaselineFix(textLayerEl, textContent, baselineEm);
        setBaselinePx(applied);
        setStatus("done");
      } catch (e:any) {
        if (e?.name !== 'RenderingCancelledException') {
            console.error("TextLayer rendering error:", e);
            setStatus("error");
        }
      }
    }

    const rafId = requestAnimationFrame(run);
    return () => { 
        cancelled = true; 
        cancelAnimationFrame(rafId); 
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, textLayerDeps);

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
      style={{ width: w, height: h }}
      data-status={status}
    >
      <canvas ref={canvasRef} className="canvasLayer" />
      <div ref={textRef} className="textLayer" />
      <div className="annotationLayer">{children}</div>
    </div>
  );
}
