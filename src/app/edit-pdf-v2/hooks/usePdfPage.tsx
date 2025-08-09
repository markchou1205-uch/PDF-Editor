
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

function applyOverlayRotation(el: HTMLElement, w: number, h: number, r: number) {
  el.style.transformOrigin = '0 0';
  if (r === 0)      el.style.transform = 'none';
  else if (r === 90)  el.style.transform = `rotate(90deg) translate(0, -${h}px)`;
  else if (r === 180) el.style.transform = `rotate(180deg) translate(-${w}px, -${h}px)`;
  else if (r === 270) el.style.transform = `rotate(270deg) translate(-${w}px, 0)`;
}

export function usePdfPage(
  page: PDFPageProxy | null,
  pageRef: React.RefObject<HTMLDivElement>,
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
  const layerGroupRef = useRef<HTMLDivElement | null>(null);
  const verRef = useRef(0);
  
  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  
  const baseVp = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation: 0 });
  }, [page, scale]);

  const renderTaskRef = useRef<RenderTask | null>(null);
  
  useEffect(() => {
    const canvasEl = canvasRef.current;
    const pageEl = pageRef.current;
    const layerGroupEl = layerGroupRef.current;

    if (!enabled || !page || !canvasEl || !pageEl || !layerGroupEl || !baseVp) return;
  
    const ver = ++verRef.current;
    
    const r = ((rotation % 360) + 360) % 360;

    // 1. Set page frame size
    const frameW = (r % 180 === 0) ? baseVp.width  : baseVp.height;
    const frameH = (r % 180 === 0) ? baseVp.height : baseVp.width;
    pageEl.style.width  = `${frameW}px`;
    pageEl.style.height = `${frameH}px`;
    pageEl.style.position = 'relative';
    pageEl.style.overflow = 'visible';
    
    // 2. Set canvas size
    const ctx = canvasEl.getContext('2d')!;
    const pxW = Math.max(1, Math.floor(baseVp.width  * dpr));
    const pxH = Math.max(1, Math.floor(baseVp.height * dpr));
    canvasEl.width  = pxW;
    canvasEl.height = pxH;
    canvasEl.style.width  = `${baseVp.width}px`;
    canvasEl.style.height = `${baseVp.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 3. Apply rotation to layer group
    applyOverlayRotation(layerGroupEl, baseVp.width, baseVp.height, r);

    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;
  
    const raf = requestAnimationFrame(() => {
      setStatus("rendering");
      // Render using the unrotated viewport
      const task = page.render({ canvasContext: ctx, viewport: baseVp });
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
  }, [enabled, page, pageRef, canvasRef, layerGroupRef, dpr, baseVp, rotation]);

  
  useEffect(() => {
    const textLayerEl = textRef.current;
    if (!enabled || !page || !textLayerEl || !baseVp) return;

    let cancelled = false;
    const ver = ++verRef.current;

    (async () => {
        await new Promise(r => requestAnimationFrame(() => r(null)));
        if (cancelled || !document.body.contains(textLayerEl)) return;

        const textContent = await page.getTextContent({
            includeMarkedContent: false,
            disableCombineTextItems: options.disableCombineTextItems,
        });
        if (cancelled || verRef.current !== ver) return;

        textLayerEl.innerHTML = '';
        textLayerEl.style.setProperty('--scale-factor', String(baseVp.scale));
        
        // Render using the unrotated viewport
        const task = (window as any).pdfjsLib.renderTextLayer({
            container: textLayerEl,
            viewport: baseVp,
            textDivs: [],
            textContent,
        });

        await task.promise;
        if (cancelled || verRef.current !== ver) return;
    })();

    return () => { cancelled = true; };
  }, [enabled, page, textRef, baseVp, disableCombineTextItems]);


  return { status, canvasRef, textRef, layerGroupRef };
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
  const pageRef = useRef<HTMLDivElement | null>(null);
  
  const { status, canvasRef, textRef, layerGroupRef } = usePdfPage(page, pageRef, {
    enabled,
    ...options,
  });

  return (
    <div
      ref={pageRef}
      className={cn("page", className)}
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
