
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
};

function applyOverlayRotation(el: HTMLElement, w: number, h: number, r: number) {
    el.style.transformOrigin = '0 0';
    if (r === 0)      el.style.transform = 'none';
    else if (r === 90)  el.style.transform = `rotate(90deg) translate(0, -${h}px)`;
    else if (r === 180) el.style.transform = `rotate(180deg) translate(-${w}px, -${h}px)`;
    else if (r === 270) el.style.transform = `rotate(270deg) translate(-${w}px, 0)`;
}

function syncPageFrameSize(el: HTMLElement, vp: {width:number, height:number, rotation:number}) {
    const r = ((vp.rotation % 360) + 360) % 360;
    const frameW = (r % 180 === 0) ? vp.width  : vp.height;
    const frameH = (r % 180 === 0) ? vp.height : vp.width;
    el.style.width  = `${frameW}px`;
    el.style.height = `${frameH}px`;
    el.style.position = 'relative';
    el.style.overflow = 'visible';
}

export function usePdfPage(
  page: PDFPageProxy | null,
  pageRef: React.RefObject<HTMLDivElement>,
  options: UsePdfPageOpts = {},
  textLayerClassName?: string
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
  const layerGroupRef = useRef<HTMLDivElement | null>(null);
  const verRef = useRef(0);
  
  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  
  const unrotatedViewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation: 0 });
  }, [page, scale]);

  const rotatedViewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale, rotation });
  }, [page, scale, rotation]);


  const renderTaskRef = useRef<RenderTask | null>(null);
  
  useEffect(() => {
    const canvasEl = canvasRef.current;
    const pageEl = pageRef.current;
    const layerGroupEl = layerGroupRef.current;

    if (!enabled || !page || !canvasEl || !pageEl || !layerGroupEl || !unrotatedViewport || !rotatedViewport) return;
  
    const ver = ++verRef.current;
    
    syncPageFrameSize(pageEl, rotatedViewport);
    applyOverlayRotation(layerGroupEl, unrotatedViewport.width, unrotatedViewport.height, rotatedViewport.rotation);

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
  }, [enabled, page, pageRef, canvasRef, layerGroupRef, dpr, unrotatedViewport, rotatedViewport]);

  
  useEffect(() => {
    const textLayerEl = textRef.current;
    if (!enabled || !page || !textLayerEl || !unrotatedViewport) return;

    let cancelled = false;
    const ver = ++verRef.current;

    (async () => {
        await new Promise(r => requestAnimationFrame(() => r(null)));
        if (cancelled || !document.body.contains(textLayerEl)) return;

        const textContent = await page.getTextContent({
            includeMarkedContent: false,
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
  }, [enabled, page, textRef, unrotatedViewport]);


  return { status, canvasRef, textRef, layerGroupRef };
}

export function PdfPageView(props: {
  page: PDFPageProxy | null;
  enabled?: boolean;
  className?: string;
  options?: Omit<UsePdfPageOpts, 'enabled'>;
  children?: React.ReactNode;
  textLayerClassName?: string;
  [key: string]: any; // Allow other props
}) {
  const { page, enabled = true, className, options, children, textLayerClassName, ...rest } = props;
  const pageRef = useRef<HTMLDivElement | null>(null);
  
  console.log(`PdfPageView rendering for page ${page?.pageNumber}: enabled=${enabled}, page proxy exists=${!!page}`);

  
  const { status, canvasRef, textRef, layerGroupRef } = usePdfPage(page, pageRef, {
    enabled,
    ...options,
  });

  return (
    <div
      ref={pageRef}
      className={cn("page", className)}
      data-status={status}
      {...rest}
    >
      <div 
        ref={layerGroupRef}
        className="layer-group"
      >
        <div className="annotationLayer">
          {children}
        </div>
        <canvas ref={canvasRef} className="canvasLayer" />
        <div ref={textRef} className={cn("textLayer", textLayerClassName)} />
      </div>
    </div>
  );
}
