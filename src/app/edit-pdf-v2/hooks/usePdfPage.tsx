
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
  disableCombineTextItems?: boolean;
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

    (window as any).__vp_canvas = viewport;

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

    (window as any).__vp_text = viewport;
    console.log('viewport', viewport && { w: viewport.width, h: viewport.height, rot: viewport.rotation });
    console.log('sameRef', (window as any).__vp_canvas === viewport && (window as any).__vp_text === viewport);
    console.log('attached', document.body.contains(textLayerEl));


    const host = textLayerEl.parentElement as HTMLElement | null;
    if (host) {
        host.style.width  = `${viewport.width}px`;
        host.style.height = `${viewport.height}px`;
        host.style.setProperty('--scale-factor', String(viewport.scale));
    }

    (async () => {
        try {
            if (cancelled) return;
            
            const mo = new MutationObserver((muts) => {
              muts.forEach(m => {
                if (m.type === 'childList') {
                  console.warn('[TL MUTATION]', { added: m.addedNodes.length, removed: m.removedNodes.length });
                }
              });
            });
            mo.observe(textLayerEl, { childList: true, subtree: false });
            
            const useStream = typeof page.streamTextContent === 'function';

            const source = useStream
              ? { textContentSource: { stream: page.streamTextContent({
                    includeMarkedContent: false,
                    disableCombineTextItems: options.disableCombineTextItems
                  }) } }
              : { textContent: await page.getTextContent({
                    includeMarkedContent: false,
                    disableCombineTextItems: options.disableCombineTextItems
                  }) };

            if (cancelled) return;

            textLayerEl.innerHTML = '';
            
            const task = (window as any).pdfjsLib.renderTextLayer({
                container: textLayerEl,
                viewport,
                ...source,
            });
            
            await task.promise;

            setTimeout(() => {
              console.log('[TL RESULT] children =', textLayerEl.children.length);
              mo.disconnect();
            }, 0);
            
            if (cancelled || verRef.current !== ver) return;
            hardenTextLayerTransform(textLayerEl);
            console.log('[POST] childCount=', textLayerEl.children.length);
            if (textLayerEl.children.length === 0) {
              console.error('[POST] renderTextLayer 完成但沒有節點 ➜ 請執行第 2、3 步偵錯');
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

    