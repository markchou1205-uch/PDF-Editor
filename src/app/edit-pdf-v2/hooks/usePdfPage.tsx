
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
    
    (window as any).__vp_canvas = viewport;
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
}, [enabled, page, viewport, dpr]);

// === TextLayer Rendering ===
useEffect(() => {
    const textLayerEl = textRef.current;
    if (!enabled || !page || !viewport || !textLayerEl) return;
    let cancelled = false;

    const renderText = async () => {
        try {
            const host = textLayerEl.parentElement as HTMLElement | null;
            if (host) {
                host.style.width  = `${Math.floor(viewport.width / dpr)}px`;
                host.style.height = `${Math.floor(viewport.height / dpr)}px`;
            }
            
            (window as any).__vp_text = viewport;

            let args: any = {
                container: textLayerEl,
                viewport,
            };

            if (typeof page.streamTextContent === 'function') {
                args.textContentSource = page.streamTextContent({
                    includeMarkedContent: false,
                    disableCombineTextItems: options.disableCombineTextItems,
                });
            } else {
                const textContent = await page.getTextContent({
                    includeMarkedContent: false,
                    disableCombineTextItems: options.disableCombineTextItems,
                });
                args.textContent = textContent;
            }

            if (cancelled) return;
            textLayerEl.innerHTML = '';
            
            const task = (window as any).pdfjsLib.renderTextLayer(args);
            await task.promise;
            
            if (cancelled) return;
            hardenTextLayer(textLayerEl);
        } catch (e) {
            if (e instanceof Error && e.name !== 'RenderingCancelledException') {
                console.error('[TextLayer] render failed:', e);
            }
        }
    };

    renderText();

    return () => { cancelled = true; };
}, [enabled, page, viewport, options.disableCombineTextItems, dpr]);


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

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const w = viewport?.width ? Math.floor(viewport.width / dpr) : 0;
  const h = viewport?.height ? Math.floor(viewport.height / dpr) : 0;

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
