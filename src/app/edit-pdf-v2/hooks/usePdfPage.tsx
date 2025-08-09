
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
    
    console.log('viewport', viewport && { w: viewport.width, h: viewport.height, rot: viewport.rotation });
    console.log('sameRef', (window as any).__vp_canvas === viewport && (window as any).__vp_text === viewport);
    console.log('attached', document.body.contains(textLayerEl));

    const ver = ++verRef.current;

    const renderText = async () => {
        try {
            let src: any;
            if (typeof page.streamTextContent === 'function') {
              src = {
                textContentSource: {
                  stream: page.streamTextContent({
                    includeMarkedContent: false,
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

            const host = textLayerEl.parentElement as HTMLElement | null;
            if (host) {
              host.style.width  = `${Math.floor(viewport.width / dpr)}px`;
              host.style.height = `${Math.floor(viewport.height / dpr)}px`;
            }
            
            ;(window as any).__vp_text = viewport;
            
            textLayerEl.innerHTML = '';

            const task = (window as any).pdfjsLib.renderTextLayer({
              container: textLayerEl,
              viewport,
              ...src,
            });

            await task.promise;
            
            console.log('[POST] textLayer children =', textLayerEl.children.length);
            if (textLayerEl.children.length === 0) {
              console.error('[POST] renderTextLayer 完成但沒有節點 ➜ 請執行第 2、3 步偵錯');
            } else {
              hardenTextLayer(textLayerEl);
            }

        } catch (e: any) {
            if (e?.name !== 'RenderingCancelledException' && e?.name !== 'AbortException') {
                console.error("TextLayer rendering error:", e);
                setStatus("error");
            }
        }
    };

    renderText();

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
