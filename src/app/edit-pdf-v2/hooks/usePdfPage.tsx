
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, RenderTask, TextContent } from 'pdfjs-dist/types/src/display/api';
import type { PageViewport } from "pdfjs-dist/types/src/display/display_utils";
import { hardenTextLayer } from "../lib/harden-text-layer";

export type UsePdfPageOpts = {
  enabled?: boolean;
  maxDpr?: number;
  rotation?: number;
  scale?: number;
  debug?: boolean;
  disableCombineTextItems?: boolean;
};
  
export function usePdfPage(
  page: PDFPageProxy | null,
  options: UsePdfPageOpts = {}
) {
  const {
    enabled = true,
    maxDpr = 2,
    rotation = 0,
    scale = 1,
    disableCombineTextItems = true
  } = options;

  const [status, setStatus] = useState<"idle"|"rendering"|"done"|"error">("idle");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);

  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  
  const viewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale: scale, rotation });
  }, [page, scale, rotation]);

  const verRef = useRef(0);
  const renderTaskRef = useRef<RenderTask | null>(null);

  // === Canvas Rendering ===
  const canvasEl = canvasRef.current;
  const deps = [enabled, page, canvasEl, dpr, viewport?.width, viewport?.height, viewport?.rotation];
  
  useEffect(() => {
    if (!enabled || !page || !canvasEl || !viewport) return;
  
    const ver = ++verRef.current;
  
    // A) 先把尺寸「設成 viewport」，防止 300×150
    const cssW = `${viewport.width}px`;
    const cssH = `${viewport.height}px`;
    const pxW  = Math.max(1, Math.floor(viewport.width  * dpr));
    const pxH  = Math.max(1, Math.floor(viewport.height * dpr));
  
    canvasEl.width = pxW;   // 這兩個屬性不能省
    canvasEl.height = pxH;
    canvasEl.style.width  = cssW;
    canvasEl.style.height = cssH;
  
    const ctx = canvasEl.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  
    // 偵錯
    console.log('[Canvas] sized', { pxW, pxH, cssW, cssH });
  
    // B) 取消舊任務，下一幀再 render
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

// === TextLayer Rendering ===
const textLayerEl = textRef.current;
const depsTL = [enabled, page, textLayerEl, viewport?.width, viewport?.height, viewport?.rotation];

useEffect(() => {
    if (!enabled || !page || !textLayerEl || !viewport) return;
  
    let cancelled = false;
    const ver = ++verRef.current;
  
    // A) 容器寬高與頁同步
    const host = textLayerEl.parentElement as HTMLElement | null;
    if (host) {
      host.style.width  = `${viewport.width}px`;
      host.style.height = `${viewport.height}px`;
    }
  
    (async () => {
      // 等一幀，確保節點已掛上（避免剛好被替換）
      await new Promise(r => requestAnimationFrame(() => r(null)));
      if (cancelled || !document.body.contains(textLayerEl)) return;
  
      // B) 取文字內容（先走舊 API，最穩）
      const textContent = await page.getTextContent({
        includeMarkedContent: false,
        disableCombineTextItems: options.disableCombineTextItems,
      });
      if (cancelled || verRef.current !== ver) return;
  
      // C) 就在「要 render」的這一刻才清空
      textLayerEl.innerHTML = '';
  
      const task = (window as any).pdfjsLib.renderTextLayer({
        container: textLayerEl,
        viewport,
        textDivs: [],
        textContent, // 舊 API：一定有 items，不會再炸
      });
  
      await task.promise;
      if (cancelled || verRef.current !== ver) return;
  
      console.log('[TextLayer] children after render =', textLayerEl.children.length);
    })();
  
    return () => { cancelled = true; };
  }, depsTL);


  return { status, viewport, canvasRef, textRef };
}

/** Page View Component: Provides page dimensions and refs for the hook to use */
export function PdfPageView(props: {
  page: PDFPageProxy | null;
  enabled?: boolean;
  className?: string;
  options?: Omit<UsePdfPageOpts, 'enabled'>;
  children?: React.ReactNode;
}) {
  const { page, enabled = true, className, options, children } = props;
  
  const { status, viewport, canvasRef, textRef } = usePdfPage(page, {
    enabled,
    ...options,
  });

  const w = viewport?.width ? Math.floor(viewport.width) : 0;
  const h = viewport?.height ? Math.floor(viewport.height) : 0;

  return (
    <div
      className={className ?? "page"}
      style={{ 
        width: w, 
        height: h, 
        position: 'relative',
        ['--scale-factor' as any]: viewport?.scale ?? 1,
      }}
      data-status={status}
    >
      <canvas ref={canvasRef} className="canvasLayer" />
      <div ref={textRef} className="textLayer" />
      <div className="annotationLayer">
        {children}
      </div>
    </div>
  );
}
