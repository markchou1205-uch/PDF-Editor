
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, PageViewport, RenderTask } from 'pdfjs-dist/types/src/display/api';
import type { TextContentWithStyles } from "../types";

const textContentCache = new WeakMap<PDFPageProxy, Promise<TextContentWithStyles>>();

export type UsePdfPageOpts = {
  enabled?: boolean;
  maxDpr?: number;
  rotation?: number;
  scale?: number;
  debug?: boolean;
};

// 渲染完成後加一道（防被覆蓋）：
function hardenTextLayerTransform(root: HTMLElement){
  root.querySelectorAll<HTMLElement>('div[style*="transform"]').forEach(n=>{
    const cs = getComputedStyle(n);
    if (cs.transform && cs.transform !== 'none') n.style.setProperty('transform', cs.transform, 'important');
    n.style.setProperty('position','absolute','important');
    n.style.setProperty('transform-origin','0 0','important');
    n.style.setProperty('white-space','pre','important');
  });
}

export function usePdfPage(
  page: PDFPageProxy | null,
  options: UsePdfPageOpts = {}
) {
  const {
    enabled = true,
    maxDpr = 2,
    rotation = 0,
    scale = 1,
    debug = false,
  } = options;

  const [status, setStatus] = useState<"idle"|"rendering"|"done"|"error">("idle");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);

  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  
  const viewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation });
  }, [page, scale, rotation]);

  const verRef = useRef(0);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const deps = [enabled, page, dpr, viewport?.width, viewport?.height, viewport?.rotation, viewport?.scale];

  // === Canvas Rendering ===
  useEffect(() => {
    const canvasEl = canvasRef.current;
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

// === TextLayer Rendering ===
useEffect(() => {
    const textLayerEl = textRef.current;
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
                    disableCombineTextItems: true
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
              if (cancelled || verRef.current !== ver) return;
              hardenTextLayerTransform(textLayerEl);
            }

            if (cancelled || verRef.current !== ver) return;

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
