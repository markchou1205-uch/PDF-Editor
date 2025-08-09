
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

// This function correctly resizes the parent container of the page.
function syncPageFrameSize(pageEl: HTMLElement, viewport: {width:number;height:number;rotation:number}) {
  const r = ((viewport.rotation % 360) + 360) % 360;
  const frameW = (r % 180 === 0) ? viewport.width  : viewport.height;
  const frameH = (r % 180 === 0) ? viewport.height : viewport.width;
  pageEl.style.width  = `${frameW}px`;
  pageEl.style.height = `${frameH}px`;
}

// This function applies a CSS transform to the layer group to handle visual rotation.
function applyOverlayRotation(el: HTMLElement, viewport:{width:number;height:number;rotation:number}) {
  const w = viewport.width, h = viewport.height;
  el.style.transformOrigin = '0 0';
  const r = ((viewport.rotation % 360) + 360) % 360;
  let t = 'none';
  if (r === 90)  t = `rotate(90deg) translate(0, -${h}px)`;
  else if (r === 180) t = `rotate(180deg) translate(-${w}px, -${h}px)`;
  else if (r === 270) t = `rotate(270deg) translate(-${w}px, 0)`;
  el.style.transform = t;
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
  
  // Create two viewports: one with rotation for layout, one without for rendering.
  const rotatedViewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation });
  }, [page, scale, rotation]);

  const unrotatedViewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation: 0 });
  }, [page, scale]);

  const renderTaskRef = useRef<RenderTask | null>(null);
  const deps = [enabled, page, pageRef.current, canvasRef.current, layerGroupRef.current, dpr, rotatedViewport, unrotatedViewport];
  
  useEffect(() => {
    const canvasEl = canvasRef.current;
    const pageEl = pageRef.current;
    const layerGroupEl = layerGroupRef.current;

    if (!enabled || !page || !canvasEl || !pageEl || !layerGroupEl || !rotatedViewport || !unrotatedViewport) return;
  
    const ver = ++verRef.current;
    
    // 1. Set page frame size based on the rotated viewport.
    syncPageFrameSize(pageEl, rotatedViewport);
    
    // 2. Apply CSS rotation to the layer group, using the UNROTATED viewport for transform calculations
    applyOverlayRotation(layerGroupEl, rotatedViewport);

    // 3. Set canvas size based on the unrotated viewport.
    const ctx = canvasEl.getContext('2d')!;
    const pxW = Math.max(1, Math.floor(unrotatedViewport.width  * dpr));
    const pxH = Math.max(1, Math.floor(unrotatedViewport.height * dpr));
    canvasEl.width  = pxW;
    canvasEl.height = pxH;
    canvasEl.style.width  = `${unrotatedViewport.width}px`;
    canvasEl.style.height = `${unrotatedViewport.height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;
  
    const raf = requestAnimationFrame(() => {
      setStatus("rendering");
      // Render using the unrotated viewport
      const task = page.render({ canvasContext: ctx, viewport: unrotatedViewport });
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

  const depsTL = [enabled, page, textRef.current, unrotatedViewport, rotatedViewport];

  useEffect(() => {
    const textLayerEl = textRef.current;
    if (!enabled || !page || !textLayerEl || !unrotatedViewport || !rotatedViewport) return;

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
        textLayerEl.style.setProperty('--scale-factor', String(unrotatedViewport.scale));
        
        // Render using the unrotated viewport
        const task = (window as any).pdfjsLib.renderTextLayer({
            container: textLayerEl,
            viewport: unrotatedViewport,
            textDivs: [],
            textContent,
        });

        await task.promise;
        if (cancelled || verRef.current !== ver) return;
    })();

    return () => { cancelled = true; };
  }, depsTL);


  return { status, viewport: rotatedViewport, canvasRef, textRef, layerGroupRef };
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
