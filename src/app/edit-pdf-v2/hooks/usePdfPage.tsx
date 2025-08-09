
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFPageProxy, PageViewport, RenderTask } from 'pdfjs-dist/types/src/display/api';
import type { TextContentWithStyles, TextContent } from "../types";
import { hardenTextLayer } from "../lib/harden-text-layer";


const textContentCache = new WeakMap<PDFPageProxy, Promise<TextContent>>();

function median(a: number[]) {
  const b = a.slice().sort((x, y) => x - y);
  const m = Math.floor(b.length / 2);
  return b.length ? (b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2) : 0;
}

function applyBaselineFix(el: HTMLElement, opts: { textContent: TextContentWithStyles; manualEm: number }) {
  let fixPx: number | null = null;
  const { textContent, manualEm } = opts;
  const styles = textContent?.styles;
  if (styles && typeof styles === "object") {
    const shifts: number[] = [];
    for (const k in styles) {
      const s = styles[k];
      const ascent = typeof s?.ascent === "number" ? s.ascent : null;
      const fs = typeof s?.fontSize === "number" ? s.fontSize : null;
      if (ascent != null && fs != null) shifts.push((0.5 - ascent) * fs);
    }
    if (shifts.length) fixPx = median(shifts);
  }
  if (fixPx == null) {
    const first = el.querySelector<HTMLElement>("span,div");
    const fs = first ? parseFloat(getComputedStyle(first).fontSize || "16") : 16;
    fixPx = manualEm * fs;
  }
  const applied = -fixPx!;
  el.style.setProperty("--baseline-fix", `${applied}px`);
  el.setAttribute("data-baseline-fix", "true");
  return applied;
}


export type UsePdfPageOpts = {
  /** 可視範圍內才渲染（虛擬滾動） */
  enabled?: boolean;
  /** DPR 上限（避免超高像素拖慢） */
  maxDpr?: number;
  /** TextLayer 顏色（除錯用） */
  textColor?: string;
  /** 自動失敗時的 baseline 手動位移（em） */
  baselineEm?: number;
  /** 是否拆分 text items（空白較忠實，DOM 較多） */
  disableCombineTextItems?: boolean;
  /** 開啟偵錯模式 */
  debug?: boolean;
};

export function usePdfPage(
  page: PDFPageProxy | null,
  viewport: PageViewport | null,
  canvasEl: HTMLCanvasElement | null,
  textLayerEl: HTMLDivElement | null,
  options: UsePdfPageOpts = {}
) {
  const {
    enabled = true,
    maxDpr = 2,
  } = options;

  const [status, setStatus] = useState<"idle"|"rendering"|"done"|"error">("idle");
  const [baselinePx, setBaselinePx] = useState(0);

  const dpr = useMemo(() => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1), [maxDpr]);
  
  const verRef = useRef(0);
  const renderTaskRef = useRef<RenderTask | null>(null);
  
  const deps = [enabled, page, canvasEl, textLayerEl, dpr, viewport?.width, viewport?.height, viewport?.rotation];

    // === Canvas 渲染 ===
    useEffect(() => {
        if (!enabled || !page || !viewport || !canvasEl) return;
        const ver = ++verRef.current;
        
        const hud = options.debug ? mountHud(canvasEl) : () => {};

        const ctx = canvasEl.getContext('2d')!;
        canvasEl.width = Math.floor(viewport.width * dpr);
        canvasEl.height = Math.floor(viewport.height * dpr);
        canvasEl.style.width = `${viewport.width}px`;
        canvasEl.style.height = `${viewport.height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        renderTaskRef.current?.cancel();
        renderTaskRef.current = null;
        
        if (options.debug) (window as any).__vp_canvas = viewport;

        const raf = requestAnimationFrame(() => {
            const task = page.render({ canvasContext: ctx, viewport });
            renderTaskRef.current = task;
            task.promise.finally(() => {
                if (verRef.current === ver) renderTaskRef.current = null;
                if (options.debug) {
                    const ancestors = walkAncestorTransform(canvasEl);
                    hud({
                        ver,
                        canvas: `${viewport.width}x${viewport.height}@${dpr}`,
                        rotation: viewport.rotation ?? 0,
                        fontFace: fontFaceInjected(),
                        ancestorTf: ancestors.length ? 'YES' : 'no',
                    });
                    if (ancestors.length) console.warn('[PDF DEBUG] Ancestor transform detected:\n' + ancestors.join('\n'));
                }
            }).catch(() => {});
        });

        return () => { cancelAnimationFrame(raf); renderTaskRef.current?.cancel(); };
    }, deps);

    // === TextLayer 渲染 ===
    useEffect(() => {
        if (!enabled || !page || !viewport || !textLayerEl) return;
        const ver = ++verRef.current;
        let cancelled = false;

        const host = textLayerEl.parentElement as HTMLElement | null;
        if (host) {
            host.style.width  = `${viewport.width}px`;
            host.style.height = `${viewport.height}px`;
            host.style.setProperty('--scale-factor', String(viewport.scale));
        }

        if (options.debug) (window as any).__vp_text = viewport;

        (async () => {
            try {
                let textContent: TextContentWithStyles;
                if (page.streamTextContent) {
                    const reader = page.streamTextContent({
                        includeMarkedContent: false,
                        disableCombineTextItems: options.disableCombineTextItems,
                    }).getReader();

                    const chunks: Uint8Array[] = [];
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        chunks.push(value!);
                    }

                    if (cancelled) return;

                    const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
                    const concatenated = new Uint8Array(totalLength);
                    let offset = 0;
                    for (const chunk of chunks) {
                        concatenated.set(chunk, offset);
                        offset += chunk.length;
                    }
                    
                    const decoder = new TextDecoder();
                    const jsonString = decoder.decode(concatenated);
                    
                    if (!jsonString.trim()) {
                       textContent = { items: [], styles: {} } as TextContentWithStyles;
                    } else {
                       textContent = JSON.parse(jsonString) as TextContentWithStyles;
                    }

                } else {
                    textContent = await (textContentCache.get(page) ?? page.getTextContent({
                        includeMarkedContent: false,
                        disableCombineTextItems: options.disableCombineTextItems,
                    })) as TextContentWithStyles;
                }
                
                if (cancelled || verRef.current !== ver) return;
                textContentCache.set(page, Promise.resolve(textContent));


                textLayerEl.innerHTML = '';
                
                const task = (window as any).pdfjsLib.renderTextLayer({
                    container: textLayerEl,
                    viewport,
                    textDivs: [],
                    textContentSource: textContent,
                });
                
                await task.promise;
                if (cancelled || verRef.current !== ver) return;

                dumpFirstTextNode(textLayerEl);
                hardenTextLayer(textLayerEl);
                countTransformedDivs(textLayerEl);

                const applied = applyBaselineFix(textLayerEl, { textContent, manualEm: options.baselineEm ?? 0.5 });
                setBaselinePx(applied);
                setStatus("done");

                if (options.debug) {
                    const sameRef = (window as any).__vp_canvas === viewport && (window as any).__vp_text === viewport;
                    if (!sameRef) {
                        console.warn('[PDF DEBUG] Canvas and TextLayer do not share the same viewport object reference. Please ensure the same variable is passed to both.');
                    }
                    const info = sampleTextLayerInfo(textLayerEl);
                    if (info.count === 0) {
                        console.error('[PDF DEBUG] TextLayer is empty: renderTextLayer may not have run or was cleared.');
                    }
                    if (info.matrix === 'none' || !matHasRotation(info.matrix)) {
                        console.warn('[PDF DEBUG] TextLayer child element transform is not a matrix or has no rotation component, it may not have been rendered with the latest viewport.', info.matrix);
                    }
                    if (!fontFaceInjected()) {
                        console.warn("[PDF DEBUG] 字型尚未注入 (FontFace blob:false)。請確認 CSP：font-src data: blob:; style-src 'unsafe-inline' blob:; 並確保 disableFontFace=false。");
                    }
                    const hud = mountHud(textLayerEl);
                    hud({
                        ver,
                        textNodes: info.count,
                        textMatrix: info.matrix,
                        sameViewportRef: sameRef,
                        rotation: viewport.rotation ?? 0,
                        fontFace: fontFaceInjected(),
                    });
                }
            } catch (e: any) {
                if (e?.name !== 'RenderingCancelledException') {
                    console.error("TextLayer rendering error:", e);
                    setStatus("error");
                }
            }
        })();

        return () => { cancelled = true; };
    }, deps);


  return { status, baselinePx, dpr };
}

/** 頁面視圖：給頁面寬高、ref 交給 hook 使用 */
export function PdfPageView(props: {
  page: PDFPageProxy | null;
  viewport: PageViewport | null;
  enabled?: boolean;
  className?: string;
  options?: UsePdfPageOpts;
  children?: React.ReactNode;
}) {
  const { page, viewport, enabled = true, className, options, children } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);

  const { status } = usePdfPage(page, viewport, canvasRef.current, textRef.current, {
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


function matHasRotation(m: string) {
  return typeof m === 'string' && /matrix\(([^)]+)\)/.test(m) && !/matrix\((1(?:\.0+)?),\s*0,\s*0,\s*1/.test(m);
}

function walkAncestorTransform(el: HTMLElement | null) {
  const hits: string[] = [];
  let p: HTMLElement | null = el;
  while (p && p !== document.body) {
    const cs = getComputedStyle(p);
    if (cs.transform && cs.transform !== 'none') hits.push(`${p.tagName}.${p.className} => ${cs.transform}`);
    // @ts-ignore
    if (p.style?.zoom) hits.push(`${p.tagName}.${p.className} => zoom:${p.style.zoom}`);
    p = p.parentElement;
  }
  return hits;
}

function fontFaceInjected(): boolean {
  return !!document.querySelector('style[data-pdfjs-fonts]') || 
         !![...document.styleSheets].some(ss=>{
            try { return [...(ss.cssRules||[])].some((r:any)=>r.cssText?.includes('font-face') && r.cssText?.includes('blob:')); }
            catch { return false; }
         });
}

function mountHud(host: HTMLElement, id = 'pdf-hud') {
    let div = document.getElementById(id);
    if (!div) {
        div = document.createElement('div');
        div.id = id;
        div.style.cssText = `
        position:fixed; right:8px; top:8px; z-index:9999;
        font:12px/1.2 ui-monospace,monospace; background:rgba(0,0,0,.6); color:#fff;
        padding:6px 8px; border-radius:8px; pointer-events:none; white-space:pre;
        `;
        document.body.appendChild(div);
    }
  
  return (info: Record<string, any>) => {
    if(!div) return;
    const lines = Object.entries(info).map(([k,v])=>`${k}: ${v}`);
    div.textContent = lines.join('\n');
  };
}

function sampleTextLayerInfo(textLayerEl: HTMLElement | null) {
  if (!textLayerEl) return { count: 0, matrix: 'none' };
  const n = textLayerEl.querySelector<HTMLElement>('span,div');
  const cs = n ? getComputedStyle(n) : null;
  return { count: textLayerEl.children.length, matrix: cs?.transform || 'none' };
}

function dumpFirstTextNode(textLayerEl: HTMLElement) {
    const n = textLayerEl.querySelector<HTMLElement>('span,div');
    if (!n) {
      console.error('[TL SNAPSHOT] No child nodes in .textLayer.');
      return;
    }
    const attr = n.getAttribute('style') || '';
    const comp = getComputedStyle(n);
    console.group('[TL SNAPSHOT]');
    console.log('outerHTML:', n.outerHTML.slice(0, 300) + '…');
    console.table({
      inline_has_transform: /transform\s*:/.test(attr),
      inline_style: attr,
      computed_transform: comp.transform,
      position: comp.position,
      white_space: comp.whiteSpace,
    });
    if (/transform\s*:/.test(attr) && (comp.transform === 'none' || !comp.transform)) {
      console.error("[TL SNAPSHOT] CSS rule is overriding transform (check for transform: none !important or all:* reset).");
    }
    console.groupEnd();
}

function countTransformedDivs(root: HTMLElement) {
  const divs = root.querySelectorAll('div[style*="transform"]');
  console.log('[TL CHECK] transformed text divs:', divs.length);
  if (divs.length === 0) {
    console.error('[TL CHECK] No text divs with transform were found, which means renderTextLayer is still not receiving the correct source.');
  }
}
    
