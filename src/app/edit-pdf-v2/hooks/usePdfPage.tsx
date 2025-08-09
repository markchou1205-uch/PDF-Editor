
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, RenderTask, TextContent } from 'pdfjs-dist/types/src/display/api';
import type { PageViewport } from "pdfjs-dist/types/src/display/display_utils";
import { hardenTextLayer } from "../lib/harden-text-layer";
import { cn } from "@/lib/utils";

function applyOverlayRotation(el: HTMLElement, viewport: { width:number; height:number; rotation:number }) {
    const w = viewport.width, h = viewport.height;
    el.style.transformOrigin = '0 0';
  
    const r = ((viewport.rotation % 360) + 360) % 360;
    let t = 'none';
    if (r === 90)  t = `rotate(90deg) translate(0, -${h}px)`;
    if (r === 180) t = `rotate(180deg) translate(-${w}px, -${h}px)`;
    if (r === 270) t = `rotate(270deg) translate(-${w}px, 0)`;
    el.style.transform = t;
}
  
function syncPageFrameSize(pageEl: HTMLElement, viewport: {width:number;height:number;rotation:number}) {
    const r = ((viewport.rotation % 360) + 360) % 360;
    const frameW = (r % 180 === 0) ? viewport.width  : viewport.height;
    const frameH = (r % 180 === 0) ? viewport.height : viewport.width;
    pageEl.style.width  = `${frameW}px`;
    pageEl.style.height = `${frameH}px`;
    pageEl.style.position = 'relative';
    pageEl.style.overflow = 'visible';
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
  pageRef: React.RefObject<HTMLDivElement>,
  layerGroupRef: React.RefObject<HTMLDivElement>,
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
  const verRef = useRef(0);
  
  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  
  const viewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale: scale, rotation: 0 });
  }, [page, scale]);

  const rotatedViewport = useMemo(() => {
    if(!page) return null;
    return page.getViewport({ scale: scale, rotation: rotation });
  }, [page, scale, rotation]);
  
  const renderTaskRef = useRef<RenderTask | null>(null);
  const deps = [enabled, page, canvasRef.current, dpr, viewport?.width, viewport?.height, rotatedViewport?.rotation];
  
  useEffect(() => {
    const canvasEl = canvasRef.current;
    const pageEl = pageRef.current;
    const layerGroupEl = layerGroupRef.current;

    if (!enabled || !page || !canvasEl || !viewport || !pageEl || !layerGroupEl || !rotatedViewport) return;
  
    const ver = ++verRef.current;

    syncPageFrameSize(pageEl, rotatedViewport);
    applyOverlayRotation(layerGroupEl, rotatedViewport);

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
      const task = page.render({ canvasContext: ctx, viewport });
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

  const depsTL = [enabled, page, textRef.current, viewport?.width, viewport?.height, rotatedViewport?.rotation];

  useEffect(() => {
    const textLayerEl = textRef.current;
    const pageEl = pageRef.current;
    const layerGroupEl = layerGroupRef.current;

    if (!enabled || !page || !textLayerEl || !viewport || !pageEl || !layerGroupEl || !rotatedViewport) return;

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

        const task = (window as any).pdfjsLib.renderTextLayer({
            container: textLayerEl,
            viewport: viewport,
            textDivs: [],
            textContent,
        });

        await task.promise;
        if (cancelled || verRef.current !== ver) return;
        hardenTextLayer(textLayerEl);
        console.log('[TextLayer] children after render =', textLayerEl.children.length);
    })();

    return () => { cancelled = true; };
  }, depsTL);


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
  const pageRef = useRef<HTMLDivElement>(null);
  const layerGroupRef = useRef<HTMLDivElement>(null);
  
  const { status, viewport, canvasRef, textRef } = usePdfPage(page, pageRef, layerGroupRef, {
    enabled,
    ...options,
  });

  return (
    <div
      ref={pageRef}
      className={cn("page bg-white", className)}
      style={{ 
        position: 'relative',
        ['--scale-factor' as any]: viewport?.scale ?? 1,
      }}
      data-status={status}
    >
      <div ref={layerGroupRef} className="layer-group" style={{position: 'absolute', inset: 0}}>
        <canvas ref={canvasRef} className="canvasLayer" />
        <div ref={textRef} className="textLayer" />
        <div className="annotationLayer">
          {children}
        </div>
      </div>
    </div>
  );
}
