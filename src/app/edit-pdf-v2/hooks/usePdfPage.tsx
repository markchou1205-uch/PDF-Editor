
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';
import { cn } from "@/lib/utils";


function syncPageFrameSize(pageEl: HTMLElement, viewport: {width:number;height:number;rotation:number}) {
  const r = ((viewport.rotation % 360) + 360) % 360;
  const frameW = (r % 180 === 0) ? viewport.width  : viewport.height;
  const frameH = (r % 180 === 0) ? viewport.height : viewport.width;
  pageEl.style.width  = `${frameW}px`;
  pageEl.style.height = `${frameH}px`;
  pageEl.style.position = 'relative';
  pageEl.style.overflow = 'visible';
}

function applyOverlayRotation(el: HTMLElement, viewport: {width:number;height:number;rotation:number}) {
  const w = viewport.width, h = viewport.height;
  el.style.transformOrigin = '0 0';

  const r = ((viewport.rotation % 360) + 360) % 360;
  let t = 'none';
  if (r === 90)  t = `rotate(90deg) translate(0, -${w}px)`;
  if (r === 180) t = `rotate(180deg) translate(-${w}px, -${h}px)`;
  if (r === 270) t = `rotate(270deg) translate(-${h}px, 0)`;
  el.style.transform = t;
}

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
  
  // This viewport has the rotation and is used for sizing the frame and applying CSS transform
  const rotatedViewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation });
  }, [page, scale, rotation]);
  
  // This viewport is always unrotated and is used for the actual rendering of canvas and text
  const unrotatedViewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation: 0 });
  }, [page, scale]);

  const renderTaskRef = useRef<RenderTask | null>(null);
  const deps = [enabled, page, pageRef.current, layerGroupRef.current, canvasRef.current, dpr, rotatedViewport, unrotatedViewport];
  
  useEffect(() => {
    const canvasEl = canvasRef.current;
    const pageEl = pageRef.current;
    const layerGroupEl = layerGroupRef.current;

    if (!enabled || !page || !canvasEl || !rotatedViewport || !unrotatedViewport || !pageEl || !layerGroupEl) return;
  
    const ver = ++verRef.current;
    
    syncPageFrameSize(pageEl, rotatedViewport);
    applyOverlayRotation(layerGroupEl, rotatedViewport);
    
    // Set canvas size based on unrotated viewport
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

  const depsTL = [enabled, page, pageRef.current, layerGroupRef.current, textRef.current, rotatedViewport, unrotatedViewport, options.disableCombineTextItems];

  useEffect(() => {
    const textLayerEl = textRef.current;
    const pageEl = pageRef.current;
    const layerGroupEl = layerGroupRef.current;

    if (!enabled || !page || !textLayerEl || !rotatedViewport || !unrotatedViewport || !pageEl || !layerGroupEl) return;

    let cancelled = false;
    const ver = ++verRef.current;
    
    syncPageFrameSize(pageEl, rotatedViewport);
    applyOverlayRotation(layerGroupEl, rotatedViewport);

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
        console.log('[TextLayer] children after render =', textLayerEl.children.length);
    })();

    return () => { cancelled = true; };
  }, depsTL);


  return { status, viewport: rotatedViewport, pageRef, canvasRef, textRef, layerGroupRef };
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
