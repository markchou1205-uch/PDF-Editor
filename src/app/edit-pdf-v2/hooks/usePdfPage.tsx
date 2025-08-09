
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
    baselineEm = 0.5,
    disableCombineTextItems = false,
  } = opts;

  const [status, setStatus] = useState<"idle"|"rendering"|"done"|"error">("idle");
  const [baselinePx, setBaselinePx] = useState(0);

  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  
  const deps = [
    enabled, page, canvasEl, textLayerEl, dpr,
    viewport?.width, viewport?.height, viewport?.rotation
  ];

  const verRef = useRef(0);
  const renderTaskRef = useRef<any>(null);
  
  // === Canvas 渲染 ===
  useEffect(() => {
    if (!enabled || !page || !viewport || !canvasEl) return;
  
    const ver = ++verRef.current;
    // 先取消舊任務
    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;
  
    // **先更新尺寸**（寬高換位時尤為重要）
    const ctx = canvasEl.getContext('2d')!;
    canvasEl.width  = Math.floor(viewport.width * dpr);
    canvasEl.height = Math.floor(viewport.height * dpr);
    canvasEl.style.width  = `${viewport.width}px`;
    canvasEl.style.height = `${viewport.height}px`;
    ctx.setTransform(dpr,0,0,dpr,0,0);
  
    // 下一幀啟動新渲染
    const raf = requestAnimationFrame(() => {
      const task = page.render({ canvasContext: ctx, viewport /* ← 同一個 vp */ });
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
  
    // **確保容器尺寸也更新**（避免被裁切/錯位）
    const host = textLayerEl.parentElement as HTMLElement | null;
    if (host) {
      host.style.width  = `${viewport.width}px`;
      host.style.height = `${viewport.height}px`;
      host.style.setProperty('--scale-factor', String(viewport.scale));
    }
  
    (async () => {
      try {
        setStatus("rendering");
        // textContent 可以快取；與 rotation 無關
        const cached = textContentCache.get(page) ??
          page.getTextContent({ includeMarkedContent: true, disableCombineTextItems });
        textContentCache.set(page, cached);
        const textContent = await cached;
        if (cancelled || verRef.current !== ver) return;
    
        // **在即將渲染的這一刻才清空**
        textLayerEl.innerHTML = '';
    
        // 使用「同一個」 viewport
        const task = (window as any).pdfjsLib.renderTextLayer({
          textContent, container: textLayerEl, viewport, textDivs: [],
        });
    
        await task.promise;
        if (cancelled || verRef.current !== ver) return;

        hardenTextLayer(textLayerEl);
        // debugTextLayer(textLayerEl);
    
        // 基線微調（可留可去）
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
      style={{ width: w, height: h }}
      data-status={status}
    >
      <canvas ref={canvasRef} className="canvasLayer" />
      <div ref={textRef} className="textLayer" />
      <div className="annotationLayer">{children}</div>
    </div>
  );
}
