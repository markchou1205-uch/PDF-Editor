
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, PageViewport, RenderTask } from 'pdfjs-dist/types/src/display/api';
import type { TextContentWithStyles } from "../types";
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

  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  const verRef = useRef(0);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const deps = [
    enabled,
    page,
    dpr,
    viewport?.width,
    viewport?.height,
    viewport?.rotation,
  ];

  // Canvas render
  useEffect(() => {
    if (!enabled || !page || !viewport || !canvasEl) return;
    const ver = ++verRef.current;
  
    // 先取消舊任務
    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;
  
    // 先設定新 viewport 尺寸，避免 layout 閃白
    const ctx = canvasEl.getContext('2d')!;
    canvasEl.width  = Math.floor(viewport.width * dpr);
    canvasEl.height = Math.floor(viewport.height * dpr);
    canvasEl.style.width  = `${viewport.width}px`;
    canvasEl.style.height = `${viewport.height}px`;
    ctx.setTransform(dpr,0,0,dpr,0,0);
  
    const raf = requestAnimationFrame(() => {
      // 啟動新渲染
      const task = page.render({ canvasContext: ctx, viewport });
      renderTaskRef.current = task;
      task.promise.finally(() => {
        if (verRef.current === ver) renderTaskRef.current = null;
      }).catch((error) => {
          if (error?.name !== 'RenderingCancelledException') {
            console.error("Canvas rendering error:", error);
          }
      });
    });
  
    return () => { cancelAnimationFrame(raf); renderTaskRef.current?.cancel(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, canvasEl]);

  // TextLayer render
  useEffect(() => {
    if (!enabled || !page || !viewport || !textLayerEl) return;
    const ver = ++verRef.current;
    let cancelled = false;

    (async () => {
      try {
        setStatus("rendering");
        const cached =
        textContentCache.get(page!) ??
        page!.getTextContent({ includeMarkedContent: true, disableCombineTextItems });
        textContentCache.set(page!, cached);
        const textContent = await cached;
        if (cancelled || verRef.current !== ver) return;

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
        if (cancelled || verRef.current !== ver) return;
        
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
    })();

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, textLayerEl]);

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
