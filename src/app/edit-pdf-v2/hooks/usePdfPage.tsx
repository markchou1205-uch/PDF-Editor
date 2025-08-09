
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';
import { cn } from "@/lib/utils";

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
  const pageRef = useRef<HTMLDivElement | null>(null);
  const layerGroupRef = useRef<HTMLDivElement | null>(null);
  const verRef = useRef(0);
  
  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  
  const viewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation });
  }, [page, scale, rotation]);

  const renderTaskRef = useRef<RenderTask | null>(null);
  const deps = [enabled, page, pageRef.current, canvasRef.current, layerGroupRef.current, dpr, viewport?.width, viewport?.height, viewport?.rotation];
  
  useEffect(() => {
    const canvasEl = canvasRef.current;
    const pageEl = pageRef.current;
    const layerGroupEl = layerGroupRef.current;

    if (!enabled || !page || !canvasEl || !viewport || !pageEl || !layerGroupEl) return;
  
    const ver = ++verRef.current;
    
    // Set page frame size
    pageEl.style.width  = `${viewport.width}px`;
    pageEl.style.height = `${viewport.height}px`;

    // Ensure no CSS transform on the layer group
    layerGroupEl.style.transform = 'none';

    // Set canvas size
    const ctx = canvasEl.getContext('2d')!;
    const pxW = Math.max(1, Math.floor(viewport.width  * dpr));
    const pxH = Math.max(1, Math.floor(viewport.height * dpr));
    canvasEl.width  = pxW;
    canvasEl.height = pxH;
    canvasEl.style.width  = `${viewport.width}px`;
    canvasEl.style.height = `${viewport.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;
  
    const raf = requestAnimationFrame(() => {
      setStatus("rendering");
      const task = page.render({ canvasContext: ctx, viewport: viewport });
      renderTaskRef.current = task;
      task.promise.then(() => {
          if (verRef.current === ver) setStatus("done");
      }).catch((err) => {
          if (err?.name === 'RenderingCancelledException') return;
          if (verRef.current === ver) setStatus("error");
      }).finally(() => {
        if (verRef.current === ver) renderTaskRef.current = null;
      });
    });
  
    return () => { cancelAnimationFrame(raf); renderTaskRef.current?.cancel(); };
  }, deps);

  const depsTL = [enabled, page, textRef.current, viewport?.width, viewport?.height, viewport?.rotation, options.disableCombineTextItems];

  useEffect(() => {
    const textLayerEl = textRef.current;
    if (!enabled || !page || !textLayerEl || !viewport) return;

    let cancelled = false;
    const ver = ++verRef.current;
    
    // Ensure no CSS transform
    textLayerEl.style.transform = 'none';

    (async () => {
        await new Promise(r => requestAnimationFrame(() => r(null)));
        if (cancelled || !document.body.contains(textLayerEl)) return;

        const textContent = await page.getTextContent({
            includeMarkedContent: false,
            disableCombineTextItems: options.disableCombineTextItems,
        });
        if (cancelled || verRef.current !== ver) return;

        textLayerEl.innerHTML = '';
        textLayerEl.style.setProperty('--scale-factor', String(viewport.scale));

        const task = (window as any).pdfjsLib.renderTextLayer({
            container: textLayerEl,
            viewport: viewport,
            textDivs: [],
            textContent,
        });

        await task.promise;
        if (cancelled || verRef.current !== ver) return;
    })();

    return () => { cancelled = true; };
  }, depsTL);


  return { status, viewport: viewport, pageRef, canvasRef, textRef, layerGroupRef };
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
  
  const { status, pageRef, canvasRef, textRef, layerGroupRef } = usePdfPage(page, {
    enabled,
    ...options,
  });

  return (
    <div
      ref={pageRef}
      className={cn("page bg-white shadow-lg", className)}
      data-status={status}
    >
      <div 
        ref={layerGroupRef}
        className="layer-group"
      >
        <canvas ref={canvasRef} className="canvasLayer" />
        <div ref={textRef} className="textLayer" />
        <div className="annotationLayer">
          {children}
        </div>
      </div>
    </div>
  );
}
