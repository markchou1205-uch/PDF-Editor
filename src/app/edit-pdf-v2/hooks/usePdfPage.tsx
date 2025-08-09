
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
    return page.getViewport({ scale: scale * dpr, rotation });
  }, [page, scale, rotation, dpr]);

  const verRef = useRef(0);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const deps = [enabled, page, viewport];

  // === Canvas Rendering ===
  useEffect(() => {
    const canvasEl = canvasRef.current;
    if (!enabled || !page || !viewport || !canvasEl) return;
    const ver = ++verRef.current;

    const ctx = canvasEl.getContext('2d')!;
    canvasEl.width = Math.floor(viewport.width);
    canvasEl.height = Math.floor(viewport.height);
    canvasEl.style.width = `${Math.floor(viewport.width / dpr)}px`;
    canvasEl.style.height = `${Math.floor(viewport.height / dpr)}px`;

    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;
    
    ;(window as any).__vp_canvas = viewport;
    const raf = requestAnimationFrame(() => {
        const renderContext = {
          canvasContext: ctx,
          viewport,
        };
        const task = page.render(renderContext);
        renderTaskRef.current = task;
        task.promise.finally(() => {
            if (verRef.current === ver) renderTaskRef.current = null;
        }).catch(() => {});
    });
    return () => { cancelAnimationFrame(raf); renderTaskRef.current?.cancel(); };
}, deps);

// === TextLayer Rendering ===
useEffect(() => {
    const textLayerEl = textRef.current;
    if (!enabled || !page || !viewport || !textLayerEl) return;
    const ver = ++verRef.current;
    let cancelled = false;

    (async () => {
        try {
            // 來源：支援 stream 用 stream，否則用 text
            let src: any;
            if (typeof page.streamTextContent === 'function') {
              src = {
                textContentSource: {
                  stream: page.streamTextContent({
                    includeMarkedContent: false, 
                            // 先關掉標記，專心產生文字 div
                    disableCombineTextItems: options.disableCombineTextItems,
                  }),
                },
              };
            } else {
              const tc = await page.getTextContent({
                includeMarkedContent: false,
                disableCombineTextItems: options.disableCombineTextItems,
              });
              src = { textContent: tc };
            }

            // 先把容器尺寸設好（避免 0×0）
            const host = textLayerEl.parentElement as HTMLElement | null;
            if (host) {
              host.style.width  = `${viewport.width / dpr}px`;
              host.style.height = `${viewport.height / dpr}px`;
            }

            // 在「要渲染」的這一刻才清空
            textLayerEl.innerHTML = '';

            const task = (window as any).pdfjsLib.renderTextLayer({
              container: textLayerEl,
              viewport,              // 與 Canvas 同一個引用（你們已經 OK）
              textDivs: [],
              ...src,
            });

            await task.promise;

            // 驗證：應該 > 0
            console.log('[POST] textLayer children =', textLayerEl.children.length);
            if (textLayerEl.children.length === 0) {
              console.error('[POST] renderTextLayer 完成但沒有節點 ➜ 請執行第 2、3 步偵錯');
            }

        } catch (e: any) {
            if (e?.name !== 'RenderingCancelledException' && e?.name !== 'AbortException') {
                console.error("TextLayer rendering error:", e);
                setStatus("error");
            }
        }
    })();
    return () => { cancelled = true; };
}, deps);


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

  const w = viewport?.width ?? 0;
  const h = viewport?.height ?? 0;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  return (
    <div
      className={className ?? "page"}
      style={{ 
        width: w / dpr, 
        height: h / dpr, 
        position: 'relative',
        ['--scale-factor' as any]: viewport?.scale ?? 1,
      }}
      data-status={status}
    >
      <canvas ref={canvasRef} className="canvasLayer" />
      <div ref={textRef} className="textLayer" />
      {children}
    </div>
  );
}
