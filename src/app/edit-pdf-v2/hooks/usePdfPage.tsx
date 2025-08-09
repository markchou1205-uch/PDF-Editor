
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';

const textContentCache = new WeakMap<PDFPageProxy, Promise<any>>();

export type UsePdfPageOpts = {
  enabled?: boolean;
  maxDpr?: number;
  rotation?: number;
  scale?: number;
  debug?: boolean;
  disableCombineTextItems?: boolean;
};

function hardenTextLayerTransform(root: HTMLElement){
    root.querySelectorAll<HTMLElement>('div[style*="transform"]').forEach(n=>{
      const cs = getComputedStyle(n);
      if (cs.transform && cs.transform !== 'none') n.style.setProperty('transform', cs.transform, 'important');
      n.style.setProperty('position','absolute','important');
      n.style.setProperty('transform-origin','0 0','important');
      n.style.setProperty('white-space','pre','important');
    });
  }
  
  function debugTextLayer(root: HTMLElement) {
    const divs = root.querySelectorAll('div[style*="transform"]');
    if (root.children.length > 0 && divs.length === 0) {
      console.error('[TL CHECK] No text divs with transform were found, which means renderTextLayer is still not receiving the correct source.');
    }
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
    const outputScale = dpr;
    canvasEl.width = Math.floor(viewport.width * outputScale);
    canvasEl.height = Math.floor(viewport.height * outputScale);
    canvasEl.style.width = `${viewport.width}px`;
    canvasEl.style.height = `${viewport.height}px`;

    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;

    const raf = requestAnimationFrame(() => {
        const renderContext = {
          canvasContext: ctx,
          viewport: page.getViewport({ scale: outputScale, rotation }),
          transform: [outputScale, 0, 0, outputScale, 0, 0],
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
            if (cancelled) return;

            let tcPromise = textContentCache.get(page);
            if (!tcPromise) {
              tcPromise = page.getTextContent({ disableCombineTextItems: true });
              textContentCache.set(page, tcPromise);
            }
            
            const textContent = await tcPromise;

            if (cancelled) return;

            textLayerEl.innerHTML = '';
            
            const task = (window as any).pdfjsLib.renderTextLayer({
                container: textLayerEl,
                viewport,
                textContent,
            });
            
            await task.promise;
            
            if (cancelled || verRef.current !== ver) return;
            
            hardenTextLayerTransform(textLayerEl);
            debugTextLayer(textLayerEl);
            
            setStatus("done");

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
